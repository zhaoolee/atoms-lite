# Atoms 帮助中心中文导读

整理于 2026-12-15，依据 [中文帮助中心](https://help.atoms.dev/zh) 的 12 个栏目。下文先用一个项目串起功能，再按使用顺序列出 103 篇文章的要点和原文。Academy 部分按中文站目录收录，英文课名已译为中文。模型、额度、权限与产品界面会调整，使用时以对应文章和账户实际显示为准。

## 用一个预约网站读懂 Atoms

Atoms 把需求讨论、智能体执行、运行结果、代码和版本放在同一个项目里。用户决定目标和验收标准，智能体负责规划与实现。判断一轮工作是否完成，可以沿着 **请求 → 执行记录 → 版本 → 实际操作结果** 检查。网站还要再看一次正式网址。

以一家理发店为例，最小的可用成果是顾客能选服务、提交预约，店主能查到记录。下面是根据多篇指南整理的示例。

| 阶段 | 给团队的指令或操作 | 怎样判断完成 |
| --- | --- | --- |
| 确定范围 | 在 Plan 里明确服务、时段和必填项，先排除在线付款 | 能说清由谁操作、提交后去哪看、哪些情况算失败 |
| 做第一版 | 切到 Build，提供真实服务名、价格与参考图 | 在 Preview 中从首页一路走到预约确认，手机上也能完成 |
| 接入数据 | 要求保存预约，并限制后台访问 | 用测试数据提交后刷新，店主能查到记录，普通访客看不到其他人信息 |
| 局部修改 | 选中手机端预约按钮，只调位置，保留表单逻辑 | 对照新版本和代码差异，再走一遍预约流程 |
| 发布和维护 | 核对生产配置后发布，后续改动用 Update 上线 | 用退出登录的窗口打开正式地址，确认版本、访问权限和提交结果 |

**第一条请求可以这样写**

> 为附近居民做一个手机优先的理发店预约网站。首页展示服务、价格和营业时间。访客选服务和可用时段，填写姓名与联系方式后提交。预约成功要显示确认信息，时段冲突要提示重新选择。只有店主能看预约列表。第一版不收款。请先列出需要我决定的问题，再给出实现计划和验收步骤。

**第二轮只描述差异**

> 手机端的“预约”按钮滚动后就看不到了。请把它固定在底部，别遮住最后一个输入框。保留桌面布局和现有提交逻辑。完成后检查窄屏下填写、提交和错误提示是否正常。

## 六个最容易混淆的地方

| 需要判断的事 | 操作区别 |
| --- | --- |
| 谁来做，何时开始做 | Engineer 由 Alex 处理，Team 可由 Mike 分派或用 @ 指定专家。Plan 先澄清和审阅，Build 直接开始实现。Power 和模型选择决定使用哪种模型配置。 |
| 追加需求，还是打断当前方向 | 独立的下一项需求可以排队，执行前可编辑、删除、调序。当前方向已偏离时可 Stop，已完成的部分会保留，补充约束后再提交。关闭浏览器时云端任务可能仍在运行。 |
| 找到以前说的话，还是恢复成果 | Messages 定位用户请求。Versions 查看构建结果。消息上的还原回到该次改动前，Restore 把当前项目切回选定版本，Remix 另建项目。涉及数据库时单独核对同步选项和外部连接。 |
| 谁能打开什么 | 工作区邀请管理成员关系，Share 分享项目，Publish 给访客提供可运行的网站。预览里的新修改要经 Update 才能到达线上。 |
| 哪些数据会被改动 | 聊天附件提供上下文，Code 管理项目源码，App Storage 保存应用文件，Database 保存业务记录。导出代码后还要另行核对数据、密钥与外部服务。 |
| 哪笔费用用在哪里 | 项目聊天用积分，应用运行使用 Cloud & AI 余额。应用顾客通过 Stripe 付款，Google Ads 广告费用归相应广告账户。排查费用时要先找对账户和用量记录。 |

## 分栏阅读指南

每行对应一篇文章，点击篇名可查看官方步骤。先读入门和构建即可完成一次基础迭代，其他栏目可按项目需要查阅。

### 1. 入门指南 · 从想法到首版（7 篇）

先定输出类型，再决定由谁做、是否先规划。

| 官方文章 | 核心要点 |
| --- | --- |
| [欢迎使用 Atoms](https://help.atoms.dev/zh/articles/12129543-welcome-to-atoms) | 从想要交付的成果开始，先拿到可以审阅的初版，再用实际反馈推进下一轮。 |
| [创建账号](https://help.atoms.dev/zh/articles/12129544-create-an-account) | 可通过 Google、Apple 或邮箱进入，按提示完成验证后确认当前工作区。 |
| [快速入门](https://help.atoms.dev/zh/articles/12129545-quick-start) | 首次操作依次完成描述、看初版、局部修改、预览测试、发布和线上复查。 |
| [仪表板概览](https://help.atoms.dev/zh/articles/12129546-dashboard-overview) | 在 Home 发起项目，从项目列表继续旧工作，切换工作区时核对所属项目和发布状态。 |
| [输出类型](https://help.atoms.dev/zh/articles/12129547-output-types) | 网站、浏览器应用、移动应用、视频和文件有不同的交付方式。开始前先确定最终要给用户一个网址、应用还是文件。 |
| [与智能体协作](https://help.atoms.dev/zh/articles/12129548-working-with-agents) | 单项工程工作交给 Alex。多阶段任务让 Mike 协调，或用 @ 指定专家。遇到提问或待批准计划时先作决定。 |
| [Atoms 中的 Power 模式与模型可用性](https://help.atoms.dev/zh/articles/12129549-choose-an-llm) | Light、Fast、Balance、Intelligence 的开放范围取决于套餐。发起大任务前核对可用模型和积分提示。 |

### 2. 构建 · 在项目里把需求变为可验证的版本（21 篇）

聊天、预览与代码呈现同一轮工作的不同侧面。需要保存数据或调用服务时，再看云端相关条目。

#### 对话、设计与历史

| 官方文章 | 核心要点 |
| --- | --- |
| [项目聊天](https://help.atoms.dev/zh/articles/12129550-project-chat) | 团队模式下，Mike 将需求写为简报并交给专家。展开活动卡检查读写文件、执行命令和验证步骤，从版本卡查看交付结果。 |
| [提示词指南](https://help.atoms.dev/zh/articles/12129551-prompting-guide) | 写明目标用户、关键路径、真实内容、视觉偏好和不可改动的部分。一次修改一个模块，附上能判断对错的标准。 |
| [输入聊天](https://help.atoms.dev/zh/articles/12129552-input-chat) | 输入框可用文字、语音、附件和主题。用 # 引用文件，团队模式用 @ 指定人选，更多菜单提供连接器、研究和多模型比较等入口。 |
| [可视化编辑与预览](https://help.atoms.dev/zh/articles/12129553-design-and-preview) | 在预览里点选元素，结合属性控件和文字描述修改。可固定最多五份草稿，按槽位顺序一次提交。 |
| [预览](https://help.atoms.dev/zh/articles/12129554-app-viewer) | 在桌面和移动尺寸实际点击、输入和跳转。出现异常时先确认加载状态，再查运行错误。 |
| [概览](https://help.atoms.dev/zh/articles/12129555-overview) | 符合条件的项目所有者可在桌面端查看线上版本、域名、营销配置、生产资源和推广素材。 |
| [消息时间线](https://help.atoms.dev/zh/articles/12129556-message-timeline) | 在 Messages 中搜索自己发过的请求，跳回原对话查看当时的上下文。 |
| [项目历史记录](https://help.atoms.dev/zh/articles/12129557-project-history) | 先预览目标版本再恢复。运行中的任务等情况会限制 Restore，若出现数据库同步选项应独立确认。 |

#### 应用后端与运行费用

| 官方文章 | 核心要点 |
| --- | --- |
| [在你的应用中使用 AI](https://help.atoms.dev/zh/articles/12129566-use-ai-in-your-app) | 从云端模型库选择应用要调用的 AI，描述输入与结果，在预览中测试，再查看真实用量。 |
| [Atoms 云](https://help.atoms.dev/zh/articles/12129561-atoms-cloud) | 需要数据、登录或存储时可接入托管后端。支持的项目可自动或手动连接，同一项目不能同时连接 Supabase。 |
| [数据库](https://help.atoms.dev/zh/articles/12129562-database) | 先选对环境和数据表，再筛选、增删或编辑记录。可检查表结构、导入或导出 CSV，受保护表另有权限限制。 |
| [身份验证](https://help.atoms.dev/zh/articles/12129563-authentication) | 让智能体配置登录、受保护的页面及操作，分别测试登录前后行为，在 Users 中核查应用用户。 |
| [密钥和机密信息](https://help.atoms.dev/zh/articles/12129564-keys-and-secrets) | 在 Keys 分别配置测试和生产凭证。聊天只引用密钥名称，私密值留在服务端。 |
| [App 存储](https://help.atoms.dev/zh/articles/12129565-app-storage) | 按访问需求划分公开或私有存储桶，管理应用运行所需的媒体、文档和用户上传文件。 |
| [AI 和云钱包](https://help.atoms.dev/zh/articles/12129567-ai-and-cloud-wallet) | 从 Cloud & AI 查看运行余额和消耗来源，按需一次性充值或设置自动充值，余额不足时先查受影响服务。 |
| [电子邮件](https://help.atoms.dev/zh/articles/12129618-emails) | 验证发送域名，配置发件人及事务邮件模板，用测试邮件和投递日志检查实际送达情况。 |
| [任务](https://help.atoms.dev/zh/articles/12129619-jobs) | 在聊天里说明要定时完成的工作与执行时间，在 Jobs 中查看启停状态、运行记录和失败原因。 |
| [在 Atoms 中设置和测试支付](https://help.atoms.dev/zh/articles/12129654-set-up-and-test-payments-in-atoms) | 先在预览中测试结账、订单与订阅数据，正式收款前再连接并验证 Stripe 账户，核对上线设置。 |

#### 文件与空间

| 官方文章 | 核心要点 |
| --- | --- |
| [文件和媒体](https://help.atoms.dev/zh/articles/12129558-files-and-media) | 把文件、文件夹或图片作为请求上下文，说明要用到哪部分内容。之后可查找、预览和下载生成物。 |
| [代码和文件](https://help.atoms.dev/zh/articles/12129559-code-and-files) | 用文件树定位源码，查看差异或把代码加入聊天。手动编辑同一文件前等智能体结束，按权限下载文件或项目。 |
| [管理磁盘空间](https://help.atoms.dev/zh/articles/12129560-manage-disk-space) | 从 Disk Space 查找大项目，区分总配额与单次上传限制，清理前确认保留内容并检查清理后的用量。 |

### 3. 协作 · 分享、克隆与成员权限（4 篇）

决定让对方查看项目、拿走副本，还是进入同一工作区协作。

| 官方文章 | 核心要点 |
| --- | --- |
| [分享项目](https://help.atoms.dev/zh/articles/12129574-share-a-project) | 所有者在 Share 控制公开范围和 Discover 展示。发送链接前先检查敏感内容，再以访客身份验证权限。 |
| [克隆项目](https://help.atoms.dev/zh/articles/12129575-remix-a-project) | 从共享项目、当前状态或历史版本创建副本。代码分别演进，修改业务数据前先查副本连接的实际数据库。 |
| [访问和权限](https://help.atoms.dev/zh/articles/12129576-access-and-permissions) | 无法操作时依次检查登录身份、所在工作区、邀请状态及角色。项目链接、成员身份和正式站点提供不同权限。 |
| [团队工作区](https://help.atoms.dev/zh/articles/12129353-team-workspace) | 工作区角色和单个项目角色可不同，邀请前先决定需要查看还是编辑，成员权限与账单权限分别核对。 |

### 4. 部署并发布 · 把测试通过的版本交给访客（3 篇）

发布前检查关键路径和生产资源，发布后检查实际网址。

| 官方文章 | 核心要点 |
| --- | --- |
| [发布你的项目](https://help.atoms.dev/zh/articles/12129577-publish-your-project) | 首次发布生成托管网址，后续修改通过 Update 推送。发布后在新窗口验证，停止对外提供时使用取消发布。 |
| [域名](https://help.atoms.dev/zh/articles/12129578-domains) | 首次上线后可按条件添加自有域名。区分根域名和 www，按界面配置 DNS，最终验证准确地址和 HTTPS。 |
| [域名和 SSL 故障排查](https://help.atoms.dev/zh/articles/12129579-domain-and-ssl-troubleshooting) | 域名异常先检查权威 DNS 和目标主机名，再排查冲突记录、代理、重定向或证书状态，避免同时改动无关记录。 |

### 5. 连接器 · 把项目接到外部系统（7 篇）

另见栏目入口 [连接并管理集成](https://help.atoms.dev/zh/articles/12129568-integrations)。有的授权供智能体在构建时使用，有的直接支持线上应用。授权前先确认账户、资源和允许执行的操作。

| 官方文章 | 核心要点 |
| --- | --- |
| [连接并使用集成](https://help.atoms.dev/zh/articles/15112407-connect-and-use-integrations) | 让智能体在获准范围内查询资料或更新记录。说明目标资源和允许的动作，先用小范围任务验证授权。 |
| [连接 GitHub](https://help.atoms.dev/zh/articles/12129569-connect-github) | 工作区所有者授权后，可在个人账户新建私有仓库并推送或拉取代码。该连接器不支持直接绑定已有仓库或组织仓库。 |
| [连接 Supabase](https://help.atoms.dev/zh/articles/12129570-connect-supabase) | 选择正确的组织和项目，将数据库、认证、存储或后端函数交给 Supabase，再测试写入和读取。 |
| [连接 GA4](https://help.atoms.dev/zh/articles/12129571-connect-ga4) | 将线上网址与正确的 GA4 媒体资源对应，完成跟踪代码更新并发布，用真实访问检查事件。 |
| [连接 Google Search Console](https://help.atoms.dev/zh/articles/12129572-connect-google-search-console) | 为自定义域名选择或创建匹配的站点资源并验证所有权，随后在 Marketing 检查搜索表现和索引。 |
| [连接 Google Ads](https://help.atoms.dev/zh/articles/12129573-connect-google-ads) | 授权 Google 身份后还要选准具体广告客户账户，特别是一个管理员管理多个账户时。 |
| [连接和管理 Stripe 账户](https://help.atoms.dev/zh/articles/12129616-connect-stripe) | 在工作区管理 Stripe 验证状态和关联项目。断开账户前先确认哪些应用依赖它收款。 |

### 6. 增长与优化 · 区分流量、自然搜索和付费获客（3 篇）

GA4 看访客来到网站后做了什么，Search Console 看网站如何出现在搜索中，Google Ads 管理付费投放。

| 官方文章 | 核心要点 |
| --- | --- |
| [分析概览](https://help.atoms.dev/zh/articles/12129580-analytics-overview) | Analytics 展示已发布站点的 GA4 数据。空报表先核对资源、跟踪代码、线上版本和数据是否已传入。 |
| [SEO 智能体](https://help.atoms.dev/zh/articles/12129581-seo-agent) | Sarah 先提页面计划，用户批准后撰写，Alex 接手集成。预览并发布后，可用 Search Console 观察表现。 |
| [广告智能体](https://help.atoms.dev/zh/articles/12129582-ads-agent) | Adrian 准备搜索词和广告方案，工作区所有者核对成本并批准后创建暂停的广告系列。启动投放另行决定。 |

### 7. 设置与安全 · 分清个人、工作区和项目（4 篇）

找不到设置项时，先看正在修改哪一层，以及当前账号在这一层的权限。

| 官方文章 | 核心要点 |
| --- | --- |
| [账户设置](https://help.atoms.dev/zh/articles/12129583-account-settings) | 在账户资料中改语言、头像和用户名，在偏好设置中决定默认行为。团队成员和连接器另在工作区管理。 |
| [工作区设置](https://help.atoms.dev/zh/articles/12129584-workspace-settings) | 先选对工作区再改名称、成员或连接器。订阅、云端用量和磁盘空间在账户相关页面查看。 |
| [项目设置](https://help.atoms.dev/zh/articles/12129585-project-settings) | 从项目菜单查看详情、重命名、调整已发布地址、克隆或下线。取消发布和删除项目的影响不同。 |
| [账户安全](https://help.atoms.dev/zh/articles/12129586-account-security) | 保护登录方式与关联邮箱，怀疑异常访问时按指南处理账户及连接服务，并通过支持渠道跟进。 |

### 8. 套餐与账单 · 追踪用量、订阅与联盟收入（10 篇）

前六篇处理使用 Atoms 的花费，后四篇解释推广 Atoms 的联盟规则。应用向顾客收款请看构建栏的支付测试和连接器栏的 Stripe。

#### 使用 Atoms 的费用

| 官方文章 | 核心要点 |
| --- | --- |
| [套餐与积分](https://help.atoms.dev/zh/articles/12129587-plans-and-credits) | 比较免费、Basic、Pro、Max 的积分、存储和协作额度。新旧套餐有差异，购买前核对账户中的周期与续订条件。 |
| [积分与用量](https://help.atoms.dev/zh/articles/12129588-credits-and-usage) | 按来源区分每日、套餐和奖励积分，查看刷新、到期与结转规则。缩小单次任务范围有助于控制消耗。 |
| [积分补偿](https://help.atoms.dev/zh/articles/12129589-credit-compensation) | 已确认的平台或计费异常可申请复核。结果未达预期不保证返还积分，订阅退款另走付款流程。 |
| [管理订阅](https://help.atoms.dev/zh/articles/12129590-manage-subscription) | 升降级、变更计费周期和取消续订前，核对生效时间、下次扣款日和权益变化。 |
| [付款、发票和退款](https://help.atoms.dev/zh/articles/12129591-payments-invoices-and-refunds) | 在账单中管理支付方式、查询交易和下载发票，按退款条件准备付款信息和问题证据。 |
| [付款后积分未到账](https://help.atoms.dev/zh/articles/12129592-missing-credits-after-payment) | 先核对账户、工作区、交易状态和对应余额。付款成功仍未入账时，提供脱敏的交易信息。 |

#### 联盟计划

| 官方文章 | 核心要点 |
| --- | --- |
| [联盟计划参与指南](https://help.atoms.dev/zh/articles/12129609-affiliate-participation-guide) | 通过专属链接推荐用户，核对注册、付费和奖励资格，区分推荐者佣金与用户奖励。 |
| [联盟计划服务条款](https://help.atoms.dev/zh/articles/12129610-affiliate-terms-of-service) | 规定联盟参与资格、推广义务、违规处理、费用结算和税务责任。 |
| [联盟计划营销政策](https://help.atoms.dev/zh/articles/12129611-affiliate-marketing-policies) | 说明可用渠道、归因窗口及效果跟踪，特别禁止把联盟链接用于付费广告。 |
| [付款与提现](https://help.atoms.dev/zh/articles/12129612-payouts-withdrawals) | 介绍通过 Wise 按月结算联盟佣金的方式，提醒参与者核对收款邮箱与结算信息。 |

### 9. 获取帮助 · 把问题交给合适的渠道（4 篇）

描述故障时保留时间、版本、预期与实际结果，移除密码、令牌和客户数据。

| 官方文章 | 核心要点 |
| --- | --- |
| [社区与支持](https://help.atoms.dev/zh/articles/12129593-community-support) | 按问题类型选择查文档、问 Assistant、请教社区或联系支持，涉及私人账户信息时使用私密渠道。 |
| [获取支持](https://help.atoms.dev/zh/articles/12129594-get-support) | 账户、账单或平台故障可通过可用的客服、邮件或对话反馈入口提交，写明受影响范围和已尝试的步骤。 |
| [报告问题](https://help.atoms.dev/zh/articles/12129595-report-an-issue) | 展开报告看首个错误，只发起一次 Resolve 并等待结果。失败时附 Chat Link、复现步骤、时间和脱敏截图。 |
| [社区渠道](https://help.atoms.dev/zh/articles/12129596-community-channels) | Discord 和 Reddit 适合同其他用户交流，X 和 LinkedIn 可跟踪产品与公司动态。 |

### 10. 指南与参考资料 · 排障、概念、研究和政策（9 篇）

技术问题优先查可复现的错误。涉及商用、隐私和账户责任时，请阅读适用的完整条款。

| 官方文章 | 核心要点 |
| --- | --- |
| [构建与预览故障排查](https://help.atoms.dev/zh/articles/12129598-build-and-preview-troubleshooting) | 构建失败先看终端，运行时异常查 Console。空白或旧页面还要排除加载、缓存、版本和部署状态问题。 |
| [集成故障排查](https://help.atoms.dev/zh/articles/12129599-integration-troubleshooting) | 按连接状态、授权账户、资源选择、读写权限和服务可用性逐项定位，连接成功后仍需验证具体操作。 |
| [文件类型和限制](https://help.atoms.dev/zh/articles/12129597-file-types-and-limits) | 聊天附件、设计图片、品牌素材与头像各有限制。上传成功后还需确认能否预览、解析和使用。 |
| [关键术语与词汇表](https://help.atoms.dev/zh/articles/12129604-key-terms-glossary) | 可按主题查询智能体、模型、开发、网页结构和增长术语。 |
| [学术资料](https://help.atoms.dev/zh/articles/12129617-academic-resources) | 汇集多智能体协作、推理、上下文、提示优化和界面测试等研究，适合追溯技术背景。 |
| [隐私政策](https://help.atoms.dev/zh/articles/12129605-privacy-policy) | 说明个人信息的收集来源、用途、披露与保护方式，提供了解用户数据权利的入口。 |
| [服务条款](https://help.atoms.dev/zh/articles/12129606-terms-of-service) | 规定账户使用、内容与服务限制、第三方依赖及付费服务的责任边界。 |
| [商业使用与许可](https://help.atoms.dev/zh/articles/12129607-commercial-use-licensing) | 商用前检查适用法规、所用素材的版权与许可，以及最终使用方式。 |
| [Atoms Discord 机器人隐私政策](https://help.atoms.dev/zh/articles/12129608-atoms-discord-bot-privacy-policy) | 单独说明 Discord 机器人处理的标识符、用途、保留期限及退出与删除请求。 |

### 11. 更新日志 · 核对功能变化（1 篇）

日志跨多个版本，历史条目用于解释变化，具体操作以当前专题指南为准。

| 官方文章 | 核心要点 |
| --- | --- |
| [更新日志](https://help.atoms.dev/zh/articles/12129614-changelog) | 按日期追踪新增模型、编辑器差异对比、发布流程、项目搜索、长任务和积分明细等变化。遇到教程与界面不一致时可查此页。 |

### 12. Atoms Academy · 按成果练习（30 篇）

前九课熟悉工作方式，其余课程分别完成网站、视频、浏览器游戏和演示文稿。

#### 基础操作与工作模式

| 官方文章 | 核心要点 |
| --- | --- |
| [从首页开始](https://help.atoms.dev/zh/articles/12129620-explore-the-homepage) | 从桌面首页找到新项目输入框，加入任务说明和参考文件，再辨认其他创作入口。 |
| [使用侧边栏](https://help.atoms.dev/zh/articles/12129621-use-the-sidebar) | 找回旧项目，按文件夹整理，区分项目入口和学习资源。 |
| [熟悉项目界面](https://help.atoms.dev/zh/articles/12129622-explore-the-project-interface) | 在 Chat 发一条容易辨认的修改，在 Preview 对照结果，再从工具栏切换到小屏检查。 |
| [选择工程师或团队](https://help.atoms.dev/zh/articles/12129623-understand-engineer-and-team-modes) | 用单项开发与跨角色需求做对比，观察由谁接收任务，何时发生交接。 |
| [挑选模型](https://help.atoms.dev/zh/articles/12129624-choose-a-model-for-your-task) | 用同一个小任务比较输出质量，再设置默认模型。找不到选项时核对账户可用范围。 |
| [认识并指定智能体](https://help.atoms.dev/zh/articles/12129642-meet-and-use-agents) | Mike 协调，Emma 梳理需求，Bob 设计架构，Alex 实现，David 分析数据，Iris 研究，Sarah 做 SEO，Adrian 做广告。 |
| [选择直接构建或先规划](https://help.atoms.dev/zh/articles/12129627-choose-build-or-plan-mode) | 需求明确就用 Build。仍有关键决定时用 Plan，让团队先提出问题，再审阅方案。 |
| [使用深度研究](https://help.atoms.dev/zh/articles/12129628-research-with-deep-research) | 给 Iris 一个可比较、有证据可查的问题，打开原始来源，复核至少一条关键建议。 |
| [使用赛马模式](https://help.atoms.dev/zh/articles/12129629-compare-approaches-with-race-mode) | 用同一份要求生成多个候选，先定两三条评价标准，逐个执行相同操作再选方向。 |

#### 网站制作与运营

| 官方文章 | 核心要点 |
| --- | --- |
| [动笔前做计划](https://help.atoms.dev/zh/articles/12129630-plan-before-you-prompt) | 把想法缩成首版能跑通的一条访客路径，明确从哪里开始、做什么、怎样算完成。 |
| [描述想要的网站](https://help.atoms.dev/zh/articles/12129631-describe-the-website-you-want-to-create) | 给出真实文案、布局风格和最重要的访客行动，便于判断首版是否切题。 |
| [检查第一版](https://help.atoms.dev/zh/articles/12129632-explore-the-first-version) | 按访客视角完成主要操作，记录一个最影响使用的问题并描述预期变化。 |
| [修改内容和设计](https://help.atoms.dev/zh/articles/12129633-edit-page-content-and-design) | 在页面上点选具体元素，提交一次可看出差异的修改，等处理完再复查。 |
| [查看和恢复旧版本](https://help.atoms.dev/zh/articles/12129634-view-and-restore-previous-versions) | 找到目标版本、比较差异，辨认预览和恢复按钮，恢复后重新测试。 |
| [设置网站名称、描述和图标](https://help.atoms.dev/zh/articles/12129635-edit-the-website-name-description-and-favicon) | 在应用信息中设置对外名称、简短描述和小尺寸可辨认的图标，保存后验证展示。 |
| [认识云服务](https://help.atoms.dev/zh/articles/12129636-meet-atoms-cloud) | 区分只展示营业时间的静态页面和需要保存预约的动态功能，据此决定要接哪些服务。 |
| [测试网站](https://help.atoms.dev/zh/articles/12129637-check-that-your-website-works) | 在桌面和手机尺寸各走一次完整路径，记录第一个失败步骤和触发条件。 |
| [发布网站](https://help.atoms.dev/zh/articles/12129638-publish-your-website) | 确认正式地址，发布后在访客环境打开，确认不依赖编辑器会话。 |
| [连接域名](https://help.atoms.dev/zh/articles/12129639-connect-a-domain) | 选定实际访问的主机名，完成域名配置后用 HTTPS 打开核对。 |
| [优化搜索内容](https://help.atoms.dev/zh/articles/12129640-optimize-content-for-seo) | 围绕用户会搜索的问题规划页面，先审稿和上线，再单独查看搜索报告。 |
| [准备搜索广告](https://help.atoms.dev/zh/articles/12129641-google-search-ads) | 把搜索意图、广告承诺、落地页和目标动作对应起来，再确认广告账户连接状态。 |

#### 视频

| 官方文章 | 核心要点 |
| --- | --- |
| [准备视频参考和描述](https://help.atoms.dev/zh/articles/12129643-prepare-a-reference-and-describe-your-video) | 选用参考图或纯文字，写清主体、动作、镜头移动与结束画面。 |
| [生成第一段视频](https://help.atoms.dev/zh/articles/12129644-choose-settings-and-generate-a-first-video) | 选择可用模型和画幅，完整播放首版，检查主体从首帧到尾帧是否一致。 |
| [修改、裁剪和下载视频](https://help.atoms.dev/zh/articles/12129645-refine-trim-and-download-your-video) | 节奏问题优先裁剪，画面方向错误时调整描述重新生成。保存后播放下载文件确认。 |

#### 浏览器游戏

| 官方文章 | 核心要点 |
| --- | --- |
| [构建第一款浏览器游戏](https://help.atoms.dev/zh/articles/12129646-describe-and-build-your-first-browser-game) | 先定义一局的控制、目标、计分和结束规则，验证玩家能完成一局。 |
| [修改并测试完整对局](https://help.atoms.dev/zh/articles/12129647-change-your-game-and-test-a-complete-round) | 一次只调整一条规则或一个场景，分别测试胜利、失败和重新开始时的状态。 |
| [发布并验证玩家链接](https://help.atoms.dev/zh/articles/12129648-publish-your-game-and-test-the-player-link) | 使用正式玩家网址测试加载和操控。若仍是旧规则，核对是否已更新线上版本。 |

#### 演示文稿

| 官方文章 | 核心要点 |
| --- | --- |
| [选择幻灯片模板和资料](https://help.atoms.dev/zh/articles/12129649-choose-a-slide-template-and-prepare-your-notes) | 根据受众选内置或自有模板，准备准确事实、分工与最终行动要求。 |
| [生成首版演示文稿](https://help.atoms.dev/zh/articles/12129650-set-up-and-generate-your-first-slide-deck) | 指定页面尺寸、篇幅和完整简报，确认收到的是可逐页查看的成稿。 |
| [修订并导出演示文稿](https://help.atoms.dev/zh/articles/12129651-revise-and-export-your-slide-deck) | 对照资料核查数字和事实，局部修改后也检查未改页。按可用选项导出 PPTX 或 PDF，重新打开复核。 |

## 出现问题时，先找哪一步出了错

1. **没有按预期执行**。先看当前任务、排队消息和是否有待回答的问题。若正在重复错误操作，停止一次并等待状态稳定。
2. **智能体说已完成，但看不出变化**。检查版本卡和代码差异，再打开对应页面。预览正确而线上未变时，先查 Update 和部署状态，再排查缓存。
3. **页面报错或空白**。先保留第一个错误，区分终端里的构建错误和浏览器里的运行错误。有问题报告时只触发一次 Resolve，完成后复测原来的操作。
4. **需要换方向或恢复**。可从已验证版本克隆，带上简短交接说明，包括现状、已完成功能、不可改动项、相关文件与下一项验收标准。操作数据前检查连接环境。
5. **还无法恢复**。通过项目消息的反馈入口或支持渠道提供 Chat Link、版本、复现步骤、时间与时区、预期和实际结果、脱敏截图。详见 [报告问题](https://help.atoms.dev/zh/articles/12129595-report-an-issue)。
