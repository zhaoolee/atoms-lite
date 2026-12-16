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
