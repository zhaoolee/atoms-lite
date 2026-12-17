# 06 · PostgreSQL 数据模型

[文档目录](README.md) · [任务状态与事件](05-agent.md) · [测试与验收](07-testing.md)

2026-12-15 · 初期设计提案。下文保留早期外部快照存储方案。当前实现用 PostgreSQL 保存源码快照、构建结果及锁文件，详见[数据库结构](../backend/schema.sql)。

## 1. 先看一次恢复

| 操作 | 当前指针 | 下个可分配编号 | 本次新增持久记录 |
| --- | --- | --- | --- |
| 创建项目 A | 空 | 1 | 项目、首条请求、任务 T1 |
| T1 生成白底博客 | V1 | 2 | 快照 S1、版本 V1，来源为空 |
| T2 把首页改绿，构建失败 | V1 | 2 | 草稿指向 SD、T2 的失败原因和问题记录 |
| T3 继续 SD，修复后通过 | V2 | 3 | 输入 SD、输出 S2、版本 V2，来源 V1，清空当前草稿 |
| T4 恢复 V1 | V1 | 3 | 恢复记录 V2 → V1，V2 与 S2 均保留 |
| T5 修改标题 | V3 | 4 | 版本 V3，来源 V1，首页仍为白底 |

T3 的任务差异比较 SD 和 S2，版本差异比较 S1 和 S2。历史中最大编号和当前采用的版本分别查询。恢复只更新指针和恢复记录，不回退编号计数器。

## 2. 表与关联

实体标识建议用 `uuid`，时间使用 `timestamptz`，项目内递增序号使用 `bigint`。下表列出主要字段，省略常规创建和更新时间。除全局请求去重外，项目内关联都要验证所属项目。

| 表 | 主要字段 | 用途与约束 |
| --- | --- | --- |
| `projects` | `id, name, current_version_id, draft_snapshot_id, next_version_no, last_event_seq, last_message_seq, last_activity_at` | 新项目两个指针为空，版本计数从 1 开始，两种序号从 0 递增。 |
| `requests` | `request_id, operation, input_digest, project_id, task_id, result_ref` | 首版本地单用户以请求标识全局去重。摘要包含操作、目标和规范化参数，结果引用供重放。 |
| `tasks` | `id, project_id, kind, state, outcome, base_version_id, input_snapshot_id, output_snapshot_id, target_version_id, source_issue_id, parent_task_id, run_token, heartbeat_at, failure_stage, started_at, finished_at` | 一次执行一行。保留起点、输出、恢复目标和修复来源。执行令牌只在后端校验。 |
| `messages` | `id, project_id, task_id, seq, role, body, status` | 用户输入和最终回复按项目排序。中断时标明未完成，防止把部分回复当成最终结果。 |
| `task_events` | `project_id, seq, task_id, kind, payload, occurred_at` | 项目事件流。主键为项目和序号。可空任务标识允许任务外的预览故障，载荷使用受限的 JSONB。 |
| `snapshots` | `id, project_id, storage_key, digest, byte_size, state, created_by_task_id` | 已封存的文件清单及内容定位。状态区分准备中、可用、损坏。草稿指向独立快照。 |
| `versions` | `id, project_id, version_no, source_task_id, parent_version_id, snapshot_id, summary` | 项目内编号唯一，来源任务只能交付一次。版本只引用可用快照，内容不可覆盖。 |
| `restores` | `id, project_id, task_id, from_version_id, to_version_id, discarded_snapshot_id, restored_at` | 每次成功恢复一行，任务唯一。失败记录留在任务和事件中。 |
| `issues` | `id, project_id, task_id, version_id, snapshot_id, stage, summary, reproduction, occurred_at` | 关联原任务或出错版本，必要时标记失败草稿。只保存脱敏和限长后的描述。 |

```mermaid
erDiagram
    projects ||--o{ tasks : owns
    projects ||--o{ snapshots : stores
    projects ||--o{ versions : retains
    projects ||--o{ task_events : orders
    tasks ||--o{ messages : groups
    tasks ||--o| versions : delivers
    tasks ||--o| restores : records
    snapshots ||--o{ versions : supplies
    versions o|--o{ versions : precedes
    projects ||--o{ issues : tracks
    projects ||--o{ requests : deduplicates
```

### 避免跨项目引用

对需要被引用的子表建立 `UNIQUE (project_id, id)`。版本的父版本、任务输入快照、恢复目标及错误来源等使用复合外键。例如 `versions(project_id, snapshot_id)` 引用 `snapshots(project_id, id)`。项目的当前版本用 `projects(id, current_version_id)` 引用 `versions(project_id, id)`。草稿指针同理。循环引用先创建基础表，再补可空外键。

读请求同样按项目限定。数据库约束只处理引用一致性，文件访问和授权由服务端单独校验。

## 3. 写入约束与索引

| 约束或查询 | 建议做法 |
| --- | --- |
| 同一项目最多一个活动任务 | 对 `tasks(project_id)` 建立部分唯一索引，条件为状态属于 `accepted, running, checking, stopping`。 |
| 任务终态 | 终态必须有结束时间。成功时必须有合法结果类型，恢复任务必须指定目标版本。状态推进使用预期状态和执行令牌做条件更新。 |
| 版本唯一 | `UNIQUE (project_id, version_no)` 和 `UNIQUE (project_id, source_task_id)`。禁止从单纯的当前版本号推算下一编号。 |
| 消息顺序和事件回放 | 消息唯一键与事件主键均为 `(project_id, seq)`，各自匹配项目计数器。任务详情按 `(project_id, task_id, seq)` 访问。 |
| 历史记录与项目列表 | 按项目与版本编号倒序读取历史。列表以 `last_activity_at, id` 稳定排序，避免流式文本每次到达都重排项目。 |
| 修复与错误来源 | 问题至少关联任务或版本。修复任务必须关联同项目的问题，并验证该问题仍适用于所选工作起点。 |

并发控制依据 PostgreSQL 的[行锁](https://www.postgresql.org/docs/current/explicit-locking.html#LOCKING-ROWS)和[部分唯一索引](https://www.postgresql.org/docs/current/indexes-partial.html)。同一操作按项目、任务的顺序加锁。模型调用、文件复制和预览检查全部放在短事务之外。

## 4. 五个关键事务

### A. 接收请求

在一次事务中占用唯一请求标识，首次创建可先保留请求行并在提交前补齐项目引用。重复请求等待原事务结束，参数相同则返回原结果，参数不一致报告冲突。对已有项目锁定项目行，核对预期版本、草稿与活动任务。写入任务、必要消息及首个事件。冲突时整笔回滚。

### B. 领取、停止与失败

领取操作将待执行状态改为运行中，设置本轮执行令牌。心跳仅用于判断是否需要检查执行环境。停止时先将任务转入停止中并拒绝后续写入，再回收执行进程。确认写入结束后，若有可用改动，记录输出快照并更新草稿指针，写终态和事件。若快照不可读，保留原有可用指针并记录未保存风险。旧执行者的迟到结果不得改变终态。

### C. 提交新版本

1. 在事务外封存候选内容，核对摘要并完成运行检查。只有可回读快照可进入提交阶段。
2. 锁住项目和任务，核对执行令牌、验证中状态、起始版本和预期草稿。重复回调命中已提交结果时直接返回已有版本。
3. 取项目的下个编号，插入版本及父版本关系。更新当前指针、清空已采用的草稿、递增编号。
4. 同一事务写入任务输出、最终消息、版本事件和成功终态。提交后才允许前端看到成功事件。

若客户端在提交后断线，按任务和请求标识查询既有结果。若事务回滚，当前指针和编号不变。已写出的孤立快照进入核对流程。

### D. 恢复或放弃草稿

恢复任务先在隔离环境验证目标。重新锁定项目与任务，核对目标、原版本和用户确认过的草稿。成功时一起写入恢复记录、当前指针、草稿变化和完成事件。单独放弃草稿时核对指定快照且项目空闲，只清空该指针。用户取消不提交请求，失败不丢弃原内容。

### E. 写入事件和重连

递增项目的事件计数并插入对应事件，两步使用同一事务。消息另用独立计数。客户端首次读取项目时在同一数据库快照中取得状态与游标，随后只读更大序号。事件清理后遇到过旧游标，要求重新同步完整状态。

## 5. 存储故障与迁移验证

- **快照的范围**　源码、项目配置、必要静态资源及锁文件。排除凭证、依赖缓存、日志、临时端口和构建进程。内容摘要覆盖路径及文件内容。
- **外部存储故障**　文件和数据库无法由一次普通数据库提交共同保护。先写候选并确认可读，再提交引用。读回失败时明示受影响版本，禁止静默替换。清理前检查版本、任务差异、草稿、恢复记录及运行中引用。
- **迁移演练**　独立 PostgreSQL 库执行空库初始化和已有数据升级，检查约束与索引。使用本文的 V1 → V2 → V1 → V3 样例，重启后逐份读取快照并比对内容。备份恢复演练须包含数据库和快照两部分。
- **待评估**　快照介质、草稿与差异保留期限、事件裁剪窗口、备份工具及迁移框架。没有保留策略前，避免自动清除仍被引用的内容。
