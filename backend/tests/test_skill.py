"""Exercise the downloaded Skill against the isolated Compose API."""
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

import httpx

URL = "http://127.0.0.1:8000"


@unittest.skipUnless(os.getenv("ATOMS_LOGIN_USERNAME") == "local-tester", "isolated Compose only")
class SkillTests(unittest.TestCase):
    def setUp(self):
        self.web = httpx.Client(base_url=URL, trust_env=False)
        self.addCleanup(self.web.close)
        self.web.post("/api/auth/login", json={
            "username": os.environ["ATOMS_LOGIN_USERNAME"],
            "password": os.environ["ATOMS_LOGIN_PASSWORD"],
        }).raise_for_status()
        self.addCleanup(self.web.post, "/api/auth/logout")
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        package = httpx.get(URL + "/api/skills/atoms-lite.zip", trust_env=False).raise_for_status()
        with ZipFile(io.BytesIO(package.content)) as archive:
            self.assertEqual(set(archive.namelist()), {
                "atoms-lite/SKILL.md", "atoms-lite/agents/openai.yaml", "atoms-lite/scripts/atoms.py"})
            archive.extractall(self.root)
        self.token = self.issue()

    def issue(self):
        return self.web.post("/api/skill-token").raise_for_status().json()["token"]

    def cli(self, *args, expected=0):
        result = subprocess.run([sys.executable, "scripts/atoms.py", *args], cwd=self.root / "atoms-lite",
                                env={"ATOMS_LITE_URL": URL, "ATOMS_LITE_TOKEN": self.token},
                                text=True, capture_output=True, timeout=225)
        self.assertEqual(result.returncode, expected, result.stderr + result.stdout[:500])
        return json.loads(result.stdout) if result.stdout else None

    def test_install_access_rotation_and_logout(self):
        self.assertIsInstance(self.cli("list"), list)
        self.assertNotIn("token", self.web.get("/api/skill-token").json())
        headers = {"Authorization": "Bearer " + self.token}
        for path in ("/api/skill-token", "/api/projects/00000000-0000-0000-0000-000000000000"):
            self.assertEqual(self.web.delete(path, headers=headers).status_code, 403)
        self.assertEqual(self.web.post("/api/skill-token", headers=headers).status_code, 403)
        pid = "00000000-0000-0000-0000-000000000000"
        self.assertEqual(self.web.post(f"/api/projects/{pid}/versions/1/restore", headers=headers,
                                       json={"current_no": 2, "draft_id": pid}).status_code, 403)
        rotated = self.issue()
        self.cli("list", expected=1)
        self.token = rotated
        self.web.delete("/api/skill-token").raise_for_status()
        self.cli("list", expected=1)
        self.token = self.issue()
        self.web.post("/api/auth/logout").raise_for_status()
        self.cli("list", expected=1)

    @unittest.skipUnless(os.getenv("ATOMS_TEST_SKILL_GENERATION") == "1", "uses real model")
    def test_skill_generation(self):
        initial = self.cli("create", "用中文做一个名为星光的计数器，初始 0，包含加一和重置按钮。",
                           "--stack", "static", "--wait", "180")
        pid = initial["project_id"]
        print("Skill project", pid, initial["state"], initial["current_no"], flush=True)
        self.assertEqual(initial["current_no"], 1)
        self.assertIn(pid, [p["id"] for p in self.cli("list")])
        second = self.cli("modify", pid, "保留原有功能，增加一个加五按钮，点击让计数增加5。",
                          "--from-version", "1")
        status = self.cli("status", pid, "--task", second["task_id"], "--wait", "180")
        self.assertEqual(status["current_no"], 2, status)
        self.assertEqual(status["outcome"], "versioned")
        output = self.cli("export", pid, "2", "counter.zip")
        with ZipFile(output["output"]) as archive:
            self.assertIn("source/index.html", archive.namelist())
            self.assertIn("加五", archive.read("preview.html").decode())
        self.cli("export", pid, "1", "counter.zip", expected=1)
        self.cli("restore", pid, "1", "--from-version", "1", expected=1)
        self.cli("restore", pid, "1", "--from-version", "2")
        restored = self.cli("status", pid)
        self.assertEqual((restored["current_no"], restored["versions"]), (1, [2, 1]))
        print("V2 exported, V1 restored, V2 retained", flush=True)
