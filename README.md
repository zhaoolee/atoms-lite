# Atoms Lite

在浏览器中描述想做的网页，预览结果，再通过对话修改。每次成功生成都会保存源码、版本和对话，可以比较差异或恢复旧版。

[三分钟体验与关键取舍](GUIDE.md) · [界面预览](#界面预览) · [本地运行](#本地运行) · [技术栈](#技术栈) · [项目目录](#项目目录) · [运行测试](TOOLS/testing.md)

[实现思路与关键取舍](#实现思路与关键取舍) · [当前完成程度](#当前完成程度) · [后续扩展与优先级](#后续扩展与优先级)

在工作台选择「只读提问」可以问当前代码，不产生文件改动。构建或首屏检查失败时，可以查看差异、修复或放弃草稿。成功版本可从预览工具栏或版本历史下载 ZIP，包含源码和可直接打开的离线预览。

## 界面预览

### 登录页（日间）

![白天的像素山景与登录表单](DOCS/screenshots/login.png)

### 登录页互动

![输入用户名时月亮光晕增强，输入密码时小屋亮灯](DOCS/screenshots/login-interaction.png)

### 项目入口

![在首页新建项目或从侧栏打开最近的项目](DOCS/screenshots/projects.png)

### 实时生成预览

![对话修改后预览支持中英文切换的像素专注时钟](DOCS/screenshots/live-preview.png)

### 在线查看源码

![在文件树中选择文件并查看源码](DOCS/screenshots/source-code.png)

### 查看代码变更

![对比版本间新增和删除的代码](DOCS/screenshots/code-diff.png)

## 本地运行

需要 Docker 和支持 `!reset` 的 Docker Compose v2。首次使用时在仓库根目录执行以下命令，已有 `.env` 会保留。

```sh
cp -n .env.example .env
```

在 `.env` 中填写五项配置。带有 `$`、空格或 `#` 的值建议用单引号包裹。

| 变量 | 用途 |
| --- | --- |
| `ATOMS_LOGIN_USERNAME`、`ATOMS_LOGIN_PASSWORD` | 工作台的唯一预设账号和密码，无注册入口 |
| `ATOMS_BASE_URL` | 兼容 Chat Completions 的接口根地址，通常以 `/v1` 结尾，容器内须能访问 |
| `ATOMS_API_KEY`、`ATOMS_MODEL` | 对应接口的密钥和模型名称 |

```sh
docker compose up -d --build --wait web
```

打开 [本地工作台](http://127.0.0.1:5173)，登录后在输入框底部选择「React + Vite」或「静态 HTML」。选「计数器」并发送，再输入「增加一个每次加五的按钮」。工作台可切换预览和代码，点击右上角历史图标可以恢复旧版。再次生成会从恢复后的版本继续，旧版本仍可查看。

## 技术栈

| 技术 | 用途 |
| --- | --- |
| React 19 + Vite 7 + Lucide React | 用 React 构建工作台界面，Vite 提供热更新和打包，Lucide 提供图标 |
| Python 3.12 + FastAPI + Uvicorn | 提供登录、项目管理、生成任务和版本恢复接口 |
| HTTPX | 调用兼容 Chat Completions 的模型接口 |
| PostgreSQL 16 + Psycopg 3 | 保存项目、版本、源码与对话 |
| Node.js 22 + npm + Vite | 在独立容器中构建生成的 React 项目 |
| Playwright + Chromium | 保存版本前检查首页能否加载，在测试环境中验证用户操作流程 |
| Docker Compose | 编排开发与测试环境 |

## 项目目录

| 路径 | 说明 |
| --- | --- |
| [frontend/src/](frontend/src/) | [main.jsx](frontend/src/main.jsx) 负责登录和项目首页，[Workspace.jsx](frontend/src/Workspace.jsx) 管理对话与预览，[ProjectFiles.jsx](frontend/src/ProjectFiles.jsx) 展示文件树、源码和版本差异。 |
| [backend/](backend/) | [main.py](backend/main.py) 定义 API，[generator.py](backend/generator.py) 调用模型，[snapshot.py](backend/snapshot.py) 合并文件改动并计算差异，[export.py](backend/export.py) 生成下载包。数据表定义见 [schema.sql](backend/schema.sql)。 |
| [builder/](builder/) | [compile.mjs](builder/compile.mjs) 构建生成的 React 项目，[registry.mjs](builder/registry.mjs) 代理 npm 依赖下载。 |
| [TOOLS/](TOOLS/) | [checker.mjs](TOOLS/checker.mjs) 在浏览器中检查生成的页面。[testing.md](TOOLS/testing.md) 列出测试命令和环境要求。 |
| [frontend/tests/e2e/](frontend/tests/e2e/) | 用浏览器验证登录、创建项目和修改预览等操作。 |
| [backend/tests/](backend/tests/) | 包含 Python 单元测试和 [API 集成测试](backend/tests/integration/)。 |
| [DOCS/screenshots/](DOCS/screenshots/) | 存放本页「界面预览」使用的原图。 |
| [.env.example](.env.example) | 本地配置模板，列出登录账号和模型接口所需的环境变量。 |
| [compose.yaml](compose.yaml) | 定义工作台、API、数据库、构建、依赖代理和浏览器检查服务。 |
| [compose.test.yaml](compose.test.yaml) | 在开发配置上叠加测试服务和测试账号。[playwright.config.mjs](playwright.config.mjs) 指定前端和 API 测试目录。 |

## 实现思路与关键取舍

假设计数器 V1 已经支持「加一」和「重置」，现在要加一个「加五」按钮。**在新页面通过检查之前，用户仍能打开 V1。** 这决定了每次修改如何从一条对话变成一个可恢复的版本。

1. **模型提出文件改动，服务端负责执行。** 模型返回需要新增、替换或删除的文件，服务端把它们合并到起始版本，未涉及的文件原样保留。这样能逐文件查看差异，代价是项目要遵循平台支持的构建方式，不能自定义安装脚本。
2. **先存草稿，再构建和检查。** React 项目在独立容器中用 Vite 打包，静态项目直接组装页面。另一个容器用 Chromium 检查首页是否有可见内容、是否出现脚本错误。启动浏览器会增加等待时间，但能在切换版本前发现白屏。检查失败时，用户可以对照草稿和错误信息继续修复。
3. **保存完整快照，保留版本来源。** 检查通过后，服务端在同一笔数据库事务中写入 V2 并切换当前版本。恢复 V1 后再改标题会得到基于 V1 的 V3，V2 仍可下载。完整快照占用更多存储空间，换来恢复时无需再次调用模型或重新构建。

## 当前完成程度

当前版本适合用一个预设账号制作和迭代小型前端应用。同一账号的不同会话共享项目。

| 状态 | 功能范围 | 验证情况与限制 |
| --- | --- | --- |
| 已实现 | 用对话创建 React 或静态 HTML 项目，操作预览，追加需求，刷新后从项目列表重开。 | [计数器测试](frontend/tests/e2e/counter.spec.mjs)验证新增按钮和重开后的交互。 |
| 已实现 | 只读提问、查看源码和差异、修复或放弃草稿、恢复旧版并继续修改，下载源码和离线预览。 | [博客测试](frontend/tests/e2e/blog.spec.mjs)验证局部改色与版本来源，[恢复测试](backend/tests/test_recovery.py)覆盖草稿修复、放弃和导出。 |
| 部分完成 | 用户可以停止任务。服务重启后，执行中的任务会标记为中断，已保存的草稿可以继续修改，任务不会自动续跑。 | 已覆盖部分停止与恢复场景，断线重连、数据库写入失败和跨项目资源隔离仍需系统验证。 |
| 尚未实现 | 团队权限、生成网站的独立后端、一键公网发布。 | 目前可在工作台预览，或下载 ZIP 后自行部署前端页面。 |

## 后续扩展与优先级

我会先解决每次修改都可能遇到的问题，再扩大使用规模。以下是建议的投入顺序。

| 优先级 | 下一步 | 为什么排在这里 |
| --- | --- | --- |
| **P0** | **随版本保存交互测试。** 例如从 0 开始，依次点击「加五」「加一」「重置」，预期结果是 5、6、0。用户确认后，每次修改都自动重放，失败时指出具体步骤。 | 首页能打开，按钮仍可能算错。自动重放能直接发现新改动破坏了哪些旧功能。 |
| **P1** | **让中断的任务可恢复。** 将任务移出单个 API 进程，持久化执行进度，补齐重启、重复提交和保存失败测试。 | 生成耗时且可能产生模型费用。先确保中断后能从已保存的步骤继续，同一任务只生成一个版本，再增加并发。 |
| **P2** | **先隔离用户，再开放协作和发布。** 增加项目归属、访问权限、调用配额和独立预览域名，再支持分享指定版本和回滚发布。 | 目前共用账号的用户能看到同一批项目。开放给更多人之前，需要明确谁能看、谁能改、谁能发布。 |

## 开发与测试

- 后端是单进程 FastAPI。开发时只对本机开放工作台端口，Vite 代理 `/api`。端口冲突时可在 `.env` 设置 `ATOMS_PORT`。
- 修改前端源码会热更新。修改 Python 代码后运行 `docker compose restart api`。修改 `.env` 后运行 `docker compose up -d --wait web` 使新配置生效。
- 用 `docker compose exec web npm run build` 验证前端构建。前后端测试在[独立测试环境](TOOLS/testing.md)中运行，完整测试会调用真实模型。
- 用 `docker compose down` 停止开发环境。PostgreSQL 数据卷保留项目、会话、对话和源码，删除数据卷会丢失数据。

如果 macOS 上 Colima 正在运行，但 Docker 提示无法连接默认套接字，可在项目根目录用 `colima ssh -- docker compose ps` 检查服务。在虚拟机能访问同一项目目录时，也可给上面的 Compose 命令加上 `colima ssh --` 前缀。

## 当前范围

聊天新建默认使用 React + Vite，也可选择纯静态 HTML，旧项目按已有结构继续。React 项目可使用 `package.json` 中公开的 npm 依赖、JSX/TSX、模块导入和 CSS，在独立容器内用固定 Vite 工具链打包，禁止自定义构建配置和安装脚本。构建并通过浏览器检查后保存源码、依赖锁和预览产物。可以直接输入「用 React 做一个待办清单，用 lucide-react 显示图标，把列表、输入框和样式拆成独立文件」。

- 构建服务通过独立代理从 `registry.npmjs.org` 安装依赖，需要能够访问该站点。支持最多 32 个直接依赖，使用版本号、`^`、`~` 或 `latest`。不支持私有仓库、Git、本地路径和依赖安装脚本。Vite 版本由平台的前端锁文件固定，TSX 只做转译。
- 源码每版最多 32 个文件，共 350 KB，打包后的预览页最多 3 MB。依赖清单不变时复用该版 npm 锁。重开和恢复直接读取保存的预览，不需要重新下载依赖。

静态项目仍以 `index.html` 为入口，用相对路径引用样式和普通脚本，例如 `css/main.css` 和 `js/app.js`。暂不支持多页静态 HTML。

在「代码」里展开文件夹查看源码，在「查看代码差异」里逐个查看新增、修改和删除的文件。可以继续输入「只修改 css/main.css，把背景换成浅灰色」。每个版本保存完整文件快照，原有单文件版本仍可查看和恢复。

模型会收到当前需求和所选版本的源码，可能产生费用，请勿在需求中放入密钥。独立 Chromium 容器检查首页能否加载，通过后才保存版本。浏览器在受限的 iframe 中预览，不加载外部依赖或跨站 API，生成站点的独立后端暂不支持。首页检查无法替代实际功能测试。
