# Atoms Lite 开发约定

项目实现 [Atoms 项目对话](https://help.atoms.dev/zh/articles/12129550-project-chat) 的核心体验。用户可以生成前端网站、继续修改、查看差异、预览和恢复旧版本。需求与验收范围见[产品定义](DOCS/01-product.md)和[功能清单](DOCS/FEATURES.md)。

工作台使用 React + Vite，服务端使用 Python + FastAPI，数据保存在 PostgreSQL。前后端安装依赖、启动服务和运行测试都使用对应的 Docker 容器。界面参考 [Atoms](https://atoms.dev)，以黑白灰为主，图标和小组件使用像素风，动效参考 Apple 的交互节奏。

## Harness 的六个部分

| 入口 | 开发时如何使用 |
| --- | --- |
| [AGENTS.md](AGENTS.md) | 确认工作流程、技术栈和改动边界。 |
| [前端测试](frontend/tests/e2e/)与[后端测试](backend/tests/) | 用用户操作、接口响应和数据库状态验证结果。 |
| [DOCS](DOCS/README.md) | 查阅需求、设计提案、已实现的功能和验收记录。 |
| [TOOLS](TOOLS/) | 运行[回归测试](TOOLS/testing.md)、[浏览器检查](TOOLS/checker.mjs)和[源码打包](TOOLS/package-source.py)。 |
| [PROMPTS](PROMPTS/) | 按[发布与回滚流程](PROMPTS/deploy-to-production.md)检查交付物。 |
| [MEMORY](MEMORY/decisions.md) | 查阅工程取舍，记录可复用的决策及验证依据。 |

## 从需求到验收

1. 先读相关 DOCS，把需求拆成可观察的行为，列出实现任务和失败场景。初期提案描述设计目标，现状以代码、测试和[验收记录](DOCS/10-delivery.md)为准。
2. 选取或补充能复现问题的测试，再修改实现。涉及生成流程时，分开检查草稿、当前版本和历史版本。
3. 在[独立测试栈](TOOLS/testing.md)跑对应的反馈测试。记录命令、结果和跳过项。真实生成会消耗模型额度。
4. 测试后把有复用价值的决策写入 MEMORY。交付时核对源码包、README 链接和公开分支，排除凭证、私有需求和未脱敏的录屏。

例如，修改版本恢复时，先看 [R01–R02](DOCS/09-test-cases.md)，再对照 [restore 和 finish](backend/main.py) 与[恢复测试](backend/tests/test_recovery.py)。从 V2 恢复到 V1 后继续修改，应创建以 V1 为父版本的 V3，原 V2 仍可查看。
