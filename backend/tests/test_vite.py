import json
import unittest
from unittest.mock import patch
from uuid import uuid4

import main
from generator import Generation
from snapshot import BuildError, apply_changes
from vite import dependencies_for

DEPS = {"react": "^19.1.0", "react-dom": "^19.1.0", "clsx": "2.1.1"}
SITE = {
    "package.json": json.dumps({"dependencies": DEPS, "devDependencies": {"vite": "^7.1.0"}}),
    "index.html": """<!doctype html><html><head><title>模块测试</title></head>
        <body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>""",
    "src/main.tsx": """import { createRoot } from 'react-dom/client'
        import Card from './Card'
        import { label } from './data.json'
        createRoot(document.getElementById('root')!).render(<Card label={label}/>)""",
    "src/Card.tsx": """import clsx from 'clsx'
        import styles from './card.module.css'
        export default function Card({label}: {label: string}) {
          document.title = clsx(label, '就绪')
          return <button className={styles.button}>{label}</button>
        }""",
    "src/data.json": '{"label":"模块"}',
    "src/card.module.css": ".button {color: rgb(1, 2, 3)}",
}


class ManifestTests(unittest.TestCase):
    def test_manifest_restrictions(self):
        self.assertEqual(dependencies_for(SITE), DEPS)
        for extra in (
            {"dependencies": {"react": "19"}},
            {"dependencies": {**DEPS, "clsx": "file:../pkg"}},
            {"dependencies": {**DEPS, "clsx": "https://example.org/pkg.tgz"}},
            {"scripts": {"install": "not allowed"}},
            {"devDependencies": {"custom-plugin": "1"}},
            {"workspaces": ["other"]},
        ):
            with self.assertRaises(BuildError):
                dependencies_for({"package.json": json.dumps({"dependencies": DEPS, **extra})})
        for name in ("node_modules/a.js", "package-lock.json", "vite.config.ts",
                     "src/package.json", "postcss.config.js", "../src/App.tsx"):
            with self.assertRaises(BuildError):
                apply_changes(json.dumps({"files": {name: ""}}), SITE)


class ViteIntegrationTests(unittest.IsolatedAsyncioTestCase):
    async def test_build_edit_failure_and_restore(self):
        pid = None

        async def submit(delta, base, expected, failure=None):
            nonlocal pid

            async def generate(prompt, previous, stack, *, progress, retry_format):
                self.assertEqual(stack, "react")
                return Generation(apply_changes(json.dumps({"files": delta}), previous))

            if pid:
                pending = (await main.details(pid))["draft_id"]
                if pending:
                    await main.discard(pid, pending)
            cmd = main.Command(request_id=uuid4(), prompt="React 组件", current_no=base)
            with patch.object(main, "generate", generate):
                task = await main.submit(cmd, pid)
                pid = task["project_id"]
                await main.workers[task["task_id"]]
            project = await main.details(pid)
            reply = project["messages"][-1]["body"]
            self.assertEqual(project["tasks"][-1]["state"], "failed" if failure else "succeeded", reply)
            if failure:
                self.assertIn(failure, reply)
            self.assertEqual(project["current_no"], expected)
            self.assertEqual(len(project["versions"]), expected)
            async with main.db() as c:
                return await main.snapshot_for(c, pid, expected)

        v1 = await submit(SITE, None, 1)
        self.assertEqual(v1.files, SITE)
        self.assertEqual(v1.lock["packages"]["node_modules/clsx"]["version"], "2.1.1")
        self.assertIn("data:text/javascript", v1.page())
        self.assertIn("data:text/css", v1.page())
        self.assertEqual((await main.details(pid))["versions"][0]["title"], "模块 就绪")
        v2 = await submit({"src/data.json": '{"label":"新版"}'}, 1, 2)
        self.assertEqual(v2.lock, v1.lock)
        self.assertNotEqual(v2.page(), v1.page())
        self.assertEqual(list((await main.version(pid, 2))["changes"]), ["src/data.json"])
        await submit({"src/Card.tsx": None}, 2, 2, "Vite 构建失败")
        bad = json.dumps({"dependencies": {**DEPS, "clsx": "99999.0.0"}})
        self.assertEqual(await submit({"package.json": bad}, 2, 2, "npm 安装失败"), v2)
        with patch.object(main, "compile_project", side_effect=AssertionError("unexpected rebuild")):
            await main.restore(pid, 1, main.Restore(current_no=2, draft_id=(await main.details(pid))["draft_id"]))
            self.assertEqual((await main.version(pid, 1))["html"], v1.page())
            self.assertEqual((await main.details(pid))["current_no"], 1)
