import asyncio
import json
from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch
from uuid import uuid4

import httpx
from fastapi import HTTPException

import generator
import main


def event(**delta):
    return ("data: " + json.dumps({"choices": [{"delta": delta}]}, ensure_ascii=False) + "\n\n").encode()


class StreamingTests(IsolatedAsyncioTestCase):
    def client(self, handler):
        client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        self.enterContext(patch.multiple(generator, BASE="https://model.invalid", MODEL="test", KEY="test"))
        self.enterContext(patch.object(generator.httpx, "AsyncClient", return_value=client))

    async def test_partial_files_no_reasoning_or_untrusted_paths(self):
        progress = generator.ModelProgress()
        progress.receive({"reasoning_content": "private"})
        info = progress.snapshot()
        self.assertEqual((info["phase"], info["chunks"]), ("analyzing", 1))
        self.assertNotIn("private", str(info))
        progress.receive({"content": '```json\n{"icon_path":"private","files":{"../bad.js":"private","app.js":null,'})
        progress.receive({"content": '"index.html":"<html>","src/App.jsx":"一\\n二\\n三\\n四\\n五'})
        info = progress.snapshot()
        self.assertEqual(info["paths"], ["index.html", "src/App.jsx"])
        self.assertEqual(info["lines"], 5)
        self.assertEqual(info["tail"], ["二", "三", "四", "五"])
        self.assertNotIn("private", str(info))

    async def test_model_stream_and_final_parser(self):
        files = {"index.html": "<html>计数器</html>"}
        text = json.dumps({"files": files}, ensure_ascii=False)

        def respond(request):
            self.assertTrue(json.loads(request.content)["stream"])
            data = b": ping\n\n" + event(reasoning_content="private") + event(content=text[:8])
            data += event(content=text[8:]) + b'data: {"choices":[]}\n\ndata: [DONE]\n\n'
            return httpx.Response(200, headers={"content-type": "text/event-stream; charset=utf-8"}, content=data)

        self.client(respond)
        progress = generator.ModelProgress()
        result = await generator.generate("示例", {}, "static", progress=progress)
        self.assertEqual(result.files, files)
        self.assertEqual(progress.characters, len(text))

    async def test_incomplete_stream_does_not_commit(self):
        self.client(lambda _: httpx.Response(200, headers={"content-type": "text/event-stream"},
                                             content=event(content='{"files":{}}')))
        with self.assertRaisesRegex(main.BuildError, "中断"):
            await generator.complete([], generator.ModelProgress())

    async def test_stream_rejected_falls_back_to_original_json(self):
        calls = []

        def respond(request):
            calls.append(json.loads(request.content).get("stream"))
            if len(calls) == 1:
                return httpx.Response(400, json={"error": "stream is unsupported"})
            return httpx.Response(200, json={"choices": [{"message": {"content": "reply"}}]})

        self.client(respond)
        progress = generator.ModelProgress()
        self.assertEqual(await generator.complete([], progress), "reply")
        self.assertEqual(calls, [True, None])
        self.assertEqual(progress.phase, "buffered")

    async def test_live_details_stop_and_delete(self):
        ready = asyncio.Event()

        async def wait_for_output(messages, progress):
            progress.receive({"content": '{"files":{"index.html":"<html>'})
            ready.set()
            await asyncio.Event().wait()

        with patch.object(generator, "complete", wait_for_output):
            task = await main.submit(main.Command(request_id=uuid4(), prompt="流式测试"), None)
            pid, tid = task["project_id"], task["task_id"]
            worker = main.workers[tid]
            await asyncio.wait_for(ready.wait(), 5)
            try:
                project = await main.details(pid)
                self.assertEqual(project["tasks"][-1]["progress"]["paths"], ["index.html"])
                self.assertIsNone(project["draft_id"])
                with self.assertRaises(HTTPException) as conflict:
                    await main.delete_project(pid)
                self.assertEqual(conflict.exception.status_code, 409)
            finally:
                await main.stop(pid, tid)
                await asyncio.gather(worker, return_exceptions=True)
            self.assertNotIn(tid, main.live_progress)
            self.assertNotIn("progress", (await main.details(pid))["tasks"][-1])
            self.assertEqual((await main.delete_project(pid)).status_code, 204)


class TimedStream(httpx.AsyncByteStream):
    def __init__(self, parts):
        self.parts = parts

    async def __aiter__(self):
        for delay, chunk in self.parts:
            await asyncio.sleep(delay)
            yield chunk


class TimeoutTests(IsolatedAsyncioTestCase):
    def model(self, parts, content_type="text/event-stream", first=0.3, idle=0.12):
        self.enterContext(patch.multiple(generator, BASE="https://model.invalid", MODEL="test",
                                         KEY="test", FIRST_OUTPUT_SECONDS=first, IDLE_SECONDS=idle))
        def respond(request):
            return httpx.Response(200, headers={"content-type": content_type}, stream=TimedStream(parts))
        client = httpx.AsyncClient(transport=httpx.MockTransport(respond))
        self.enterContext(patch.object(generator.httpx, "AsyncClient", return_value=client))

    async def test_keepalives_and_empty_deltas_do_not_count_as_first_output(self):
        self.model([(0.02, part) for part in [b": heartbeat\n\n", event(role="assistant"),
                    event(content=""), b'data: {"choices":[]}\n\n'] * 5], first=0.12)
        with self.assertRaisesRegex(main.BuildError, "首次输出"):
            await generator.complete([], generator.ModelProgress())

    async def test_keepalives_do_not_renew_idle_deadline(self):
        self.model([(0, event(content="start"))] + [(0.03, b": ping\n\n")] * 10)
        with self.assertRaisesRegex(main.BuildError, "没有新输出"):
            await generator.complete([], generator.ModelProgress())

    async def test_real_progress_renews_deadline_beyond_initial_limit(self):
        self.model([(0.05, event(reasoning_content="private"))] * 4 +
                   [(0.05, event(content="A")), (0.05, event(content="B")), (0, b"data: [DONE]\n\n")],
                   first=0.18, idle=0.18)
        progress = generator.ModelProgress()
        self.assertEqual(await generator.complete([], progress), "AB")
        self.assertEqual((progress.characters, progress.chunks), (2, 6))

    async def test_buffered_response_has_idle_deadline(self):
        self.model([(0, b'{"choices":'), (0.35, b"[]}")], content_type="application/json")
        with self.assertRaisesRegex(main.BuildError, "没有新输出"):
            await generator.complete([])

    async def test_generation_budget_is_shared_across_format_retry(self):
        async def generate(*args, progress, retry_format):
            if not retry_format:
                await asyncio.sleep(0.17)
                raise main.ModelFormatError("bad response")
            for _ in range(6):
                progress.receive({"content": "data"})
                await asyncio.sleep(0.035)
            self.fail("Retry incorrectly received a fresh budget")

        with patch.object(main, "MODEL_BUDGET_SECONDS", 0.32), patch.object(main, "generate", generate):
            job = await main.submit(main.Command(request_id=uuid4(), prompt="超时回归"), None)
            await main.workers[job["task_id"]]
        project = await main.details(job["project_id"])
        self.assertEqual(project["tasks"][-1]["state"], "failed")
        self.assertIn("重新生成一次", project["tasks"][-1]["steps"][-1])
        self.assertIn("上限", project["messages"][-1]["body"])
        self.assertFalse(project["versions"])
        self.assertIsNone(project["draft_id"])
        self.assertNotIn(job["task_id"], main.live_progress)
