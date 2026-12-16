import json
from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch
from uuid import uuid4

import generator
import main


ICON = "M12 2 A10 10 0 1 1 12 22 A10 10 0 1 1 12 2 Z M12 6 L9 15 L16 12 Z"
FILES = {"index.html": "<html><title>时钟</title><body>12:00</body></html>"}


class ProjectIcons(IsolatedAsyncioTestCase):
    async def test_existing_icon_survives_edits_without_entering_files(self):
        pid = None
        for base, path in [(None, ICON), (1, "M2 2 L20 2 L20 20 Z")]:
            files = FILES if not base else {"index.html": FILES["index.html"].replace("12:00", "12:01")}
            cmd = main.Command(request_id=uuid4(), prompt="时钟", stack="static", current_no=base)
            result = json.dumps({"files": files, "icon_path": path})
            with patch.object(generator, "complete", return_value=result) as call:
                job = await main.submit(cmd, pid)
                pid = job["project_id"]
                await main.workers[job["task_id"]]
                call.assert_awaited_once()
                system = call.await_args.args[0][0]["content"]
                self.assertEqual(generator.ICON_PROMPT in system, base is None)
            project = next(p for p in (await main.projects())["items"] if p["id"] == pid)
            self.assertEqual(project["icon_path"], ICON)
            self.assertEqual((await main.version(pid, (base or 0) + 1))["files"], files)

    async def test_bad_icon_does_not_block_generation(self):
        for value in [None, {}, '<svg onload="bad()"/>', "M1 1 L99 99 Z", "M2 2 A8 8 Z", "M1 1 L2 2 " * 90 + "Z"]:
            with self.subTest(value=value), patch.object(
                generator, "complete", return_value=json.dumps({"files": FILES, "icon_path": value})
            ):
                result = await generator.generate("时钟", {}, "static")
                self.assertIsNone(result.icon_path)
                self.assertEqual(result.files, FILES)
