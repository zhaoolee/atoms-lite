# Atoms Lite

用自然语言生成前端网站，在同一个工作台里修改、预览、查看差异和恢复版本。

[在线体验](https://atoms-lite.v2fy.com/) · [三分钟上手](GUIDE.md) · [开发约定](AGENTS.md) · [设计文档](DOCS/README.md) · [工程决策](MEMORY/decisions.md) · [验收记录](DOCS/10-delivery.md)

**从一次版本恢复读懂项目**　假设 V2 改坏了页面，用户恢复 V1 后继续修改，怎样保留 V2，同时让 V3 基于 V1？可以从[操作用例](frontend/tests/e2e/blog.spec.mjs)追到 [FastAPI 的 restore 和 finish](backend/main.py)，再看 [PostgreSQL 的父版本约束](backend/schema.sql)和[过期草稿回归测试](backend/tests/test_recovery.py)。

![](./README.assets/6cce8a9763feb3e64e1d236654ca19f9c25b8396c66fe7ce6babfe5765f94a17.png)

![](./README.assets/a2d638d3d82b5c1fddef997c696433daadd17bb676db4bc63952030cabb6a9f6.gif)


## 延展或衍生能力其一: 构建流程画中画显示

![](./README.assets/e6cd9136d9bb22e2bcfeb1f7c1db912cd2c6dfafd28af8f5817f1c9164cbe11d.gif)

画中画将状态绘制成无声视频，小窗显示当前项目、构建阶段、文件和耗时。模型生成期间，还能看到已输出的字符数和距上次更新的时间。

## 延展或衍生能力其二: 用你喜欢的Agent工具(亲爱的PI)，控制Atoms Lite创建应用

![](./README.assets/784307e46932b42a512b84763dbc262105d5bcf95071b7aeac7819eb17113399.gif)

1. 登录[工作台](https://atoms-lite.v2fy.com/)，点击首页右上角的「安装 Skill」，选择 Codex、Claude Code 或 Pi。复制安装命令，或把 [ZIP](https://atoms-lite.v2fy.com/api/skills/atoms-lite.zip) 解压到弹窗中标注的目录。脚本只需要 Python 3.9+ 标准库。
2. 点击「生成令牌」，再点连接命令右侧的复制按钮。粘贴到 Bash 或 Zsh 运行，即可设置 `ATOMS_LITE_URL` 和 `ATOMS_LITE_TOKEN`，然后从同一终端启动客户端。完整命令包含令牌，可能留在终端历史中。若想避免这一点，先勾选「在终端单独输入令牌」再复制命令，运行后按提示粘贴令牌。远程站点使用 HTTPS。
3. 让智能体「使用 Atoms Lite 创建一个有加一和重置按钮的计数器，完成后给我项目链接」。打开返回的工作台链接即可查看和操作项目。

[Skill 的六项命令](backend/skills/atoms-lite/SKILL.md)支持列出项目、创建、修改、查询状态、导出和恢复。令牌能访问当前账号的全部项目。生成会消耗模型额度。请勿将令牌发到对话中，或写入项目文件。可以在签发令牌的浏览器会话中撤销它，重新签发、退出或会话到期也会使旧令牌失效。

## 用好产品产生好产品：Atoms轻量开源版，用英雄查英雄，用好汉查好汉


在浏览器中描述想做的产品，预览结果，产生新的产品。（目前只支持web网页生成）

- [打开工作台](https://atoms-lite.v2fy.com/)
- [下载 Skill](https://atoms-lite.v2fy.com/api/skills/atoms-lite.zip)
- [三分钟体验与关键取舍](GUIDE.md)
- [界面预览](#界面预览)
- [本地运行](#本地运行)
- [技术栈](#技术栈)
- [项目目录](#项目目录)
- [运行测试](TOOLS/testing.md)

[实现思路与关键取舍](#实现思路与关键取舍) · [当前完成程度](#当前完成程度) · [后续扩展与优先级](#后续扩展与优先级)

在工作台选择「只读提问」可以问当前代码，不产生文件改动。构建或首屏检查失败时，可以查看差异、修复或放弃草稿。成功版本可从预览工具栏或版本历史下载 ZIP，包含源码和可直接打开的离线预览。



## 界面预览

### 登录页（日间）

![白天的像素山景与登录表单](DOCS/screenshots/login.png)

### 登录页互动

![输入用户名时月亮光晕增强，输入密码时小屋亮灯](DOCS/screenshots/login-interaction.png)

### 项目入口

![在首页新建项目或从侧栏打开最近的项目](DOCS/screenshots/projects.png)

### 安装 Agent Skill


![](./README.assets/6efb6928d3afa30796a58505c11a7a5dddfa555150d5228fc4b5fa7bd9dd48fc.png)

### 构建画中画

![切换到其他标签页后，画中画显示正在编写的文件和字符数](DOCS/screenshots/build-pip.png)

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

[AGENTS.md](AGENTS.md) 串起需求、开发和验收流程。[功能清单](DOCS/FEATURES.md) 标注交付范围，[发布流程](PROMPTS/deploy-to-production.md) 说明如何验证和回滚。使用 `python3 TOOLS/package-source.py` 生成可复核的源码包 `dist/atoms-lite-source.zip`。

| 路径 | 说明 |
| --- | --- |
| [frontend/src/](frontend/src/) | [main.jsx](frontend/src/main.jsx) 负责登录和项目首页，[Workspace.jsx](frontend/src/Workspace.jsx) 管理对话与预览，[ProjectFiles.jsx](frontend/src/ProjectFiles.jsx) 展示文件树、源码和版本差异。 |
| Skill | [SKILL.md](backend/skills/atoms-lite/SKILL.md) 说明调用方法。[SkillInstall.jsx](frontend/src/SkillInstall.jsx) 提供安装命令、ZIP 下载和令牌管理。 |
| 画中画 | [BuildPip.jsx](frontend/src/BuildPip.jsx) 将项目进度绘制成视频，在工作台顶部手动开关。 |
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

Atoms Lite 是一个用自然语言创建和修改前端网站的工作台。首版聚焦 Atoms 的项目对话体验。**第一次生成之后，用户能否看懂每轮改动、在浏览器里验证结果，并在改坏时找回可用版本？** 这是我决定首版功能范围的主要依据。

工作台按项目组织对话、任务、草稿和版本。一次请求对应一个任务，聊天区显示执行步骤，预览区标明正在展示的版本。只读提问会保留问答记录，不会新增版本。修改产生的文件先存为草稿，通过构建和首页检查后才成为新版本。即使本轮任务失败，用户也能区分上次可用的页面和本次未完成的改动。

**生成进度和可运行的预览分开处理。** 后端优先接收模型的流式输出，工作台定期读取进度。首次生成时，预览区显示正在编写的文件名和最近几行代码。修改已有项目时，工作台缩小进度提示，旧版页面仍可操作。未完成的代码片段只作为文本显示，收到完整响应并校验文件后才写入草稿。

| 设计选择 | 为什么这样做 | 付出的代价 |
| --- | --- | --- |
| **由服务端编排生成流程** | FastAPI 把本轮需求和所选版本或草稿的源码交给模型。模型返回文件变更，服务端负责校验、合并和构建。每一步都能对应到具体文件或执行结果。 | 每轮都要发送现有源码，项目越大，模型输入成本越高。首版限制了文件数量和总体积。 |
| **一个项目同时只执行一个任务** | 服务端按请求标识去重，提交前核对当前版本和草稿，避免两个请求基于同一份旧文件互相覆盖。单个 API 进程调度任务，工作台轮询进度，部署时无需额外的队列服务。 | 同一项目内的请求需要依次执行。API 重启会中断正在执行的任务。 |
| **将构建、页面检查与工作台分开** | 独立构建容器通过 npm 代理获取依赖，用固定的 Vite 工具链打包。另一个容器用 Chromium 检查页面，工作台通过受限的 iframe 展示预览。生成代码无需取得平台的数据库或模型凭证。 | 每次构建和检查都需要时间。依赖自定义安装脚本、构建插件或外部服务的网站受到限制。 |
| **用 PostgreSQL 保存完整版本** | 服务端在同一事务里保存源码快照、父版本关系并更新当前版本。React 项目还保存依赖锁和构建产物。恢复时只需切换当前版本，旧历史仍可查看和下载。 | 相邻版本会重复保存未改动的文件，版本越多，数据库占用越大。 |

## 当前完成程度

**Atoms Lite 已支持单账号下从创建项目、连续修改到导出源码的完整流程。** 可以通过 Docker Compose 在本地运行。多人共用一个账号时会看到同一批项目，也能删除彼此的项目。

| 模块 | 已经做了什么 | 还缺什么 |
| --- | --- | --- |
| 登录与首页 | 支持预设账号登录、保持会话和退出。登录页可切换日夜场景，输入时日月光晕和小屋灯光会变化。首页按本地时间问候，显示当前模型、技术栈选项和账号设置。 | 没有开放注册、独立用户空间和项目成员权限。模型连接仍需在服务端配置。 |
| 项目管理 | 支持新建、重命名、重开和删除。最近项目列表显示模型生成的图标、版本和更新日期。桌面端可收起侧栏，手机端可打开抽屉切换项目。 | 生成期间不能删除项目。没有回收站，确认删除会永久移除对话、草稿和所有历史版本。 |
| 对话与任务 | 支持连续修改、只读提问和停止任务。生成时显示当前步骤与耗时。模型支持流式输出时，还能看到接收进度和正在编写的文件。 | 非流式响应需等模型返回完整内容。API 重启后，可继续修改已保存的草稿，未完成的任务无法自动续跑。 |
| 外部智能体 | 可从客户端调用工作台创建和修改同一项目。 | 令牌与浏览器登录会话绑定，暂不支持按项目授权。 |
| 构建画中画 | 在工作台手动开关。关闭小窗不停止任务。 | 浏览器需支持视频画中画，原工作台标签页需保持打开。 |
| 生成与预览 | 支持 React + Vite 和静态 HTML。修改过程中仍能操作上一版页面。Chromium 自动检查首页内容和脚本错误，用户可切换桌面与窄屏预览。 | 首屏检查无法判断生成结果是否满足全部需求。平台还不能为每个项目自动重放用户操作。 |
| 代码与修复 | 提供只读文件树、源码和逐文件差异。构建或检查失败后，可带着错误反馈修复草稿，也可放弃改动。 | 没有在线代码编辑器、交互终端或点选页面元素进行编辑的功能。 |
| 版本与交付 | 支持查看历史、恢复旧版、从旧版继续生成，以及下载包含源码和离线预览的 ZIP。 | 工作台可以部署上线，生成的网站仍需自行部署。平台尚未为这些网站提供一键发布、独立后端或托管数据库。 |

**验证记录（2026-12-16）**　独立 Docker 环境通过前端生产构建、26 项无需模型的 Python 测试和 28 项浏览器及接口测试。另一次模拟慢速输出的任务耗时 126.4 秒，通过预览检查并保存了版本。画中画测试覆盖手动开关、浏览器关闭小窗、后台视频更新和关闭后继续构建。正式站另行验证了 Skill 的项目创建、修改、导出和版本恢复。复测步骤见[测试说明](TOOLS/testing.md)。

测试覆盖[登录场景](frontend/tests/e2e/login-scene.spec.mjs)、[项目侧栏与删除](frontend/tests/e2e/sidebar.spec.mjs)、[项目图标](backend/tests/test_project_icons.py)、[流式响应与中断](backend/tests/test_streaming.py)、[生成进度](frontend/tests/e2e/preview-progress.spec.mjs)、[生成与重开](frontend/tests/e2e/counter.spec.mjs)、[版本恢复](frontend/tests/e2e/blog.spec.mjs)和[草稿修复](backend/tests/test_recovery.py)。断线重连、数据库写入失败、跨项目隔离和任务结束后的资源回收仍需补齐回归验证。

## 后续扩展与优先级

如果继续投入时间，我会先降低用户丢失工作成果的风险，再提高每轮修改的成功率，最后扩大工作台的使用范围。

### P0 · 让生成任务经得起中断

首版最明显的单点故障是任务跟着 API 进程一起退出。我会把执行工作移到独立进程，用 PostgreSQL 记录任务领取状态和已完成的步骤。已有草稿的任务从构建或检查继续，模型调用结果不明时由用户决定是否重试，避免重复计费。

验收时分别在模型请求、构建和版本保存阶段重启服务，核对同一请求最多生成一个版本、旧版仍能打开、已写入的草稿可以找回。同时补测任务停止后的临时文件清理和跨项目访问隔离。

### P1 · 提高连续修改的成功率

现在每轮都发送完整源码，检查又只覆盖首页。随着项目变大，输入成本上升，局部修改也更容易影响其他功能。我会先用现有端到端用例记录生成耗时、模型用量和首次通过率，再根据文件引用关系选择上下文，让用户把关键操作保存为可重放的验收步骤。修复后自动复测原操作，并在工作台列出失败步骤和对应的文件差异。

### P2 · 从个人工作台扩展到团队交付

等任务恢复和修改质量稳定后，我会先给项目增加所有者、成员权限和模型用量配额，再用独立域名提供预览链接，最后支持发布指定版本和回滚。当前账号下的项目彼此可见，开放分享前必须先明确谁能读取源码、消耗模型额度和发布网站。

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

根目录 Compose 用于本地开发。部署示例见[生产配置模板](TOOLS/deploy/)和[发布流程](PROMPTS/deploy-to-production.md)。详见[功能进度](DOCS/FEATURES.md)和[文档导航](DOCS/README.md)。
