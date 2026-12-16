import asyncio
from io import BytesIO
from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch
from uuid import uuid4
from zipfile import ZipFile

import main
from fastapi import HTTPException
from generator import Generation

PAGE = '<html><title>样例</title><body><h1>信箱</h1><script src="app.js"></script></body></html>'
GOOD = {"index.html": PAGE, "app.js": "document.title='信箱'"}
BROKEN = {"index.html": PAGE.replace("信箱", "晚安"), "app.js": "throw Error('bad')"}


class RecoveryTests(IsolatedAsyncioTestCase):
    pid = None

    async def command(self, **options):
        project = await main.details(self.pid) if self.pid else {}
        return main.Command(
            request_id=uuid4(), prompt="测试草稿", stack="static",
            current_no=project.get("current_no"), **options,
        )

    async def submit(self, result, **options):
        cmd = await self.command(**options)
        with patch.object(main, "generate", return_value=Generation(result)):
            task = await main.submit(cmd, self.pid)
            self.pid = task["project_id"]
            await main.workers[task["task_id"]]
        return task["task_id"]

    async def test_srcdoc_fragment_stays_inside_preview(self):
        page = main.preview({"index.html": """<html><body>
            <a href="#/post">文章</a>
            <script>
              document.querySelector('a').click()
              document.title = location.hash
            </script>
            </body></html>"""})
        self.assertEqual(main.with_navigation(page), page)
        self.assertEqual(await main.validate(page), "#/post")

    async def test_format_retry_is_bounded_and_visible(self):
        malformed = main.ModelFormatError("invalid")
        for replies, expected, calls in (
            ([malformed, Generation(GOOD)], 1, 2),
            ([malformed, malformed], None, 2),
            ([main.BuildError("connection")], None, 1),
        ):
            with patch.object(main, "generate", side_effect=replies) as generate:
                job = await main.submit(await self.command(), None)
                await main.workers[job["task_id"]]
                project = await main.details(job["project_id"])
                self.assertEqual(project["current_no"], expected)
                self.assertEqual(generate.await_count, calls)
                self.assertEqual(len(project["messages"]), 2)
                if calls == 2:
                    self.assertTrue(generate.await_args.kwargs["retry_format"])
                    self.assertIn("重新生成一次", "".join(project["tasks"][-1]["steps"]))

    async def test_repair_diff_readonly_and_export(self):
        await self.submit(GOOD)
        tid = await self.submit(BROKEN)
        p = await main.details(self.pid)
        self.assertEqual((p["current_no"], p["draft_id"]), (1, tid))
        self.assertEqual((await main.task_diff(self.pid, tid))["files"], BROKEN)
        with self.assertRaises(HTTPException) as conflict:
            await main.submit(await self.command(), self.pid)
        self.assertEqual(conflict.exception.status_code, 409)
        with self.assertRaises(HTTPException) as missing:
            await main.task_diff(uuid4(), tid)
        self.assertEqual(missing.exception.status_code, 404)
        with patch.object(main, "generate", return_value=Generation(BROKEN, "只读回复")) as ask:
            request = await main.submit(await self.command(mode="ask"), self.pid)
            await main.workers[request["task_id"]]
            self.assertEqual(ask.await_args.args[1], GOOD)
            self.assertTrue(ask.await_args.kwargs["readonly"])
        self.assertEqual((await main.details(self.pid))["draft_id"], tid)
        fixed = {**BROKEN, "app.js": GOOD["app.js"]}
        cmd = await self.command(draft_id=tid)
        with patch.object(main, "generate", return_value=Generation(fixed)) as repair:
            request = await main.submit(cmd, self.pid)
            self.assertEqual(await main.submit(cmd, self.pid), request)
            await main.workers[request["task_id"]]
            repair.assert_awaited_once()
            self.assertEqual(repair.await_args.args[1], BROKEN)
            self.assertIn("页面脚本异常", repair.await_args.args[0])
        p = await main.details(self.pid)
        self.assertEqual((p["current_no"], p["draft_id"]), (2, None))
        change = await main.task_diff(self.pid, request["task_id"])
        self.assertEqual(list(change["changes"]), ["app.js"])
        self.assertEqual(list((await main.version(self.pid, 2))["changes"]), ["index.html"])
        for n, files in ((1, GOOD), (2, fixed)):
            response = await main.export_version(self.pid, n)
            with ZipFile(BytesIO(response.body)) as z:
                self.assertEqual(set(z.namelist()), {"preview.html", "README.txt", "source/index.html", "source/app.js"})
                self.assertEqual(z.read("source/index.html").decode(), files["index.html"])
                self.assertIn(b'sandbox="allow-scripts"', z.read("preview.html"))
        with self.assertRaises(HTTPException) as missing:
            await main.export_version(uuid4(), 2)
        self.assertEqual(missing.exception.status_code, 404)

    async def test_stop_before_delivery_and_discard(self):
        checking = asyncio.Event()

        async def wait_for_check(page):
            checking.set()
            await asyncio.Event().wait()

        with patch.object(main, "generate", return_value=Generation(GOOD)), patch.object(
            main, "validate", wait_for_check
        ):
            result = await main.submit(await self.command(), None)
            self.pid, tid = result["project_id"], result["task_id"]
            await asyncio.wait_for(checking.wait(), 5)
            with self.assertRaises(HTTPException) as conflict:
                await main.submit(await self.command(draft_id=tid), self.pid)
            self.assertEqual(conflict.exception.status_code, 409)
            await main.stop(self.pid, tid)
            await main.stop(self.pid, tid)
            await main.finish(self.pid, tid, "succeeded", "", "versioned", main.Snapshot(GOOD), "late")
        p = await main.details(self.pid)
        self.assertEqual((p["current_no"], p["draft_id"], len(p["messages"])), (None, tid, 2))
        self.assertEqual(p["tasks"][-1]["state"], "stopped")
        await main.discard(self.pid, tid)
        self.assertIsNone((await main.details(self.pid))["draft_id"])
        with self.assertRaises(HTTPException):
            await main.discard(self.pid, tid)

    async def test_restore_rejects_stale_draft(self):
        await self.submit(GOOD)
        await self.submit({**GOOD, "app.js": "document.title='二'"})
        tid = await self.submit(BROKEN)
        with self.assertRaises(HTTPException) as conflict:
            await main.restore(self.pid, 1, main.Restore(current_no=2))
        self.assertEqual(conflict.exception.status_code, 409)
        self.assertEqual((await main.details(self.pid))["draft_id"], tid)
        await main.restore(self.pid, 1, main.Restore(current_no=2, draft_id=tid))
        p = await main.details(self.pid)
        self.assertEqual((p["current_no"], p["draft_id"]), (1, None))

    async def test_delete_confirmed_project_with_versions_and_repaired_draft(self):
        await self.submit(GOOD)
        stale = (await main.details(self.pid))["updated_at"]
        await self.submit({**GOOD, "app.js": "document.title='二'"})
        draft = await self.submit(BROKEN)
        await self.submit({**BROKEN, "app.js": "throw Error('again')"}, draft_id=draft)
        with self.assertRaises(HTTPException) as conflict:
            await main.delete_project(self.pid, stale)
        self.assertEqual(conflict.exception.status_code, 409)
        project = await main.details(self.pid)
        self.assertEqual(len(project["versions"]), 2)
        self.assertIsNotNone(project["draft_id"])
        self.assertEqual((await main.delete_project(self.pid, project["updated_at"])).status_code, 204)
        with self.assertRaises(HTTPException) as missing:
            await main.details(self.pid)
        self.assertEqual(missing.exception.status_code, 404)
        async with main.db() as conn:
            for table in ("versions", "tasks", "messages"):
                self.assertIsNone(await main.one(conn, f"SELECT 1 FROM {table} WHERE project_id=%s", (self.pid,)))
