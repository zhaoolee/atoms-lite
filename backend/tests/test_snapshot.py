import json
import unittest
from unittest.mock import patch
from uuid import uuid4

import main
from generator import Generation
from snapshot import BuildError, apply_changes, changes_between, preview

INDEX = """<!doctype html><html><head><title>样例</title>
<link href="./css/main.css" rel="stylesheet">
<script defer src="js/app.js"></script></head>
<body><output>旧值</output></body></html>"""
SITE = {
    "index.html": INDEX,
    "css/main.css": "output { color: rgb(12, 34, 56) }",
    "js/app.js": """const el = document.querySelector('output');
if (getComputedStyle(el).color !== 'rgb(12, 34, 56)') throw Error('css');
document.title = el.textContent = '就绪';
const closing = '</script>';""",
}


def update(files, previous=SITE):
    return apply_changes(json.dumps({"files": files}), previous)


class SnapshotTests(unittest.TestCase):
    def test_legacy_site_can_be_reopened_and_split(self):
        single = {"index.html": "<html><body>旧版</body></html>"}
        self.assertIn("旧版", preview(single, stored=True))
        self.assertEqual(preview(update(SITE, single)), preview(SITE))
        dangling = {"index.html": INDEX}
        self.assertIn("script-src 'unsafe-inline';", preview(dangling, stored=True))
        with self.assertRaises(BuildError):
            preview(dangling)

    def test_merge_and_diff(self):
        old = update(SITE, {})
        self.assertEqual(old, update({}, old))
        self.assertEqual(changes_between(old, update({}, old)), {})
        new = update({"index.html": INDEX.replace("app.js", "next.js"),
                      "js/next.js": "newCode()", "js/app.js": None}, old)
        self.assertEqual(old, SITE)
        self.assertEqual(new["css/main.css"], old["css/main.css"])
        changes = changes_between(old, new)
        self.assertEqual({k: v["status"] for k, v in changes.items()}, {
            "index.html": "modified", "js/next.js": "added", "js/app.js": "deleted",
        })
        self.assertIn("-const el", changes["js/app.js"]["diff"])
        self.assertIn("+newCode()", changes["js/next.js"]["diff"])

    def test_invalid_files(self):
        for path in ("../a.js", "/a.js", "a//b.js", "a/../b.js", "a\\b.js",
                     "http://host/a.js", ".env", "main.py", "a.js?cache"):
            with self.subTest(path=path), self.assertRaises(BuildError):
                update({path: "bad"})
        for delta in ({"index.html": None}, {"index.html": "<html>"}, {"x.js": 2},
                      {"x.js": "a\0b"}, {"x.js": "界" * 120000},
                      {f"{i}.js": "" for i in range(30)}):
            with self.assertRaises(BuildError):
                update(delta)
        for result in ('{"files":{"a.js":"a","a.js":"b"}}', '{"files":', "[]"):
            with self.assertRaises(BuildError):
                apply_changes(result, SITE)

    def test_preview_uses_only_the_selected_files(self):
        html = preview(SITE)
        self.assertIn("data:text/css", html)
        self.assertIn("data:text/javascript", html)
        self.assertNotIn("const closing", html)
        self.assertLess(html.index("Content-Security-Policy"), html.index("<script"))
        for path in ("js/app.js", "css/main.css"):
            with self.assertRaisesRegex(BuildError, path):
                preview(update({path: None}))
        for path in ("https://example.org/a.js", "../a.js", "css/main.css"):
            with self.assertRaises(BuildError):
                preview(update({"index.html": INDEX.replace("js/app.js", path)}))


class VersionTests(unittest.IsolatedAsyncioTestCase):
    """Run inside the test API container with its PostgreSQL and Chromium services."""

    async def test_versions_and_restore(self):
        pid = None

        async def submit(delta, base, expected, state="succeeded"):
            nonlocal pid
            async def generate(prompt, previous, stack, *, progress, retry_format):
                return Generation(update(delta, previous))

            if pid:
                pending = (await main.details(pid))["draft_id"]
                if pending:
                    await main.discard(pid, pending)
            cmd = main.Command(request_id=uuid4(), prompt="多文件回归", current_no=base)
            with patch.object(main, "generate", generate):
                task = await main.submit(cmd, pid)
                pid = task["project_id"]
                await main.workers[task["task_id"]]
            project = await main.details(pid)
            self.assertEqual(project["tasks"][-1]["state"], state, project["messages"][-1]["body"])
            self.assertEqual(project["current_no"], expected)
            return await main.version(pid, expected)

        v1 = await submit(SITE, None, 1)
        self.assertEqual((await main.details(pid))["versions"][0]["title"], "就绪")
        v2 = await submit({"js/app.js": "document.title = '第二版'"}, 1, 2)
        self.assertEqual(list(v2["changes"]), ["js/app.js"])
        self.assertEqual(v2["files"]["css/main.css"], SITE["css/main.css"])
        await submit({}, 2, 2)
        await submit({"css/main.css": None}, 2, 2, "failed")
        await submit({"js/app.js": "throw Error('bad')"}, 2, 2, "failed")
        await main.restore(pid, 1, main.Restore(current_no=2, draft_id=(await main.details(pid))["draft_id"]))
        self.assertEqual(await main.version(pid, 1), v1)
        v3 = await submit({"index.html": INDEX.replace("旧值", "新值")}, 1, 3)
        self.assertEqual(v3["parent"], 1)
        self.assertEqual(v3["files"]["js/app.js"], SITE["js/app.js"])
        self.assertEqual(await main.version(pid, 2), v2)
        v4 = await submit({"index.html": v3["source"].replace("js/app.js", "main.js"),
                           "main.js": SITE["js/app.js"], "js/app.js": None}, 3, 4)
        self.assertEqual(v4["changes"]["js/app.js"]["status"], "deleted")
        self.assertNotIn("js/app.js", v4["files"])
        self.assertEqual(v4["changes"]["main.js"]["status"], "added")
