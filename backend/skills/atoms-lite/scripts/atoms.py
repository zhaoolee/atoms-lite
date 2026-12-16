"""Atoms Lite CLI. Python 3.9+, standard library only."""
import argparse
import json
import os
import sys
import time
from http.client import HTTPConnection, HTTPSConnection, HTTPException
from pathlib import Path
from urllib.parse import urlsplit
from uuid import UUID, uuid4

ACTIVE = ("running", "checking")


class Client:
    def __init__(self):
        self.origin = os.getenv("ATOMS_LITE_URL", "").rstrip("/")
        self.token = os.getenv("ATOMS_LITE_TOKEN")
        url = urlsplit(self.origin)
        local = url.hostname in ("127.0.0.1", "localhost", "::1")
        if (not url.hostname or url.username is not None or url.path or url.query or url.fragment
                or not (url.scheme == "https" or (local and url.scheme == "http"))):
            raise ValueError("请设置 ATOMS_LITE_URL 为站点根地址，仅本机允许 HTTP")
        if not self.token:
            raise ValueError("请在首页「安装 Skill」中生成令牌并设置 ATOMS_LITE_TOKEN")
        self.url = url

    def request(self, path, body=None, *, download=False):
        transport = HTTPSConnection if self.url.scheme == "https" else HTTPConnection
        conn = transport(self.url.hostname, self.url.port, timeout=30)
        try:
            conn.request("GET" if body is None else "POST", "/api/projects" + path,
                         None if body is None else json.dumps(body),
                         {"Authorization": "Bearer " + self.token, "Content-Type": "application/json"})
            response = conn.getresponse()
            raw = response.read()
            if not 200 <= response.status < 300:
                message = "请求失败，请检查站点和访问权限"
                if response.headers.get_content_type() == "application/json":
                    data = json.loads(raw)
                    message = data.get("message") or data.get("detail") or message
                raise ValueError(f"HTTP {response.status} · {message}")
            if download:
                if response.headers.get_content_type() != "application/zip" or not raw.startswith(b"PK"):
                    raise ValueError("服务器没有返回 ZIP")
                return raw
            return json.loads(raw)
        finally:
            conn.close()


def arguments():
    parser = argparse.ArgumentParser(description="Atoms Lite · JSON output")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("list")
    create = commands.add_parser("create")
    create.add_argument("--stack", choices=("static", "react"), default="react")
    modify = commands.add_parser("modify")
    status = commands.add_parser("status")
    export = commands.add_parser("export")
    restore = commands.add_parser("restore")
    for cmd in (modify, status, export, restore):
        cmd.add_argument("project", type=UUID)
    for cmd in (create, modify):
        cmd.add_argument("prompt")
        cmd.add_argument("--request-id", type=UUID, default=uuid4())
    for cmd in (create, modify, status):
        cmd.add_argument("--wait", type=int, default=0, metavar="SECONDS")
    status.add_argument("--task", type=UUID)
    modify.add_argument("--from-version", type=int)
    restore.add_argument("--from-version", required=True, type=int)
    restore.add_argument("version", type=int)
    export.add_argument("version", type=int)
    export.add_argument("output", type=Path)
    return parser.parse_args()


def run(args, client):
    cmd = args.command
    if cmd == "list":
        return [{k: p[k] for k in ("id", "name", "current_no", "stack", "updated_at")}
                for p in client.request("")["items"]]
    if cmd == "create":
        result = client.request("", {"prompt": args.prompt, "stack": args.stack,
                                     "request_id": str(args.request_id)})
        pid = result["project_id"]
    else:
        pid = str(args.project)
    path = "/" + pid
    info = {"project_id": pid, "url": client.origin + "/projects" + path}
    if cmd == "export":
        archive = client.request(f"{path}/versions/{args.version}/export", download=True)
        with args.output.open("xb") as file:
            file.write(archive)
        return {**info, "version": args.version, "output": str(args.output.resolve())}
    if cmd == "restore":
        # Never discard a draft. A stale baseline or pending draft is a server-side 409.
        result = client.request(f"{path}/versions/{args.version}/restore",
                                {"current_no": args.from_version})
        return {**info, "current_no": result["number"]}
    if cmd == "modify":
        current = args.from_version
        if current is None:
            current = client.request(path)["current_no"]
        result = client.request(path + "/tasks", {"prompt": args.prompt, "current_no": current,
                                                 "request_id": str(args.request_id)})
    if cmd == "status":
        tid = str(args.task) if args.task else None
    else:
        tid = result["task_id"]
        info["request_id"] = str(args.request_id)
        if not args.wait:
            return {**info, "task_id": tid, "state": "accepted"}
        print(json.dumps({**info, "task_id": tid}), file=sys.stderr)
    deadline = time.monotonic() + args.wait
    while True:
        project = client.request(path)
        tasks = project["tasks"]
        if not tid and tasks:
            tid = tasks[-1]["id"]
        task = next((t for t in tasks if t["id"] == tid), None)
        if not task:
            raise ValueError("没有找到任务")
        report = {**info, "name": project["name"], "current_no": project["current_no"],
                  "versions": [v["number"] for v in project["versions"]],
                  "task_id": tid, "state": task["state"], "outcome": task["outcome"],
                  "step": task["steps"][-1] if task["steps"] else None,
                  "draft": bool(project["draft_id"])}
        if task.get("progress"):
            report["progress"] = {k: v for k, v in task["progress"].items() if k != "tail"}
        if task["state"] not in ACTIVE:
            report["message"] = next((m["body"] for m in project["messages"]
                                      if m["role"] == "assistant" and m["task_id"] == tid), "")
            return report
        if time.monotonic() >= deadline:
            return report
        time.sleep(min(2, max(0, deadline - time.monotonic())))


if __name__ == "__main__":
    args = arguments()
    try:
        output = run(args, Client())
        print(json.dumps(output, ensure_ascii=False))
        if isinstance(output, dict):
            if output.get("state") in ("failed", "interrupted", "stopped"):
                sys.exit(1)
            if args.command in ("create", "modify", "status") and args.wait and output.get("state") in ACTIVE:
                sys.exit(2)
    except (ValueError, OSError, HTTPException, KeyError) as exc:
        print(json.dumps({"error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        sys.exit(1)
