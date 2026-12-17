# 测试运行说明

[首轮用例](../DOCS/09-test-cases.md) · [测试规范](../DOCS/07-testing.md)

测试在独立的 Docker Compose 测试环境运行。先从已有 `.env` 加载模型配置，`compose.test.yaml` 自动覆盖为专用登录和独立数据卷，不发布测试端口。必须使用 `-p atoms-lite-test`。

## 准备与运行

在仓库根目录构建并启动测试栈。可按需运行静态和 React 项目的多文件回归、列出 Playwright 用例、跳过真实生成或运行全部浏览器和 API 用例。

```sh
docker compose -p atoms-lite-test -f compose.yaml -f compose.test.yaml build
docker compose -p atoms-lite-test -f compose.yaml -f compose.test.yaml up -d --wait web
docker compose -p atoms-lite-test -f compose.yaml -f compose.test.yaml exec -T api python -m unittest discover -s tests -v
docker compose -p atoms-lite-test -f compose.yaml -f compose.test.yaml run --rm --no-deps tests npm run test:list
docker compose -p atoms-lite-test -f compose.yaml -f compose.test.yaml run --rm --no-deps tests npm test -- --grep-invert @generation
docker compose -p atoms-lite-test -f compose.yaml -f compose.test.yaml run --rm --no-deps tests
docker compose -p atoms-lite-test -f compose.yaml -f compose.test.yaml down
```

[多文件回归](../backend/tests/test_snapshot.py) 通过固定文件变更检查快照合并、非法路径、删除与恢复，使用测试库和真实 Chromium，不调用模型。[React 构建回归](../backend/tests/test_vite.py) 使用固定的 TSX 和 CSS Modules 示例，检查 npm 安装、依赖锁、编译失败与无须重新打包的版本恢复。测试容器需要通过下载代理访问 npm 官方仓库。[任务恢复回归](../backend/tests/test_recovery.py) 检查停止和提交的先后次序、草稿修复与放弃、只读问答、版本导出及过期恢复确认。运行时请确保上一批生成任务已经结束。

`down` 默认保留独立数据卷。带 `@generation` 的用例会调用真实模型，可能产生费用。L05 预期未登录请求在生成前被拒绝，也应使用隔离测试环境。测试串行运行，不自动重试或删除已有项目。

## Skill 测试

先启动上面的独立测试栈。下面的指令下载真实 ZIP，在临时目录调用 Python CLI 并使用真实模型创建和修改计数器，会产生模型费用。

```sh
docker compose -p atoms-lite-test -f compose.yaml -f compose.test.yaml exec -T -e ATOMS_TEST_SKILL_GENERATION=1 api python -m unittest discover -s tests -p test_skill.py -v
```

## 构建画中画测试

先启动上面的独立测试栈。下面的指令在虚拟显示器下运行带窗口的 Chromium，只运行原生画中画用例，检查切换标签页后的解码视频帧和退出时的轨道释放。

```sh
docker compose -p atoms-lite-test -f compose.yaml -f compose.test.yaml run --rm --no-deps -e ATOMS_TEST_PIP=1 tests xvfb-run -a npx playwright test --headed -g "画中画"
```

## 登录配置

- 从 [.env.example](../.env.example) 复制出项目根目录的 `.env`，已有配置时保留原文件。服务端读取 `ATOMS_LOGIN_USERNAME` 和 `ATOMS_LOGIN_PASSWORD`。该文件仅本机使用。密码不写入文档、命令行参数和公开仓库。
- 自动化只会为 localhost、127.0.0.1 或 IPv6 回环地址读取本地文件。远程地址需要 HTTPS，另通过测试环境的私密变量提供 `ATOMS_TEST_USERNAME` 和 `ATOMS_TEST_PASSWORD`。这两个变量也可以成对覆盖本地测试配置。
- 使用专用测试账号。保持截图、录像、追踪和调试请求日志关闭。输出证据前检查是否需要脱敏。测试报告、会话状态与本地配置不进入版本库。

## 测试先行约定

以下约定用于对齐页面、接口和测试。若设计调整，同时更新测试和说明。

| 场景 | 约定 |
| --- | --- |
| 登录页 | 输入框标签为「用户名」「密码」。按钮为「登录」「退出登录」。失败提示使用 alert。 |
| 会话 | `POST /api/auth/login` 接收 JSON 字段 `username`、`password`。成功 200 并设置 `atoms_session`，错误 401 且 `message` 为「用户名或密码错误」。`POST /api/auth/logout` 成功 204 并使原会话失效。 |
| 项目 | `POST /api/projects` 接收 `request_id`、`prompt` 和可选的 `stack`（默认 `react`，也可传 `static`），返回 202 和 `project_id`、`task_id`。列表返回 `items[].id`，详情含 `messages[]` 的 `role`、`body`、`task_id`。已登录时的错误码按 [接口草案](../DOCS/04-architecture.md) 处理。 |
| 工作台 | 首页输入框和聊天框的 data-testid 分别为 `project-prompt`、`chat-input`。按钮名为「创建并生成」「发送」。`project-link` 使用项目路径作为 href。 |
| 内容与状态 | `tool-step`、`user-message`、`show-diff`、`file-diff`、`preview-tab` 对应步骤、请求、差异入口、差异正文及预览页签。 |
| 预览 | `current-version` 与 `preview-version` 分别显示当前和实际展示的编号，如 V1。预览 iframe 使用 `project-preview`。生成网站内部通过可见文字和按钮角色定位。 |

登录失败提示、退出和日志检查可对照 OWASP 的[身份验证](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)、[会话管理](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)和[日志处理](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)指南。
