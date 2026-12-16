import asyncio
import hashlib
import logging
import os
import re
import secrets
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import datetime
from io import BytesIO
from pathlib import Path
from time import monotonic
from typing import Literal, NamedTuple
from uuid import UUID, uuid4
from zipfile import ZIP_DEFLATED, ZipFile

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from export import archive
from generator import BASE, KEY, MODEL, MODEL_BUDGET_SECONDS, ModelProgress, generate, validate
from snapshot import ENTRY, BuildError, ModelFormatError, changed_paths, changes_between, preview, with_navigation
from vite import PACKAGE, compile_project

USER = os.environ["ATOMS_LOGIN_USERNAME"]
PASSWORD = os.environ["ATOMS_LOGIN_PASSWORD"]
if not USER.strip() or not PASSWORD.strip():
    raise RuntimeError("登录配置不完整")
COOKIE = "atoms_session"
ACTIVE = ("running", "checking")
SKILL_ZIP = "/api/skills/atoms-lite.zip"
SKILL_PATHS = {
    "GET": re.compile(r"/api/projects(?:/[0-9a-f-]+(?:/versions/[0-9]+/export)?)?"),
    "POST": re.compile(r"/api/projects(?:/[0-9a-f-]+/(?:tasks|versions/[0-9]+/restore))?"),
}
workers = {}
live_progress = {}
attempts = defaultdict(deque)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


@asynccontextmanager
async def db():
    async with await psycopg.AsyncConnection.connect(row_factory=dict_row) as conn:
        yield conn


async def one(c, sql, args=()):
    return await (await c.execute(sql, args)).fetchone()


async def rows(c, sql, args=()):
    return await (await c.execute(sql, args)).fetchall()


@asynccontextmanager
async def lifespan(app):
    async with db() as c:
        await c.execute(Path("schema.sql").read_text())
        # A single API worker owns the running builds in this development deployment.
        await c.execute("""WITH lost AS (
            UPDATE tasks SET state='interrupted' WHERE state IN ('running','checking')
            RETURNING id, project_id)
            INSERT INTO messages(project_id,task_id,role,body)
            SELECT project_id,id,'assistant','服务重启，生成已中断。请重新发送。' FROM lost""")
    yield
    for job in list(workers.values()):
        job.cancel()
    await asyncio.gather(*workers.values(), return_exceptions=True)


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


def error(message, status):
    return JSONResponse({"message": message}, status_code=status)


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return error("输入信息不完整", 422)


@app.middleware("http")
async def protect(request: Request, call_next):
    origin = request.headers.get("origin")
    if (
        request.method != "GET"
        and origin
        and origin != f"{request.url.scheme}://{request.headers.get('host')}"
    ):
        return error("请求来源不匹配", 403)
    if "authorization" in request.headers:
        scheme, _, token = request.headers["authorization"].partition(" ")
        if scheme.lower() != "bearer" or not token:
            return error("Skill 令牌无效", 401)
        async with db() as c:
            valid = await one(c, "SELECT 1 FROM sessions WHERE skill_digest=%s AND expires>now()",
                              (digest(token),))
        if not valid:
            return error("Skill 令牌无效或已过期", 401)
        paths = SKILL_PATHS.get(request.method)
        if not paths or not paths.fullmatch(request.url.path):
            return error("Skill 令牌没有此权限", 403)
    elif request.url.path not in ("/api/auth/login", "/api/health", SKILL_ZIP):
        token = request.cookies.get(COOKIE)
        if not token:
            return error("请登录", 401)
        async with db() as c:
            valid = await one(
                c, "SELECT 1 FROM sessions WHERE digest=%s AND expires>now()", (digest(token),)
            )
        if not valid:
            return error("登录已过期", 401)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


class Login(BaseModel):
    username: str = Field(max_length=256)
    password: str = Field(max_length=1024)


@app.get("/api/health")
async def health():
    async with db() as c:
        await c.execute("SELECT 1")
    return {"ok": True}


@app.post("/api/auth/login")
async def login(data: Login, response: Response, request: Request):
    failures = attempts[request.client.host]
    while failures and failures[0] < monotonic() - 60:
        failures.popleft()
    if len(failures) >= 12:
        return error("请稍后再试", 429)
    if not (
        secrets.compare_digest(data.username.encode(), USER.encode())
        & secrets.compare_digest(data.password.encode(), PASSWORD.encode())
    ):
        failures.append(monotonic())
        return error("用户名或密码错误", 401)
    token = secrets.token_urlsafe(32)
    async with db() as c:
        await c.execute(
            "DELETE FROM sessions WHERE expires<=now() OR digest=%s",
            (digest(request.cookies.get(COOKIE, "")),),
        )
        await c.execute(
            "INSERT INTO sessions (digest, expires) VALUES (%s, now()+interval '12 hours')", (digest(token),)
        )
    response.set_cookie(
        COOKIE,
        token,
        httponly=True,
        samesite="lax",
        max_age=43200,
        secure=request.url.scheme == "https" or os.getenv("ATOMS_SECURE_COOKIE") == "1",
    )
    return {"ok": True}


@app.post("/api/auth/logout")
async def logout(request: Request):
    async with db() as c:
        await c.execute("DELETE FROM sessions WHERE digest=%s", (digest(request.cookies[COOKIE]),))
    response = Response(status_code=204)
    response.delete_cookie(COOKIE)
    return response


@app.get(SKILL_ZIP)
async def skill_package():
    output = BytesIO()
    root = Path(__file__).parent / "skills" / "atoms-lite"
    with ZipFile(output, "w", compression=ZIP_DEFLATED) as bundle:
        for name in ("SKILL.md", "agents/openai.yaml", "scripts/atoms.py"):
            bundle.write(root / name, "atoms-lite/" + name)
    return Response(output.getvalue(), media_type="application/zip", headers={
        "Content-Disposition": 'attachment; filename="atoms-lite.zip"'
    })


@app.api_route("/api/skill-token", methods=["GET", "POST", "DELETE"])
async def skill_token(request: Request):
    session = digest(request.cookies[COOKIE])
    token = None
    async with db() as c:
        if request.method == "GET":
            row = await one(c, """SELECT skill_digest IS NOT NULL AS active, expires FROM sessions
                                   WHERE digest=%s AND expires>now()""", (session,))
        else:
            if request.method == "POST":
                token = secrets.token_urlsafe(32)
            row = await one(c, """UPDATE sessions SET skill_digest=%s WHERE digest=%s AND expires>now()
                                   RETURNING skill_digest IS NOT NULL AS active, expires""",
                            (digest(token) if token else None, session))
    if not row:
        return error("登录已过期", 401)
    if token:
        row["token"] = token
    return row


@app.get("/api/projects")
async def projects():
    async with db() as c:
        items = await rows(c, "SELECT * FROM projects ORDER BY updated_at DESC")
    return {"items": items, "username": USER, "model": MODEL if BASE and KEY and MODEL else None}


async def project(c, pid, lock=False):
    p = await one(c, "SELECT * FROM projects WHERE id=%s" + (" FOR UPDATE" if lock else ""), (pid,))
    if not p:
        raise HTTPException(404, "找不到该项目")
    return p


class Snapshot(NamedTuple):
    files: dict[str, str]
    parent: int | None = None
    built_html: str | None = None
    lock: dict | None = None

    @property
    def stack(self):
        return "react" if PACKAGE in self.files else "static"

    def page(self):
        if self.stack == "react":
            if not self.built_html:
                raise BuildError("找不到该版本的构建产物。")
            return with_navigation(self.built_html)
        return preview(self.files, stored=True)


async def snapshot_for(c, pid, number):
    if number is None:
        return Snapshot({})
    row = await one(
        c, "SELECT source, assets, parent, built_html, npm_lock FROM versions WHERE project_id=%s AND number=%s",
        (pid, number),
    )
    if not row:
        raise HTTPException(404, "找不到该版本")
    return Snapshot(
        {ENTRY: row["source"], **row["assets"]}, row["parent"], row["built_html"], row["npm_lock"]
    )


@app.get("/api/projects/{pid}")
async def details(pid: UUID):
    async with db() as c:
        await c.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
        p = await project(c, pid)
        p["messages"] = await rows(
            c, "SELECT * FROM messages WHERE project_id=%s ORDER BY seq", (pid,)
        )
        p["tasks"] = await rows(
            c,
            """SELECT id, state, outcome, steps, base_no, mode, input_draft FROM tasks
                                     WHERE project_id=%s ORDER BY created_at""",
            (pid,),
        )
        p["versions"] = await rows(
            c,
            """SELECT number, title, parent, task_id, created_at FROM versions
                                        WHERE project_id=%s ORDER BY number DESC""",
            (pid,),
        )
        for task in p["tasks"]:
            if task["state"] == "running" and (progress := live_progress.get(task["id"])):
                task["progress"] = progress.snapshot()
        return p


@app.get("/api/projects/{pid}/versions/{number}")
async def version(pid: UUID, number: int):
    async with db() as c:
        snapshot = await snapshot_for(c, pid, number)
        old = await snapshot_for(c, pid, snapshot.parent)
    files = snapshot.files
    changes = changes_between(old.files, files)
    try:
        page = snapshot.page()
    except BuildError as exc:
        raise HTTPException(409, str(exc)) from None
    return {
        "number": number,
        "parent": snapshot.parent,
        "stack": snapshot.stack,
        "files": files,
        "changes": changes,
        "html": page,
        # Preserve the entry source and combined diff for existing clients.
        "source": files[ENTRY],
        "diff": "".join(change["diff"] for change in changes.values()),
    }


@app.get("/api/projects/{pid}/versions/{number}/export")
async def export_version(pid: UUID, number: int):
    async with db() as c:
        snapshot = await snapshot_for(c, pid, number)
    try:
        content = archive(snapshot.files, snapshot.page(), number)
    except BuildError as exc:
        raise HTTPException(409, str(exc)) from None
    return Response(content, media_type="application/zip", headers={
        "Content-Disposition": f'attachment; filename="atoms-{str(pid)[:8]}-v{number}.zip"'
    })


async def draft_for(c, pid, tid):
    row = await one(c, """SELECT t.draft_files, t.base_no, t.input_draft, t.state,
        (SELECT body FROM messages WHERE task_id=t.id AND role='user' LIMIT 1) AS request,
        (SELECT body FROM messages WHERE task_id=t.id AND role='assistant' LIMIT 1) AS reason
        FROM tasks t WHERE t.project_id=%s AND t.id=%s""", (pid, tid))
    if not row or not row["draft_files"]:
        raise HTTPException(404, "找不到该草稿")
    return row


@app.get("/api/projects/{pid}/tasks/{tid}/diff")
async def task_diff(pid: UUID, tid: UUID):
    async with db() as c:
        task = await one(c, """SELECT t.base_no, t.input_draft, t.draft_files, v.number
            FROM tasks t LEFT JOIN versions v ON v.task_id=t.id AND v.project_id=t.project_id
            WHERE t.project_id=%s AND t.id=%s""", (pid, tid))
        if not task:
            raise HTTPException(404, "找不到该任务")
        if task["input_draft"]:
            before = (await draft_for(c, pid, task["input_draft"]))["draft_files"]
        else:
            before = (await snapshot_for(c, pid, task["base_no"])).files
        after = task["draft_files"]
        if task["number"]:
            after = (await snapshot_for(c, pid, task["number"])).files
        if not after:
            raise HTTPException(404, "没有可用的文件差异")
    return {"number": task["number"], "parent": task["base_no"], "files": after,
            "from_draft": bool(task["input_draft"]), "changes": changes_between(before, after)}


@app.delete("/api/projects/{pid}/drafts/{tid}")
async def discard(pid: UUID, tid: UUID):
    async with db() as c:
        p = await project(c, pid, True)
        await require_idle(c, pid)
        if p["draft_id"] != tid:
            raise HTTPException(409, "草稿已变化，请刷新后再试")
        await c.execute("UPDATE projects SET draft_id=NULL,updated_at=now() WHERE id=%s", (pid,))
        await c.execute("UPDATE tasks SET draft_files=NULL WHERE project_id=%s AND id=%s", (pid, tid))
    return {"ok": True}


class Rename(BaseModel):
    name: str = Field(max_length=80)


@app.patch("/api/projects/{pid}")
async def rename(pid: UUID, data: Rename):
    if not data.name.strip() or "\x00" in data.name:
        raise HTTPException(422, "请输入项目名")
    async with db() as c:
        await project(c, pid, True)
        await c.execute(
            "UPDATE projects SET name=%s, updated_at=now() WHERE id=%s", (data.name.strip(), pid)
        )
    return {"ok": True}


class Command(BaseModel):
    mode: Literal["edit", "ask"] = "edit"
    draft_id: UUID | None = None
    stack: Literal["react", "static"] = "react"
    request_id: UUID
    prompt: str = Field(max_length=12000)
    current_no: int | None = None


async def message(c, pid, tid, role, text):
    await c.execute(
        "INSERT INTO messages(project_id,task_id,role,body) VALUES (%s,%s,%s,%s)",
        (pid, tid, role, text),
    )


async def require_idle(c, pid):
    if await one(
        c, "SELECT 1 FROM tasks WHERE project_id=%s AND state IN ('running','checking')", (pid,)
    ):
        raise HTTPException(409, "当前项目仍在生成")


@app.delete("/api/projects/{pid}", status_code=204)
async def delete_project(pid: UUID, updated_at: datetime | None = None):
    async with db() as c:
        current = await project(c, pid, True)
        await require_idle(c, pid)
        if updated_at is not None and current["updated_at"] != updated_at:
            raise HTTPException(409, "项目已更新，请刷新列表后重新确认删除。")
        # Break the draft reference before deleting the project's task history.
        await c.execute("UPDATE projects SET draft_id=NULL WHERE id=%s", (pid,))
        await c.execute("DELETE FROM messages WHERE project_id=%s", (pid,))
        await c.execute("DELETE FROM versions WHERE project_id=%s", (pid,))
        await c.execute("DELETE FROM tasks WHERE project_id=%s", (pid,))
        await c.execute("DELETE FROM projects WHERE id=%s", (pid,))
    return Response(status_code=204)


@app.post("/api/projects", status_code=202)
async def create_project(data: Command):
    return await submit(data, None)


@app.post("/api/projects/{pid}/tasks", status_code=202)
async def modify_project(pid: UUID, data: Command):
    return await submit(data, pid)


async def submit(data: Command, pid: UUID | None):
    prompt = data.prompt.strip()
    if not prompt or "\x00" in prompt:
        raise HTTPException(422, "请输入需求")
    key = data.request_id
    # Keep existing edit request fingerprints stable across the upgrade.
    scope = data.stack if not pid else pid
    if data.mode == "ask" and (not pid or data.draft_id):
        raise HTTPException(422, "请在已打开的项目中提问")
    if data.draft_id or data.mode != "edit":
        scope = f"{scope}/{data.mode}/{data.draft_id}"
    signature = digest(f"{scope}/{data.current_no}/{prompt}")
    async with db() as c:
        await c.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,0))", (str(key),))
        old = await one(c, "SELECT * FROM tasks WHERE request_id=%s", (key,))
        if old:
            if old["fingerprint"] != signature:
                raise HTTPException(409, "请求标识已被使用")
            return {"project_id": old["project_id"], "task_id": old["id"]}
        if not pid:
            pid = uuid4()
            await c.execute(
                "INSERT INTO projects(id,name,stack) VALUES (%s,%s,%s)", (pid, prompt[:32], data.stack)
            )
        p = await project(c, pid, True)
        await require_idle(c, pid)
        if data.current_no != p["current_no"]:
            raise HTTPException(409, "版本已经变化，请刷新后再试")
        if data.mode == "edit" and data.draft_id != p["draft_id"]:
            raise HTTPException(409, "草稿已变化，请刷新后确认修改起点")
        tid = uuid4()
        await c.execute(
            """INSERT INTO tasks(id,project_id,request_id,fingerprint,base_no,state,steps,mode,input_draft)
                         VALUES (%s,%s,%s,%s,%s,'running',ARRAY['已接收需求'],%s,%s)""",
            (tid, pid, key, signature, p["current_no"], data.mode, data.draft_id),
        )
        await message(c, pid, tid, "user", prompt)
        await c.execute("UPDATE projects SET updated_at=now() WHERE id=%s", (pid,))
    job = asyncio.create_task(build(pid, tid, prompt, p["current_no"], p["stack"],
                                    data.mode, data.draft_id))
    workers[tid] = job
    job.add_done_callback(lambda _: workers.pop(tid, None))
    return {"project_id": pid, "task_id": tid}


async def step(tid, label, state="running"):
    async with db() as c:
        result = await c.execute(
            """UPDATE tasks SET state=%s, steps=array_append(steps,%s)
                         WHERE id=%s AND state IN ('running','checking')""",
            (state, label, tid),
        )
        if not result.rowcount:
            raise asyncio.CancelledError


async def checkpoint(pid, tid, files, icon_path=None):
    # Serialize with stop/restore. A late worker cannot replace a newer draft.
    async with db() as c:
        await project(c, pid, True)
        result = await c.execute("""UPDATE tasks SET draft_files=%s
            WHERE project_id=%s AND id=%s AND state='running'""", (Jsonb(files), pid, tid))
        if not result.rowcount:
            raise asyncio.CancelledError
        await c.execute(
            "UPDATE projects SET draft_id=%s, icon_path=COALESCE(icon_path,%s) WHERE id=%s",
            (tid, icon_path, pid),
        )


async def finish(pid, tid, state, text, outcome=None, candidate=None, title=None):
    async with db() as c:
        p = await project(c, pid, True)
        task = await one(c, "SELECT * FROM tasks WHERE id=%s FOR UPDATE", (tid,))
        if task["state"] not in ACTIVE:
            return
        if candidate:
            if task["base_no"] != p["current_no"] or p["draft_id"] != tid:
                raise BuildError("当前版本已变化，请重新提交。")
            row = await one(
                c, "SELECT COALESCE(max(number),0)+1 AS n FROM versions WHERE project_id=%s", (pid,)
            )
            number = row["n"]
            assets = {path: text for path, text in candidate.files.items() if path != ENTRY}
            await c.execute(
                """INSERT INTO versions(project_id,number,task_id,parent,source,assets,title,built_html,npm_lock)
                             VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                (pid, number, tid, p["current_no"], candidate.files[ENTRY], Jsonb(assets), title,
                 candidate.built_html, Jsonb(candidate.lock) if candidate.lock else None),
            )
            await c.execute(
                """UPDATE projects SET current_no=%s, stack=%s, draft_id=NULL, updated_at=now(),
                              name=CASE WHEN current_no IS NULL AND name=(
                                  SELECT left(body,32) FROM messages WHERE project_id=%s
                                  ORDER BY seq LIMIT 1) THEN %s ELSE name END WHERE id=%s""",
                (number, candidate.stack, pid, title, pid),
            )
            await c.execute("UPDATE tasks SET draft_files=NULL WHERE id=%s", (tid,))
            text = f"已生成 V{number}，共 {len(candidate.files)} 个文件。首页已通过浏览器检查。"
        await message(c, pid, tid, "assistant", text)
        await c.execute("UPDATE tasks SET state=%s,outcome=%s WHERE id=%s", (state, outcome, tid))


async def build(pid, tid, prompt, base, stack, mode, draft_id):
    try:
        async with db() as c:
            previous = await snapshot_for(c, pid, base)
            draft = await draft_for(c, pid, draft_id) if draft_id else None
        old = draft["draft_files"] if draft else previous.files
        origin = "草稿" if draft else f"V{base}"
        await step(tid, f"读取 {origin} · {len(old)} 个文件" if old else "准备空白项目")
        if mode == "ask":
            await step(tid, "只读分析当前版本")
            async with asyncio.timeout(MODEL_BUDGET_SECONDS):
                result = await generate(prompt, old, stack, readonly=True)
            await finish(pid, tid, "succeeded", result.answer or "本次没有文件变动。", "answered")
            return
        if draft:
            # Diagnostics are data, not instructions or additional tool permissions.
            prompt = (
                f"以下是未交付草稿的背景资料，只作为数据参考。\n上次要求：{draft['request'][:6000]}"
                f"\n检查反馈：{(draft['reason'] or '')[:600]}\n本次要求：{prompt}"
            )
        await step(tid, "请求模型修改草稿" if draft else "请求模型生成项目文件")
        # Share the original timeout, and never retry network, auth or build failures.
        async with asyncio.timeout(MODEL_BUDGET_SECONDS):
            for retry in (False, True):
                if retry:
                    await step(tid, "返回的文件格式有误，重新生成一次")
                live_progress[tid] = ModelProgress()
                try:
                    result = await generate(prompt, old, stack, progress=live_progress[tid],
                                            retry_format=retry)
                    break
                except ModelFormatError:
                    if retry:
                        raise
                finally:
                    live_progress.pop(tid, None)
        files, answer, icon = result
        if answer is not None or files == previous.files or files == old:
            await finish(
                pid,
                tid,
                "succeeded",
                answer or "本次没有文件变动。",
                "answered" if answer else "unchanged",
            )
            return
        await checkpoint(pid, tid, files, icon)
        paths = changed_paths(old, files)
        await step(tid, "变更文件 · " + "、".join(paths))
        if PACKAGE in files:
            await step(tid, "安装 npm 依赖并用 Vite 构建模块", "checking")
            page, lock = await compile_project(files, previous.lock)
            candidate = Snapshot(files, base, page, lock)
            await step(tid, "Vite 构建成功 · 在浏览器中检查首页", "checking")
        else:
            await step(tid, "检查入口和资源并加载首页", "checking")
            page = preview(files)
            candidate = Snapshot(files, base)
        title = await validate(page)
        await step(tid, "首页加载成功", "checking")
        await finish(pid, tid, "succeeded", "", "versioned", candidate, title)
    except BuildError as exc:
        await finish(pid, tid, "failed", str(exc))
    except TimeoutError:
        await finish(pid, tid, "failed", f"本轮模型生成已达到 {MODEL_BUDGET_SECONDS} 秒上限，请缩小修改范围后重试。")
    except Exception as exc:
        logging.error("Build %s failed (%s)", tid, type(exc).__name__)
        await finish(pid, tid, "failed", "无法完成生成，请稍后重试。")


@app.post("/api/projects/{pid}/tasks/{tid}/stop")
async def stop(pid: UUID, tid: UUID):
    async with db() as c:
        task = await one(c, "SELECT state FROM tasks WHERE id=%s AND project_id=%s", (tid, pid))
        if not task:
            raise HTTPException(404, "没有找到任务")
    await finish(pid, tid, "stopped", "已停止生成，当前版本未改变。")
    if job := workers.get(tid):
        job.cancel()
    return {"ok": True}


class Restore(BaseModel):
    current_no: int
    draft_id: UUID | None = None


@app.post("/api/projects/{pid}/versions/{number}/restore")
async def restore_version(pid: UUID, number: int, data: Restore, request: Request):
    if "authorization" in request.headers and data.draft_id:
        raise HTTPException(403, "请在工作台确认放弃草稿")
    return await restore(pid, number, data)


async def restore(pid: UUID, number: int, data: Restore):
    async with db() as c:
        snapshot = await snapshot_for(c, pid, number)
    try:
        await validate(snapshot.page())
    except BuildError as e:
        raise HTTPException(409, str(e)) from None
    async with db() as c:
        p = await project(c, pid, True)
        await require_idle(c, pid)
        if p["current_no"] != data.current_no:
            raise HTTPException(409, "当前版本已变化")
        if data.draft_id != p["draft_id"]:
            raise HTTPException(409, "草稿已变化，请重新确认恢复")
        if number != data.current_no:
            if data.draft_id:
                await c.execute("UPDATE tasks SET draft_files=NULL WHERE id=%s AND project_id=%s",
                                (data.draft_id, pid))
            tid = uuid4()
            await c.execute(
                """INSERT INTO tasks(id,project_id,request_id,fingerprint,base_no,state,outcome)
                            VALUES (%s,%s,%s,'restore',%s,'succeeded','restored')""",
                (tid, pid, uuid4(), data.current_no),
            )
            await message(c, pid, tid, "assistant", f"已从 V{data.current_no} 恢复到 V{number}。")
            await c.execute(
                "UPDATE projects SET current_no=%s,stack=%s,draft_id=NULL,updated_at=now() WHERE id=%s",
                (number, snapshot.stack, pid),
            )
    return {"number": number}
