# 基于 Spring Boot + Vue 的美食探店与个性化推荐系统 Spec

*FoodMap 当前实现基线与需求规格；面向课程设计、毕业设计和本地演示维护*

> 文档版本：v1.5
> 当前实现基线：2026-11-11
> 项目代号：FoodMap
> 文档状态：前后端可运行演示版；生产化能力按本文“后续演进”推进
> 文件名保留 `1.2` 以兼容现有 README 和脚本引用，正文版本以本处为准。

---

## 📍 0. 当前实现基线与进度

本文同时承担需求说明、实现边界和验收入口的职责。状态只描述仓库当前代码，不把规划中的技术栈或表结构当成已经交付的功能。

### 0.1 已实现能力

| 能力 | 当前结果 | 主要证据 |
| --- | --- | --- |
| 公开探店目录 | 餐厅、菜品、攻略、公告和搜索可浏览；公告中心与顶部公告入口已挂载 | `PublicController`、`foodmap-web/js/pages.js`、`foodmap-web/js/components.js` |
| 用户体系 | 注册/登录、JWT 持久化会话、单次刷新轮换、当前/全设备退出、改密及禁用撤销、资料部分更新 | `AuthController`、`AuthService`、`JwtFilter`、`AuthLifecycleTest` |
| 用户互动 | 收藏、点赞、打卡、行为上报、点评/攻略发布、推荐反馈 | `UserController`、`DomainService`、`store.js` |
| 推荐与评估 | 在线 UserCF/ItemCF 与画像混合、冷启动、理由及负反馈；同一 Java 引擎的时间切分评估和报告 | `RecommendationService`、`recommendation/CollaborativeEngine`、`evaluation/` |
| 内容治理 | 点评/攻略/餐厅/菜品/商家入驻审核，审计日志；公告独立由管理员管理 | `AdminController`、`DomainService.audit` |
| 商家工作台 | 餐厅和菜品维护、点评回复 | `MerchantController`、`admin.js` |
| 管理工作台 | 数据看板、公告、审核、用户状态、标签管理 | `AdminController`、`admin.js` |
| 权限与可见性 | 游客、用户、商家、管理员；角色快照隔离、统一公开状态过滤、资源归属校验和写入字段白名单 | `VisibilityService`、`SecurityConfig`、`DomainService` |
| 持久化 | `TransactionTemplate` 同事务提交业务 JSON、凭据与会话，提交成功后发布内存；异常及提交失败回滚，读取返回副本 | `StateStore`、`StateStoreReliabilityTest`、`AuthLifecycleTest` |
| 图片与素材 | JPEG/PNG 真实上传、解码重编码、私有/公开读取、存储配额与未绑定图片回收；catalog 保留上传图片和业务编辑 | `MediaService`、`MediaController`、`assets/food/catalog.json` |
| 工程验收 | 锁定前端测试依赖、三组 smoke、后端集成测试、一键校验与 GitHub Actions；JAR 仅收录运行资源 | `package-lock.json`、`scripts/verify.ps1`、`.github/workflows/verify.yml` |

### 0.2 部分实现能力

| 能力 | 已实现边界 | 尚未覆盖 |
| --- | --- | --- |
| 餐厅筛选 | 关键词、菜系、商圈、人均价格上下限；返回 `items/total` | 后端分页、评分/营业状态/排序参数、地图模式 |
| 图片部署 | 本地目录存储、真实图片校验、内容引用权限、5 MiB/1600 万像素限制与每用户配额 | 对象存储、缩略图、病毒扫描和独立媒体备份调度 |
| 推荐验证 | 在线/评估共用 CF 引擎、按快照失效的单模型缓存、合成数据时间切分与 JSON/CSV/Markdown 指标报告 | 真实用户数据验证、线上 A/B、独立指标看板与分布式缓存 |
| 前端运行 | HTTP 同源仅使用真实 API；12 秒超时、加载错误重试、失败保留表单；`file://` 显示离线演示横条 | 没有 Vite/TypeScript 构建链和独立生产部署流水线 |
| 安全 | JWT 持久化会话撤销、当前状态/角色检查、BCrypt、字段白名单、资源归属及真实上传校验 | 登录/行为限流、生产 CORS/TLS、富文本 XSS 专项防护和安全监控 |

### 0.3 尚未实现、仅作为后续目标

- 本地演示已有内置坐标与 Haversine 距离排序；地图模式、后端距离查询和持久化位置能力仍未实现
- 关注用户与内容流
- 真实用户推荐 A/B 实验与独立运营指标看板；离线评估报告已实现，方法见第 7 节
- MySQL/Redis/对象存储、Docker Compose、Nginx/TLS 等生产基础设施
- OpenAPI/Swagger 文档、压测、监控告警和正式备份恢复演练
- 在线支付、外卖履约、商家结算、实时聊天和大规模深度学习推荐

### 0.4 数据与账号基线

干净数据源的 `seed.json` 基线为 106 个账号、4 个商家主体、50 家餐厅、201 道菜品、332 条点评、18 篇攻略、2387 条行为、1 条商家入驻申请和 5 条公告。账号由 100 名分属 4 个口味簇的普通用户、1 个零行为冷启动演示号、4 个商家和 1 名管理员组成。餐厅含停业样本 `r13` 和待审核样本 `r14`，初始公开餐厅列表返回 48 家；点评含 6 条待审核和 3 条已驳回样本。

公告含 4 条已发布和 1 条草稿；种子使用固定发布时间和有效期，已发布数量不等于当前有效数量，日期推进后公开公告列表可能为空。演示时由管理员发布当前有效公告。后端启动读取 `catalog.json` 同步素材映射并补充缺失的餐厅/菜品，不覆盖已有名称、归属、价格或上下架状态，也不刷新已有公告的有效期。

演示账号密码均为 `123456`：

| 角色 | 账号 |
| --- | --- |
| 用户 | `user1`、`user2`、`user3`、`user4` |
| 生成用户 | `food1`～`food96` |
| 冷启动演示号 | `newfood` |
| 商家 | `merchant1`、`merchant2`、`merchant3`、`merchant4` |
| 管理员 | `admin` |

---

## 🎯 1. 项目概述

### 1.1 项目背景

用户在选择餐厅和菜品时，通常面临信息分散、点评质量参差和选择成本高等问题。本系统以“发现附近值得吃的餐厅和菜品”为核心，整合餐厅/菜品展示、用户点评、探店攻略、平台公告和个性化推荐，为用户提供从发现、决策到分享的一站式体验。

### 1.2 项目目标

- 提供餐厅、菜品、点评、攻略和公告的统一浏览与检索能力
- 根据注册偏好和历史行为生成可解释的餐厅/菜品推荐
- 支持用户发布内容、互动和到店打卡，形成可演示的内容闭环
- 提供商家维护、商家入驻和平台审核能力
- 保留推荐算法的可验证实现，区分离线 Mock 算法与在线演示策略

### 1.3 非目标

当前版本不包含在线支付、外卖配送、完整订单履约、复杂商家结算、实时聊天、直播、多城市连锁总部管理和大规模深度学习模型。

---

## 👥 2. 用户角色

| 角色 | 核心权限 |
| --- | --- |
| 游客 | 浏览公开目录、搜索、查看推荐和公告；不能写入用户状态 |
| 注册用户 | 游客权限；资料/偏好、收藏、点赞、打卡、点评、攻略和推荐反馈 |
| 商家用户 | 维护自己名下餐厅/菜品，回复自己餐厅的点评 |
| 平台管理员 | 审核内容和入驻申请，管理用户状态、标签、公告，查看审计信息 |

> **角色边界：** 游客是未登录访问者，不是独立注册账号。前端路由守卫只改善体验，最终权限以后端 Spring Security 为准。

---

## 📋 3. 产品范围与优先级

### 3.1 MVP 交付范围

| 交付项 | 状态 | 说明 |
| --- | --- | --- |
| 账号、资料和兴趣偏好 | 已完成 | 注册原子提交、持久化会话与撤销、偏好画像、基本资料部分合并和个人中心 |
| 餐厅/菜品浏览与搜索 | 已完成 | 公开目录、详情、关键词搜索和基础筛选 |
| 点评、攻略和互动 | 已完成 | 发布、审核、修改/删除点评、点赞、收藏、回复 |
| 公告中心与公告管理 | 已完成 | 顶部铃铛、公告列表/详情/分类、站内跳转，以及管理员草稿、发布、下架和归档 |
| 个性化推荐及离线评估 | 已完成（合成数据验证） | 在线 UserCF/ItemCF/画像混合与共享引擎评估；离线 Mock 仅用于文件预览 |
| 商家和管理员后台 | 已完成（部分页面） | 商家餐厅/菜品/点评页面，管理员审核/公告/用户/标签页面 |
| 真实图片上传 | 已完成 | 头像、点评、攻略、餐厅和菜品图片，配额、引用权限和未绑定回收 |
| 生产部署 | 未完成 | 生产数据库、对象存储、TLS、限流、监控与恢复演练见第 16、17 节 |

### 3.2 增强功能

地图模式、后端距离查询、关注流、线上推荐实验、全文搜索、生产数据库/分布式缓存和可观测性均保留为后续迭代。本地餐厅页已有基于内置坐标的距离排序；推荐离线评估已有可复现脚本和结果。

---

## 🔄 4. 核心业务流程

### 4.1 用户发现与决策

1. 用户打开首页；HTTP 环境请求按身份过滤的 `/api/public/bootstrap`，失败时显示加载错误和重试入口；仅 `file://` 使用内置 Mock 并显示离线演示横条
2. 推荐服务按游客热门、冷启动或个性化策略返回餐厅和菜品
3. 用户按关键词、菜系、商圈和价格筛选，进入详情查看菜品、点评和攻略；前端还可按评分和内置坐标距离排序
4. 用户可通过顶部铃铛查看最新公告，或进入 `/announcements` 按类型浏览公告和站内跳转
5. 登录用户可收藏、点赞、打卡、发布内容或提交推荐反馈
6. 在线关键操作等待服务器确认后刷新当前身份快照；失败保留表单或原状态并显示错误。下一次推荐请求读取最新已提交快照

### 4.2 内容发布与审核

1. 登录用户在 `/publish` 选择点评或攻略
2. 用户可选择 JPEG/PNG 图片；前端通过认证上传取得站内 URL，再提交最多 9 张的 `imageUrls`。后端验证长度、评分、图片归属和关联对象，派生 `images` 并写入 `pending`；失败保留表单
3. 管理员在 `/admin/audits` 展开完整正文和图片，审核通过或拒绝并写入 `AUDIT_LOGS`
4. 公开列表只展示审核通过的攻略；公开点评同时要求审核通过和所属餐厅营业，聚合评分只计入审核通过的点评
5. 商家只能回复自己餐厅已审核通过的点评；用户可以在本人快照中查看自己的待审或驳回投稿

### 4.3 公告发布与展示

1. 管理员在 `/admin/announcements` 新建公告，可保存草稿或立即发布
2. 公告包含类型、标题、摘要、正文、站内链接、置顶标记和可选到期时间
3. 公开接口只返回已发布、已到发布时间且未过期的公告，并按置顶和发布时间排序
4. 前端顶部铃铛展示最新 3 条公告，公告中心支持分类、详情弹窗和站内跳转
5. 管理员可编辑、发布、下架或归档公告；商家和普通用户不能调用管理接口

### 4.4 推荐生成

1. 收集偏好画像、收藏、打卡、评分、浏览和不感兴趣等信号
2. 在线 `CollaborativeEngine` 构建真实 UserCF/ItemCF 信号，结合画像、热门、距离和新鲜度排序；文件预览使用独立前端 Mock 引擎
3. 候选集过滤停业餐厅、下架菜品、收藏/打卡对象、负反馈和忌口命中项
4. 在线模型缓存按快照摘要变化或 60 秒 TTL 重建，候选过滤后生成不暴露其他用户身份的推荐理由；评估 CLI 复用同一 Java 引擎
5. 在线推荐请求失败时，首页明确提示推荐暂不可用，并使用已加载的真实公开目录计算热门榜（`fallback`）；HTTP 连接失败不会启用 Mock。后端没有 Redis 缓存降级层

---

## 🧩 5. 功能需求与实现状态

状态含义：**已实现**表示当前代码和测试可验证；**部分实现**表示演示链路存在但有明确边界；**规划**表示尚未进入当前交付。

### 5.1 账号与用户画像

| 编号 | 当前规则与验收条件 | 状态 |
| --- | --- | --- |
| FR-U01 | 用户名 3～80 个字符、密码至少 6 个字符且最多 72 字节；用户名不区分大小写唯一，注册用户/凭据/首会话同事务提交 | 已实现；并发重复注册只允许一项成功 |
| FR-U02 | 可修改昵称、头像、`gender` 和 `profile`（菜系、口味、价格、商圈、忌口等）；后端按白名单部分合并，未传字段保留，显式空数组清空对应偏好 | 已实现；非法类型或预算范围返回 400 且不改变状态 |
| FR-U03 | 注册或个人中心可选择菜系、口味、预算、商圈和忌口；可为空并进入冷启动 | 已实现 |
| FR-U04 | 个人中心展示收藏、打卡、点评和攻略；`USER_STATE` 保留浏览历史结构 | 部分实现：历史页未渲染；在线浏览只追加 `BEHAVIORS`，不会同步 `USER_STATE.history` |
| FR-U05 | 支持当前会话退出、全设备退出、修改密码及禁用撤销；改密/禁用撤销全部会话，重新启用或重启不恢复旧令牌 | 已实现；刷新令牌一次轮换，同令牌并发刷新仅一次成功 |

### 5.2 餐厅与菜品

| 编号 | 当前规则与验收条件 | 状态 |
| --- | --- | --- |
| FR-R01 | 公开列表、详情与搜索统一只返回 `open` 餐厅；停业/待审详情返回 404 | 已实现 |
| FR-R02 | API 支持 `keyword/category/district/minPrice/maxPrice`；前端另有本地筛选 | 部分实现：无后端分页、评分排序和地图距离参数 |
| FR-R03 | 详情页组合展示地址、营业时间、电话、标签、菜品、点评和攻略 | 已实现 |
| FR-R04 | 菜品公开查询要求自身为 `on` 且所属餐厅为 `open`；详情展示图片、价格、标签和推荐度 | 已实现 |
| FR-R05 | 登录用户可收藏/取消收藏餐厅或菜品、记录一次餐厅打卡；操作幂等 | 已实现 |
| FR-R06 | `/api/search?q=` 模糊匹配餐厅、菜品和攻略的名称/描述/标签 | 已实现 |

### 5.3 点评与攻略

| 编号 | 当前规则与验收条件 | 状态 |
| --- | --- | --- |
| FR-C01 | 点评整数评分 1～5、正文 10～1000 字；验证公开餐厅、可选菜品归属和消费信息；最多 9 张真实图片通过 `imageUrls` 绑定，`images` 由服务端派生 | 已实现；文件格式、体积、像素、归属和配额见 §10.6 |
| FR-C02 | 作者可修改/删除自己的点评；修改后回到 `pending` | 已实现 |
| FR-C03 | 点评/攻略点赞与取消点赞幂等；商家只能回复所属餐厅点评 | 已实现 |
| FR-C04 | 攻略支持 4～200 字标题、30～20000 字正文、标签、公开关联餐厅和最多 9 张图片；第一张作为封面，无图片时支持 Emoji 封面 | 已实现 |
| FR-C05 | 攻略支持收藏和点赞；离线详情会在内存中增加浏览量 | 部分实现：在线仅上报浏览行为，不持久化 `viewCount`；无关注流 |
| FR-C06 | 新点评/攻略默认待审核；管理员可通过或拒绝并写审计记录 | 已实现 |

### 5.4 公告中心

| 编号 | 当前规则与验收条件 | 状态 |
| --- | --- | --- |
| FR-N01 | 公告包含类型、标题、摘要、正文、可选站内链接、置顶标记、状态、发布时间和可选到期时间 | 已实现 |
| FR-N02 | 类型限定为 `new_store`、`new_product`、`event`、`service`，分别对应新店开张、商品上新、主题活动和服务通知 | 已实现 |
| FR-N03 | 公开查询只返回 `published`、已到发布时间且未过期的公告，并按置顶优先、发布时间倒序排列 | 已实现 |
| FR-N04 | 公告中心支持全部/四类筛选、详情弹窗和 `#/` 站内跳转；`?open={id}` 可直接打开当前有效公告详情 | 已实现 |
| FR-N05 | 顶部铃铛展示排序后的最近 3 条有效公告；圆点只表示当前存在公告，不持久化已读/未读状态 | 已实现 |
| FR-N06 | 管理员可新建、编辑、保存草稿、发布、下架和归档公告；商家和普通用户不能调用管理接口 | 已实现 |

### 5.5 个性化推荐

| 编号 | 当前规则与验收条件 | 状态 |
| --- | --- | --- |
| FR-A01 | 游客返回 `hot`；在线有效行为少于 3 条为 `cold_start`，达到阈值为 `personalized`；画像用于冷启动排序 | 已实现；仅选择画像不会跳过冷启动 |
| FR-A02 | 餐厅/菜品详情可展示 ItemCF 相似结果；数据不足时按同菜系补齐 | 已实现（前端 Mock） |
| FR-A03 | 每条个性化结果携带 `reason.text` 和 `reason.kind` | 已实现 |
| FR-A04 | 注册偏好、预算、商圈和忌口用于冷启动候选过滤/排序 | 已实现 |
| FR-A05 | 推荐排除停业、下架、收藏/打卡和不感兴趣对象，并执行忌口硬过滤 | 已实现 |
| FR-A06 | “不感兴趣”在线提交成功后刷新快照并排除该对象，同时取消该对象的收藏；离线在内存生效 | 已实现 |

### 5.6 商家与后台

| 编号 | 当前规则与验收条件 | 状态 |
| --- | --- | --- |
| FR-B01 | 商家可新增、编辑、停业自己名下餐厅；新增、编辑和申请恢复统一进入 `pending`，管理员通过后为 `open` | 已实现；DELETE 停业，PUT `{}` 申请恢复 |
| FR-B02 | 新增菜品验证目标餐厅归属；编辑使用字段白名单并锁定 ID 和归属，新增/编辑/申请上架为 `pending`，DELETE 下架为 `off` | 已实现；商家不能提交评分或状态绕过审核 |
| FR-B03 | 管理员审核点评、攻略、餐厅、菜品和商家申请 | 已实现 |
| FR-B04 | 管理员可管理用户状态、标签和公告；公告管理执行 ADMIN RBAC，无举报模块 | 部分实现 |
| FR-B05 | 管理首页展示用户/内容/打卡/待审核等派生统计；商家通过 `MERCHANT_STATS.checkinCount` 获得自己餐厅的打卡总数，不获取顾客私有状态 | 部分实现：没有推荐点击率埋点 |
| FR-B06 | 用户提交商家入驻资料；管理员通过后账号升级为商家并生成商家主体 | 已实现 |

---

## 🧭 6. 页面与路由

前端使用 hash 路由，浏览器地址形式为 `#/...`。登录/注册和商家入驻使用全局弹窗，不单独占路由。

| 页面 | 当前路由 | 主要内容 |
| --- | --- | --- |
| 首页 | `/` | Hero、关键词搜索、分类、热门榜、推荐和 3 张攻略卡片；全局顶部提供公告入口 |
| 公告 | `/announcements` | 公告列表和详情弹窗 |
| 餐厅列表 | `/restaurants` | 搜索、菜系/商圈/价格筛选、列表 |
| 餐厅详情 | `/restaurants/:id` | 餐厅信息、菜品、点评和攻略 |
| 菜品详情 | `/dishes/:id` | 菜品信息、点评、相似菜品 |
| 攻略列表/详情 | `/guides`、`/guides/:id` | 攻略浏览、收藏、点赞 |
| 发布中心 | `/publish` | 发布点评或攻略、选择最多 9 张真实图片（需登录） |
| 个人中心 | `/profile` | 资料/头像、偏好、收藏、打卡、点评/攻略、改密与退出所有设备；浏览历史状态暂未渲染 |
| 搜索 | `/search` | 餐厅、菜品、攻略统一结果 |
| 商家后台 | `/merchant`、`/merchant/restaurant`、`/merchant/dishes`、`/merchant/reviews` | 经营总览、餐厅、菜品、点评回复 |
| 管理后台 | `/admin`、`/admin/announcements`、`/admin/audits`、`/admin/users`、`/admin/tags` | 看板、公告、审核、用户、标签 |

公告中心是公开路由；管理页由前端角色守卫和后端 ADMIN RBAC 共同保护。顶部铃铛在全局用户端导航中提供最近公告入口，不单独记录用户已读状态。

首页搜索通过 `URLSearchParams` 编码关键词并进入搜索路由。移动端菜系入口为 5 列 2 行，攻略使用紧凑列表，沿用原有配色与图片素材。页面保留键盘焦点样式、跳转正文入口、弹窗 Esc/焦点约束和减少动效支持。

---

## 🧠 7. 推荐算法设计

### 7.1 推荐对象与共用引擎

在线模型标识为 `hybrid-usercf-itemcf-v2`。`RecommendationService` 负责读取已提交快照、缓存、接口形状与理由；`recommendation/RecommendationData` 负责数据适配；纯 Java `CollaborativeEngine` 同时被在线服务和 `RecommendationEvaluation` CLI 调用。论文评估对应这份服务端实现。`file://` 的 `recommend.js` 保留独立离线演示能力，不将其结果充当在线模型指标。

训练用户仅为 `status=active` 且 `role=user` 的账号；训练候选仅为营业餐厅及其在售菜品。所有训练事件必须有有效时间戳且不晚于显式 `asOf`。菜品继承所属餐厅的菜系、位置与人均预算，合并两者标签。只返回公开候选与汇总评分分量，不输出相似用户ID或他人行为明细。

### 7.2 行为权重与时间衰减

| 行为 | 权重 |
| --- | ---: |
| view | 1 |
| search_click | 1.5 |
| like | 2 |
| favorite | 3 |
| checkin / review | 4 |
| dislike | -4 |
| rating | `(rating - 3) × 2`，合法评分为1～5 |

每条事件乘 `exp(-(asOf - at)/(30天))`，按用户-物品求和并截断到 `[-20,20]`。未来事件、未知物品、停业/下架物品、非普通用户或被禁用用户的事件不进入模型。权重为0的事件不计入有效行为数量。

### 7.3 UserCF 与 ItemCF

两个模型均使用完整稀疏向量余弦（缺失分量为0）和共同非零维数收缩：

```text
cosine(a,b) = dot(a,b) / (||a|| × ||b||)
sim(a,b) = cosine(a,b) × n_common / (n_common + 50)
```

UserCF 在用户向量之间选最多20个正相似邻居，以相似度加权其候选偏好并除以邻居相似度和。ItemCF 转置矩阵，在候选与当前用户历史物品之间选最多20个正相似邻居，累加相似度×用户偏好，再除以历史偏好绝对值和。各模型预测按当前用户正最大值缩放到 `[-1,1]`。同分按ID字典序稳定处理；无相似证据时协同分为0。

### 7.4 在线融合与多样性

有效行为至少3条时使用：

```text
hybrid = 0.25 × UserCF + 0.30 × ItemCF + 0.20 × profile
       + 0.10 × popularity + 0.10 × distance + 0.05 × freshness
```

画像分为菜系匹配0.55、口味匹配比例0.20、餐厅人均落在预算内0.15、商圈匹配0.10。热门分只来自训练事件每个用户-物品正累积值求和后 `log1p`；距离使用 Haversine 公里数 `1/(1+km/5)`；新鲜度为创建后30天指数衰减。评分、推荐率和最终浏览/点赞聚合不进入排序特征。

Hybrid逐项选取时对已选同菜系数量施加每项0.06的分数惩罚，以保持一定类别多样性；这是软惩罚，不承诺固定类别比例。同分仍按物品ID升序。服务端单类型数量限制为0～50。

### 7.5 候选过滤与理由

在线排除停业餐厅、下架菜品、当前收藏、打卡、负反馈和规则匹配到的忌口；打卡/不感兴趣餐厅的菜品一并排除。餐厅/菜品浏览或评分并不自动排除在线候选。取消收藏后不再依据历史favorite事件永久屏蔽物品。

返回保留 `item`、`reason.text`、`reason.kind`，并增加 `score` 和六个汇总 `components`。协同证据存在时可解释为“与你口味相近的用户也喜欢”或“与你互动过的美食有相似偏好人群”；否则使用画像、实时展示评分或预算/距离/热门理由。理由中的展示评分可从当前审核通过点评聚合计算，但不参与训练/排序。忌口匹配是演示文本规则，不能替代餐厅提供的过敏原信息。

### 7.6 冷启动与故障降级

| 场景 | 在线结果 |
| --- | --- |
| 游客或无有效账号 | `hot`，按训练期行为热门返回 |
| 已登录、有效行为少于3条 | `cold_start`，即使已选择画像也保持冷启动 |
| 已登录、有效行为至少3条 | `personalized`，执行共用CF混合引擎 |
| HTTP初始化失败 | 显示连接错误和重试入口，不切换Mock |
| 首页在线推荐请求失败 | 从已加载真实公开目录显示 `fallback` 热门榜并明确提示，不执行离线CF |
| file://演示 | 保留Mock数据与离线引擎，刷新后重置 |

冷启动评分为 `0.65画像 + 0.20热门 + 0.10距离 + 0.05新鲜度`。首页保持 `restaurants/dishes` 与 `forYou/trending` 结构；游客列表为原始条目，登录用户为带理由条目。`meta` 给出模型时间、当前行为数量和冷启动阈值。

### 7.7 更新与缓存

业务变更先经 `StateStore.mutate` 持久化，再替换内存状态。推荐每次读取已提交快照；单份不可变模型缓存按完整快照SHA-256判断失效，任何数据变更下一次请求即重训。即使状态未变，60秒后也重训以推进时间衰减；不存在无限缓存或按用户无限增长的缓存。该策略适合当前百名用户、数百物品演示规模，大规模服务仍需增量计算和更细版本管理。

### 7.8 时间切分评估协议

复现入口：从仓库根目录运行 `powershell -ExecutionPolicy Bypass -File evaluation/run.ps1`。完整方法见 [`evaluation/README.md`](evaluation/README.md)，机器结果见 [`evaluation/reports/metrics.json`](evaluation/reports/metrics.json)，表格见 [`evaluation/reports/RESULTS.md`](evaluation/reports/RESULTS.md)。

固定种子含2387条合成事件，全局时间升序目标80/20切分；边界同时间戳全部进入训练，实际训练1911条、测试476条，截止 `2026-08-08T11:56:34.414Z`。模型接受1859条合法训练事件、排除52条。种子SHA-256为 `56b50c733ef83b7da70a44e2175ae36c9c53f10cd2b26abee47413bdd231fe37`。

评估固定 `asOf=cutoff`，冻结模型，不读取未来 `USER_STATE`、点评聚合、评分或热度字段。账号/画像/公开状态/菜系/位置采用静态元数据假设，缺少历史版本，报告明确这一局限。候选为cutoff时可用完整目录，排除训练已见项、训练负反馈和忌口；测试正例为收藏、打卡、点赞、点评或≥4星评分，按用户-物品去重。四个方法共享候选与真值，不抽样负例，不按测试结果调参数。

### 7.9 实测指标及解释边界

餐厅有41名合法评估用户、63个去重正例，菜品有44名合法评估用户。原始正例、无合法真值用户、已见/不可用/规则排除、重复正例数量均记录于JSON/CSV。Precision分母固定10，Recall分母为用户合法正例数，HitRate为至少一次命中，NDCG用二元相关性；Coverage分母为评估用户合法候选并集；类别多样性为列表内异菜系物品对比例。所有用户指标宏平均。

| 对象 | 方法 | Precision@10 | Recall@10 | HitRate@10 | NDCG@10 | Coverage | 类别多样性 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 餐厅 | Popular | 0.0463 | 0.3171 | 0.4146 | 0.1647 | 0.3333 | 0.9068 |
| 餐厅 | UserCF | 0.1024 | 0.6707 | 0.7805 | 0.4472 | 1.0000 | 0.8623 |
| 餐厅 | ItemCF | 0.0976 | 0.6341 | 0.7561 | 0.3918 | 1.0000 | 0.8504 |
| 餐厅 | Hybrid | 0.1073 | 0.6911 | 0.8049 | 0.4004 | 0.9792 | 0.8954 |
| 菜品 | Popular | 0.0386 | 0.3295 | 0.3864 | 0.1800 | 0.0606 | 0.9455 |
| 菜品 | UserCF | 0.0455 | 0.3750 | 0.4318 | 0.1988 | 0.3081 | 0.7556 |
| 菜品 | ItemCF | 0.0477 | 0.3977 | 0.4545 | 0.1774 | 0.3081 | 0.7591 |
| 菜品 | Hybrid | 0.0568 | 0.4886 | 0.5455 | 0.2375 | 0.3687 | 0.8843 |

Hybrid并非所有指标最优：餐厅NDCG低于UserCF，Coverage也略低。种子按口味簇人工生成，实验仅证明代码可运行、切分可复现及该合成数据上的指标，不能证明真实用户效果或统计显著性。真实部署验证仍需独立采集的授权数据、历史元数据、验证集和预先确定的业务评价方案。

---
## ⚙️ 8. 技术架构

### 8.1 当前技术选型

| 层级 | 当前实现 |
| --- | --- |
| 前端 | Vue 3 全局构建（本地 `vendor/vue.global.prod.js`）、原生 JavaScript、原生 CSS、手写 hash 路由 |
| API 适配 | `foodmap-web/js/api.js`；HTTP 同源请求 `/api`，12 秒超时与显式重试；仅 `file://` 使用 Mock |
| 服务端 | Java 17、Spring Boot 3.3.6、Spring Web、Spring Security、Spring JDBC |
| 认证 | HS256 JWT 携带 `sid/iat/exp`；BCrypt cost 6；访问令牌默认 2 小时，会话绝对 30 天，刷新单次轮换且不延长会话 |
| 持久化 | H2 `MODE=MySQL` 文件数据库；JSON 业务快照、凭据、会话通过 Spring `TransactionTemplate` 原子提交 |
| 素材与上传 | 内置 `assets/food` 图片及 catalog 映射；ImageIO 解码重编码 JPEG/PNG，上传存于可配置本地目录并按引用权限读取 |
| 推荐与评估 | 共用 Java `CollaborativeEngine`，快照摘要/TTL 模型缓存；`evaluation/run.ps1` 输出时间切分报告 |
| 部署 | Maven 只打包 `index.html`、`css/`、`js/`、`vendor/`、`assets/` 运行资源，Spring Boot 在 8080 同源托管；排除测试、依赖和临时文件 |
| 验收 | `jsdom 30.1.3` 固定开发依赖与 npm lockfile；Node 24.15+ 推荐运行测试；根目录 PowerShell 验收脚本与 GitHub Actions |

### 8.2 运行时结构

```mermaid
flowchart TB
    accTitle: FoodMap runtime architecture
    accDescr: The static Vue frontend uses the same-origin API; persisted sessions protect access, state and credentials commit together in H2, authenticated images use local storage, and online recommendations share a CF engine with evaluation.

    browser([👤 用户浏览器]) --> frontend[🌐 Vue 静态前端]
    frontend --> api_gateway[🌐 /api REST 接口]
    api_gateway --> security[🔐 JWT 与 RBAC]
    security --> domain_service[⚙️ 领域与推荐服务]
    domain_service --> state_store[(💾 H2 JSON 状态)]
    security --> sessions[(🔐 凭据与会话)]
    domain_service --> uploads[(🖼️ 上传图片目录)]
    domain_service --> cf_engine[🧠 共享 CF 引擎]
    evaluation[📊 时间切分评估] --> cf_engine
    seed_catalog[🔧 seed 与 catalog 迁移] --> state_store
    frontend -.->|仅 file://| offline_mock[📋 离线 Mock 模式]

    classDef action fill:#dbeafe,stroke:#2563eb,stroke-width:2px,color:#1e3a5f
    classDef secure fill:#ede9fe,stroke:#7c3aed,stroke-width:2px,color:#3b0764
    classDef storage fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#14532d

    class browser,frontend,api_gateway,domain_service,seed_catalog,cf_engine,evaluation action
    class security,offline_mock secure
    class state_store,sessions,uploads storage
```

### 8.3 模块边界

```text
foodmap-web/js/
  ├─ app.js          hash 路由与根组件
  ├─ api.js          在线 API / 离线 Mock 适配
  ├─ store.js        响应式状态与交互动作
  ├─ recommend.js    离线推荐引擎
  ├─ components.js   共享组件与素材绑定
  ├─ pages.js        用户端页面
  └─ admin.js        商家与管理员页面

foodmap-server/src/main/java/com/foodmap/
  ├─ api/            控制器、统一响应、推荐服务
  ├─ security/       JWT、持久化会话、注册事务、Spring Security
  ├─ domain/         可见性、角色快照、互动、发布、审核、商家和媒体
  ├─ recommendation/ 在线与评估共用 CF 引擎、数据适配、评估 CLI
  └─ state/          H2 JSON 状态、种子和素材迁移
```

---

## 💾 9. 数据模型

### 9.1 运行时 JSON 集合

当前实现不把每类业务对象拆成独立关系表，而是将以下集合存入 `app_state.state` JSON：

| 集合 | 主要字段/用途 |
| --- | --- |
| `USERS` | 用户名、昵称、头像、性别、角色、状态、偏好 `profile` |
| `MERCHANTS` | 商家主体与所属用户 |
| `RESTAURANTS` | 菜系、商圈、地址、经纬度、价格、评分、状态、图片 |
| `DISHES` | 所属餐厅、名称、价格、标签、推荐度、状态、图片 |
| `REVIEWS` | 作者、餐厅/菜品、评分、正文、消费信息、`imageUrls`、派生 `images`、审核状态、回复 |
| `GUIDES` | 标题、正文、标签、关联餐厅、`imageUrls/coverImage`、审核状态、浏览/点赞数 |
| `BEHAVIORS` | 用户行为事件、对象类型/ID、动作、评分和时间 |
| `USER_STATE` | 收藏、点赞、不感兴趣、打卡和浏览历史 |
| `MERCHANT_APPS` | 商家入驻申请及审核状态 |
| `AUDIT_LOGS` | 审核目标、管理员、结果、理由和时间 |
| `CATEGORIES/TAGS/DISTRICTS` | 菜系、口味/场景标签和商圈基础数据 |
| `ANNOUNCEMENTS` | 类型、标题、摘要、正文、站内链接、置顶标记、状态、发布时间和过期时间 |
| `MEDIA` | 上传图片 ID、ownerId、文件名、站内 URL、MIME、宽高、大小和创建时间；首次上传创建 |

### 9.2 实际 SQL 表

`foodmap-server/src/main/resources/schema.sql` 幂等创建或升级三张表：

| 表 | 字段 | 用途 |
| --- | --- | --- |
| `app_state` | `id`、`state`、`version`、`updated_at` | 单行业务 JSON 快照和版本号 |
| `user_credentials` | `user_id`、`username_key`、`password_hash`；兼容保留 `refresh_token_hash/refresh_expires_at` | BCrypt 密码与标准化用户名唯一索引；旧刷新列清空并停用 |
| `auth_sessions` | `session_id`、`user_id`、`refresh_token_hash`、`refresh_expires_at`、`created_at`、`rotated_at`、`revoked_at` | 持久化会话、唯一刷新哈希、用户索引；user_id 外键关联凭据 |

写操作统一通过同步的 `StateStore.mutate`：启动 `TransactionTemplate` → 复制已提交状态 → 回调校验/变更并写入同数据源 JDBC 表 → 保存 `app_state` → 提交数据库 → 发布新内存状态。同步锁覆盖提交过程；回调、SQL 或提交异常触发回滚，不发布副本。禁止嵌套 mutate 和外层事务，以免外层晚提交造成内存与数据库不一致；读取与回调结果均不暴露可变的已提交状态。

注册的业务用户、个人状态、BCrypt 凭据和首个会话在同一事务内保存。用户名在锁内检查，`username_key` 以去首尾空格及小写形式建立唯一索引，同名大小写并发只允许一个成功。刷新通过旧 hash 条件更新一次消费；注销、改密、禁用和会话撤销也使用同一事务入口。

首次启动读取 `seed.json`；素材迁移补充缺失实体并同步内置图片字段，保留 `/api/uploads/` 图片、已有业务名称、归属、价格和审核状态。升级保留所有已有密码哈希；仅 ID 与用户名同时匹配 seed 的账号可补默认密码，非种子注册残留不获默认密码。旧刷新令牌清空，无 `sid` 的旧 JWT 需重新登录。模型适合单进程演示，尚无多实例状态并发协调或完整业务关系表。

图片文件在 `foodmap-data/uploads`（可通过 `FOODMAP_UPLOAD_DIRECTORY` 配置），元数据在 JSON `MEDIA`。上传提交失败会清理本次新文件；删除先提交元数据再清理磁盘，使清理失败的文件不能继续通过接口访问。备份需同时包含数据库和图片目录。

### 9.3 状态与约束

- 餐厅状态主要为 `open/closed/pending`，菜品使用 `on/off/pending` 等状态
- 点评和攻略使用 `pending/approved/rejected` 审核状态
- 公告使用 `draft/published/archived` 状态；公开查询还检查 `publishAt/expireAt`
- 收藏、点赞和打卡通过数组判重；新增互动验证目标，点赞状态与计数原子更新，失败不残留半完成状态
- `VisibilityService` 统一公开列表、详情、搜索及 bootstrap 规则；公开菜品要求自身在售且母餐厅营业，公开点评要求通过审核且所属餐厅营业，攻略要求通过审核
- 商家新增、编辑和恢复申请统一送审，ID 与归属不可修改，后台快照只额外包含本人经营数据；管理员可见管理数据

---

## 🌐 10. API 设计

### 10.1 通用约定

当前统一前缀为 `/api`，不是 `/api/v1`。响应结构为：

```json
{
  "code": 0,
  "message": "success",
  "data": {},
  "requestId": "短请求标识"
}
```

HTTP 环境的前端通过同源 `fetch('/api' + path)` 调用接口。公开 GET 和静态资源无需令牌，写操作以及 `/api/merchant/**`、`/api/admin/**` 需要认证和角色。

未登录或访问令牌无效时访问受保护资源返回 `401`；已认证但角色或资源归属不符返回 `403`；字段/参数类型无效返回 `400`；不可公开的详情或不存在的对象返回 `404`。错误响应沿用统一结构，通用 `500` 不向客户端返回内部异常信息。HTTP 模式请求超时为 12 秒；初始化失败显示重试入口，关键写操作成功后刷新当前身份快照，失败保留表单或原状态。

### 10.2 认证接口

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 公开 | 用户名、密码和偏好注册 |
| POST | `/api/auth/login` | 公开 | 返回 `accessToken`、`refreshToken` 和用户 |
| POST | `/api/auth/refresh` | 公开 | 使用有效刷新令牌换取新令牌 |
| POST | `/api/auth/logout` | Bearer 会话 | 撤销当前会话，返回 `true` |
| POST | `/api/auth/logout-all` | Bearer 会话 | 撤销本人全部会话，返回 `true` |

登录、注册和刷新返回 `{accessToken,refreshToken,expiresIn,user}`。访问令牌默认 7200 秒；每次登录创建独立 `sid`，会话从登录开始绝对有效 30 天。刷新令牌只存 SHA-256 哈希，在原会话内原子轮换，不延长会话期限；旧刷新令牌再次使用或同令牌并发竞争失败返回 `401`。刷新不会单独撤销同 sid 的旧访问令牌，但会话撤销会使该 sid 的全部访问令牌立即失效。

JWT 严格验证 HS256/typ、签名、`sub/role/sid/iat/exp`、重复字段及多余 JSON，随后校验当前账号状态、当前角色和持久化会话。修改密码和禁用账号撤销该账号全部会话；重新启用及服务重启不恢复旧令牌。退出当前会话不影响其他登录设备，全设备退出撤销全部。退出请求网络失败时保留身份并提示重试；前端收到认证失效清空令牌和快照，提示重新登录。当前前端没有自动刷新令牌流程。

### 10.3 公开查询与推荐接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/public/bootstrap` | 按当前有效身份返回初始化快照；匿名也可调用，契约见下文 |
| GET | `/api/restaurants?keyword=&category=&district=&minPrice=&maxPrice=` | 营业餐厅列表与 `items/total` |
| GET | `/api/restaurants/{id}` | 营业餐厅对象；停业或待审返回 404 |
| GET | `/api/restaurants/{id}/dishes` | 营业餐厅的在售菜品；餐厅不可公开时返回 404 |
| GET | `/api/dishes/{id}` | 在售且母餐厅营业的菜品；不可公开时返回 404 |
| GET | `/api/guides`、`/api/guides/{id}` | 已审核攻略列表/详情 |
| GET | `/api/announcements` | 已发布、已到发布时间且未过期的公告；置顶优先、发布时间倒序 |
| GET | `/api/search?q=` | 餐厅、菜品、攻略模糊搜索 |
| GET | `/api/recommendations/home?restaurantLimit=6&dishLimit=4` | 首页推荐 |
| GET | `/api/recommendations/restaurants?limit=10` | 餐厅推荐 |
| GET | `/api/recommendations/dishes?limit=10` | 菜品推荐 |

`bootstrap` 的下列业务集合字段始终存在，无权限的数据以空数组或空对象表示；图片内部元数据 `MEDIA` 不向非管理员返回，管理员快照可包含该内部集合。`__CURRENT_USER_ID` 为有效用户 ID 或 `null`；登录、注册、退出和恢复页面会刷新并替换快照，避免保留上一身份数据。

| 字段 | 游客 | 普通用户/商家 | 管理员 |
| --- | --- | --- | --- |
| `USERS` | 仅作者公开字段 `id/nickname/avatar` | 本人完整资料；其他人仅公开字段 | 完整用户管理资料，无密码 |
| `RESTAURANTS/DISHES` | 公开目录 | 公开目录；商家另有自己餐厅/菜品的所有状态 | 全量 |
| `REVIEWS/GUIDES` | 符合公开规则的内容 | 公开内容及本人投稿的所有审核状态；商家另有自己停业餐厅的已通过点评，不含顾客待审稿 | 全量 |
| `USER_STATE/BEHAVIORS/MERCHANT_APPS` | 空 | 仅本人 | 全量 |
| `MERCHANTS` | 空 | 商家仅本人主体；普通用户为空 | 全量 |
| `AUDIT_LOGS` | 空 | 空 | 全量 |
| `ANNOUNCEMENTS` | 当前有效公告 | 当前有效公告 | 包含草稿、过期和归档的全量公告 |
| `MERCHANT_STATS` | 空对象 | 商家返回本人餐厅的 `checkinCount` 聚合；不包含顾客互动明细 | 空对象 |

推荐首页在线响应示例（字段按当前控制器结构；`meta` 是用户过滤后的候选数量，会随收藏、打卡、负反馈和忌口变化）：

```json
{
  "code": 0,
  "message": "success",
  "data": {
    "strategy": "personalized",
    "modelVersion": "hybrid-usercf-itemcf-v2",
    "coldStart": false,
    "restaurants": [
      {
        "item": { "id": "r1", "name": "巷里川味馆", "category": "chuancai" },
        "reason": { "text": "符合你设置的川菜口味偏好", "kind": "r-profile" }
      }
    ],
    "dishes": [],
    "forYou": [
      {
        "item": { "id": "r1", "name": "巷里川味馆", "category": "chuancai" },
        "reason": { "text": "符合你设置的川菜口味偏好", "kind": "r-profile" }
      }
    ],
    "trending": [],
    "meta": { "generatedAt": 1794355200000, "modelAsOf": 1794355200000, "restaurantCount": 40, "dishCount": 160, "behaviorCount": 12, "coldStartThreshold": 3 }
  },
  "requestId": "abc123"
}
```

示例为字段节选，`meta` 数值仅说明类型，不是固定规模或验收断言。游客 `strategy=hot` 时，`restaurants` 和 `dishes` 为原始对象数组；带理由条目还包含 `score` 及 `components{userCf,itemCf,profile,popularity,distance,freshness}`。`forYou/trending` 保留兼容形状，冷启动两者均为带 `item/reason` 的条目。

### 10.4 登录用户接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/users/me` | 当前用户资料 |
| PUT | `/api/users/me/profile` | 部分更新昵称、头像、gender 和 profile，未传字段保留 |
| PUT | `/api/users/me/password` | 修改密码并撤销本人所有访问/刷新会话，成功后需重新登录 |
| POST | `/api/behaviors` | 上报浏览、评分等行为 |
| POST/DELETE | `/api/favorites` | 收藏或取消收藏 `{type,id}` |
| POST/PUT/DELETE | `/api/reviews`、`/api/reviews/{id}` | 发布、修改、删除自己的点评 |
| POST | `/api/guides` | 发布攻略 |
| POST/DELETE | `/api/reviews/{id}/likes`、`/api/guides/{id}/likes` | 点赞/取消点赞 |
| POST | `/api/restaurants/{id}/checkins` | 餐厅打卡（同一用户一次） |
| POST | `/api/recommendations/{type}/{id}/feedback` | 记录不感兴趣 |
| POST | `/api/merchant-applications` | 提交商家入驻申请 |

资料接口只接收 `nickname/avatar/gender/profile`；`profile` 只合并 `cityId/districts/priceMin/priceMax/cuisines/tastes/avoids`。数组字段必须为字符串数组，预算非负且下限不大于上限，`gender` 为 `unknown/male/female/secret`。提交 `{"profile":{"cityId":1}}` 不清空其他偏好，提交 `{"profile":{"cuisines":[]}}` 显式清空菜系。未知身份/权限字段不会写入。

收藏类型限定 `restaurant/dish/guide`，点赞限定 `review/guide`；新增收藏、点赞和打卡要求目标可公开，取消收藏允许清理已经下架的记录。点评与攻略字段由服务端白名单接收，作者、审核状态、计数、ID 和时间由服务端维护。入驻申请要求名称、电话、资质与菜系，并限制同一普通用户同时只有一条待审核申请。

### 10.5 商家与管理员接口

| 角色 | 方法与路径 | 说明 |
| --- | --- | --- |
| 商家 | `POST/PUT/DELETE /api/merchant/restaurants[/{id}]` | 餐厅维护与下架 |
| 商家 | `POST/PUT/DELETE /api/merchant/dishes[/{id}]` | 菜品维护与下架 |
| 商家 | `POST /api/merchant/reviews/{id}/replies` | 回复自己餐厅点评 |
| 管理员 | `GET /api/admin/audits` | 审核队列/快照 |
| 管理员 | `POST /api/admin/audits/{type}/{id}` | 审核点评、攻略、餐厅、菜品和商家申请 |
| 管理员 | `GET /api/admin/merchants`、`POST /api/admin/merchants/{id}/audit` | 查看和审核入驻申请 |
| 管理员 | `PUT /api/admin/users/{id}/status` | 启用/禁用用户 |
| 管理员 | `POST/DELETE /api/admin/tags` | 添加/删除标签 |
| 管理员 | `POST /api/admin/announcements`、`PUT /api/admin/announcements/{id}` | 新建/编辑公告，可保存草稿或直接发布；未传 `status` 时按草稿保存 |
| 商家 | `POST /api/reviews/{id}/replies` | 兼容路径：回复自己餐厅点评 |
| 管理员 | `PUT /api/admin/announcements/{id}/status` | 切换草稿、发布或归档状态 |
| 管理员 | `DELETE /api/admin/announcements/{id}` | 归档公告 |

公告管理请求的类型只接受 `new_store/new_product/event/service`，标题、摘要和正文必填，非空跳转地址必须以 `#/` 开头。`/api/admin/**` 由后端角色校验限制为管理员访问。

商家 POST/PUT 只接受餐厅或菜品的业务字段，不能改写 `id/merchantId/restaurantId` 或受控评分/审核字段；新增菜品必须属于自己的餐厅。新增、编辑以及 PUT `{}` 恢复申请均返回 `pending`，由管理员审核上线。DELETE 餐厅设置 `closed`，DELETE 菜品设置 `off`，下架即时生效。商家不能通过提交 `status=open/on` 绕过审核。

### 10.6 图片上传、读取与删除

| 方法 | 路径 | 请求/返回与权限 |
| --- | --- | --- |
| POST | `/api/uploads` | Bearer 认证的 multipart，字段名 `file`；返回 `{id,url,mimeType,width,height,size}` |
| GET | `/api/uploads/{id}` | 返回 JPEG/PNG 二进制；每次按引用内容和当前身份授权，不可见或不存在均为 404 |
| DELETE | `/api/uploads/{id}` | 上传者或管理员删除未引用图片，成功返回 `true`；仍被引用返回 409 |

仅接受可实际解码的 JPEG/PNG，每张最多 5 MiB 且不超过 1600 万像素，服务端重新编码后保存。每个账号最多 100 张、总大小 100 MiB；超过文件体积返回 `413`，配额冲突返回 `409`，无效格式返回 `400`。超过 24 小时且未被任何内容引用的图片，在上传者下次上传时回收；已经绑定到待审内容的图片继续保留。

点评/攻略使用不超过 9 项且不重复的 `imageUrls`，`images` 由后端派生；攻略第一张作为 `coverImage`。头像使用 `avatar`，餐厅/菜品使用 `image`。字段只接收本人已上传地址或合法内置素材，不能用任意远程 URL；已有合法引用可保留。

有效账号头像或公开内容引用的图片可匿名读取。未绑定和待审核内容图片仅上传者与管理员可读，商家还可读自己餐厅已通过点评的图片；图片不再存在任何公开引用后，匿名权限立即收回。私图由前端带 Bearer 的 fetch 获取并生成临时 ObjectURL，切换会话和组件卸载时释放。响应使用 `no-store` 和 `nosniff`，不通过静态文件目录绕过权限。

---

## 🔐 11. 权限与安全

### 11.1 当前已落地措施

- Spring Security 不创建 HTTP Session；JWT 携带数据库会话 `sid`，验签后检查持久化撤销/到期、当前账号状态与角色
- BCrypt cost 6 保存密码；响应不返回密码字段，重启不覆盖已有密码哈希
- `@PreAuthorize` 保护商家和管理员控制器，领域层校验资源归属、锁定归属和身份字段并使用业务字段白名单
- `VisibilityService` 对公开目录和角色 bootstrap 统一过滤，个人行为、收藏、申请等不向其他普通用户或商家公开
- 统一异常响应和 `requestId`；匿名写入/无效认证返回 401，角色或归属越权返回 403，非法输入返回 400
- 刷新令牌只保存哈希、单次原子轮换，持久化会话绝对 30 天；退出/全设备退出/改密/禁用即时撤销，重新启用不复活
- 注册业务状态、凭据及会话同事务提交，大小写用户名唯一；业务/SQL/提交失败回滚，内存只发布已提交状态
- 图片解码重编码、文件与像素限制、用户配额、归属和引用可见性检查；禁止任意远程图片地址

### 11.2 当前演示边界

> **演示环境边界：** 默认 JWT 密钥来自配置中的演示值，可用 `FOODMAP_JWT_SECRET` 覆盖；演示账号和 H2 控制台仍启用。当前部署定位为本地演示，正式部署前必须配置独立密钥并收紧数据库控制台和账号策略。

当前会话撤销覆盖已签发访问令牌和刷新令牌，并持久化到重启后。登录设备以独立 sid 区分；刷新保持 sid，只轮换刷新令牌。账号安全弹窗提供“退出所有设备”，修改密码及禁用账号同样撤销全部会话。

尚未实现登录/行为限流、通用 JSON 请求体大小专项限制、富文本 XSS 清洗、生产 CORS 白名单、HTTPS/HSTS 和运行数据的定期备份恢复演练。上传已有 multipart 限制和图片校验，但没有病毒扫描服务。已上传代码备份及数据库/图片备份范围见根 README 的“备份与回退”。

---

## ⚡ 12. 非功能需求与现状

| 类别 | 当前基线 | 验证方式/缺口 |
| --- | --- | --- |
| 启动 | JDK 17、Maven 3.9+，后端 8080 同源托管前端 | `mvn spring-boot:run` |
| 持久化 | H2 文件 `../foodmap-data/foodmap.mv.db`；副本写入成功后发布，重启保留已有业务字段 | 内存 H2 验证写入失败、读取隔离、重启和迁移；重置前先停止服务并备份数据目录 |
| 响应 | `{code,message,data,requestId}` | API 集成测试 |
| 前端适配 | 免构建静态页；HTTP 仅真实 API，`file://` 离线 Mock | 三组 smoke 覆盖离线与 HTTP 模式 |
| 响应式/无障碍 | 720px/480px 断点、跳转正文、Esc 关闭弹窗、Tab 焦点约束、`focus-visible`、动效降级 | smoke 动态验证跳转正文焦点、首页搜索与 Esc，静态验证断点/焦点样式/动效；弹窗 Tab 循环尚未自动验收 |
| 性能与并发 | 尚未压测，暂无 P95/并发承诺 | 后续补充基准 |
| 可用性 | 请求 12 秒超时；加载错误可重试；写失败保留表单；在线推荐失败显式热门兜底 | HTTP smoke；后端无缓存降级和正式可用性承诺 |
| 可观测性 | 有短 `requestId` 和审计日志 | 无慢查询、指标和告警 |
| 数据更新完整性 | 资料部分合并、商家归属锁定、业务/凭据/会话跨表事务、提交后发布内存 | 权限与状态测试、`AuthLifecycleTest` 的并发/插入失败/状态写失败/提交异常回滚 |
| 图片存储与权限 | 本地受控图片目录、文件/像素/配额限制、引用权限、未绑定回收 | `MediaIntegrationTest`，临时目录与内存 H2 |
| 推荐与可复现指标 | 在线 UserCF/ItemCF/混合与评估共用引擎，训练截止时间隔离 | CF 单元测试、推荐集成测试和 `evaluation/reports`；结果仅代表合成数据 |
| 可复现验收与打包 | npm lockfile、Maven、根目录验收脚本与 GitHub CI；JAR 仅包含浏览器运行资源 | `scripts/verify.ps1`、`.github/workflows/verify.yml` |

---

## 🧪 13. 测试与验收

### 13.1 当前测试入口

后端测试（标准入口）：

```powershell
cd foodmap-server
mvn test
```

`ApiIntegrationTest` 覆盖公开目录、推荐、登录/JWT、RBAC、公告生命周期、推荐行为变化和素材一致性；`BackendAccessTest` 覆盖角色快照隔离、公开状态过滤、商家越权、资料部分合并、禁用令牌、当前角色、输入校验与幂等；`StateStoreMigrationTest` 和 `StateStoreReliabilityTest` 覆盖旧状态清理、重启保留业务编辑、读取副本与失败写入隔离。后端测试使用内存 H2，不写本地运行数据库。

`AuthLifecycleTest` 覆盖当前/全设备退出、密码及禁用撤销、重启不复活、并发刷新一次消费、并发大小写注册唯一、跨表及提交异常回滚、旧库幂等升级和严格 JWT。`MediaIntegrationTest` 使用临时图片目录验证解码、限制、配额、归属、公开引用、删除和未绑定回收。`CollaborativeEngineTest/RecommendationServiceTest` 验证 CF 计算、冷启动、过滤、时间切分与评估数据隔离。测试数量随有效覆盖增长，不固定为功能验收标准。

前端测试脚本位于 `foodmap-web/`：

```powershell
cd foodmap-web
npm ci --ignore-scripts
npm test
```

`package.json` 将 `jsdom` 固定为 `30.1.3`，`package-lock.json` 锁定依赖。推荐 Node 24 LTS（24.15+；其他支持版本以 `engines` 为准）。npm 仅用于开发测试，浏览器运行不需要 npm 构建。

在仓库根目录运行一键验收：

```powershell
powershell -File scripts/verify.ps1
```

脚本安装前端锁定依赖、运行三组 smoke，再执行后端 `clean verify`、生成 `foodmap-server/target/foodmap-server-1.0.0.jar` 并运行推荐评估；已安装依赖时可加 `-SkipInstall`。GitHub Actions 在 `main`、`codex/**` 推送和面向 `main` 的 PR 上执行这些检查，另在 Linux 重现报告并检查与提交结果无差异，保存 JAR 和评估产物。种子与报告固定 LF 换行，保证跨平台哈希一致。

交付前执行以下检查；断言数量随有效覆盖同步调整，不在本文固定为验收依据：

| 检查 | 通过标准 | 覆盖/备注 |
| --- | --- | --- |
| `mvn --% -Dsurefire.useFile=false test` | 退出码为 0，全部用例通过 | PowerShell 停止参数重解析并关闭 surefire 文件输出，适用于当前 `target` 报告文件拒绝写入的工作区 |
| `node smoke-test.js` | 退出码为 0，无失败断言 | 覆盖游客、用户、商家、管理员、公告中心和越权路由 |
| `node smoke-interactions.js` | 退出码为 0，无失败断言 | 覆盖推荐、互动、审核、公告展示与管理、降级、入驻和键盘交互 |
| `node smoke-api.js` | 退出码为 0，无失败断言 | 覆盖 HTTP 初始化故障、身份快照切换、认证失效、失败保存、角色数据隔离与重试 |
| `powershell -ExecutionPolicy Bypass -File evaluation/run.ps1` | 退出码为 0，生成 JSON/CSV/Markdown | 使用同一 Java 引擎重现热门/UserCF/ItemCF/混合评估，检查来源、切分、指标及局限 |
| `mvn clean verify` | 测试通过并生成可运行 JAR | 验证后端与打包；静态资源白名单排除 smoke、`node_modules`、npm 配置及临时文件 |
| `node --check`（前端 JS） | 所有脚本退出码为 0 | 对实际脚本逐个执行语法检查 |

`node_modules` 与 Maven `target` 不入库。Windows 若因报告文件占用导致 Surefire 写报告失败，可使用 `mvn --% -Dsurefire.useFile=false test`，并以当前命令退出码及即时测试汇总为准，旧报告不能替代本次验收结果。

### 13.2 核心验收场景

1. 新用户选择川菜、辣味和预算后获得画像匹配结果；在线少于 3 条有效行为为 `cold_start`，达到阈值后进入 `personalized`
2. 收藏、打卡、评分或浏览行为改变后续推荐排序
3. 标记不感兴趣后，推荐流即时隐藏该对象
4. 重复点赞和重复打卡会被幂等处理
5. 点评审核通过后公开并影响前端评分，下架后不再计入
6. 停业/待审餐厅、下架菜品及母餐厅不营业的菜品不进入公开列表、详情、搜索或推荐候选
7. 公开公告只展示当前有效数据，且置顶公告优先、同级按发布时间倒序
8. 公告中心支持四类筛选、详情和站内跳转；顶部铃铛只展示最近 3 条有效公告
9. 管理员可保存公告草稿、发布、下架和归档；普通用户与商家不能访问公告管理路由或接口
10. HTTP 初始化失败显示重试入口且不出现 Mock 数据；在线推荐失败明确展示真实目录热门兜底；`file://` 显示离线横条
11. 普通用户不能访问管理路由/API；商家新增、编辑、回复均不能操作其他商家资源，也不能修改归属或提交状态绕过审核
12. 商家入驻通过后账号获得商家角色和工作台权限
13. 游客只见公开内容；用户和商家只见本人私有状态，退出或切换身份后不会保留前一身份快照
14. 只提交 `profile.cityId` 保留其他偏好；非法预算/类型返回 400 且不修改数据
15. 当前/全设备退出、改密、禁用撤销相应 sid 的全部令牌，重启和重新启用不复活；角色变化按服务端当前角色授权
16. 修改业务数据后重启仍保留名称、归属和状态；失败写入不污染内存，非法点赞不残留用户记录
17. 在线发布或保存失败时保留输入，不显示成功消息；再次提交成功后同步服务器快照
18. 同一刷新令牌并发调用只允许一次成功；同名大小写并发注册只创建一套用户、凭据和会话，任一表写入/提交失败均无孤儿
19. 真实 JPEG/PNG 上传可绑定头像/内容；私图需要有效 Bearer，内容审核公开后可匿名读取，下架后收回权限；非法文件、越权引用和配额超限被拒绝
20. 在线 UserCF 与 ItemCF 有可验证协同信号；评估脚本重现时间切分后的热门/UserCF/ItemCF/混合指标，不使用测试期行为训练

### 13.3 当前完成定义

当前版本视为“演示完成”的条件：后端可启动、后端测试与三组前端 smoke 通过；角色数据隔离、商家审核、真实图片上传及授权读取可验证；当前/全设备退出、改密/禁用撤销和注册跨表原子性通过故障/并发测试；在线 CF 与时间切分评估可复现；JAR 仅包含运行资源，README、spec 与评估文档一致。OpenAPI、Docker Compose、生产数据库、压测和真实用户线上实验仍是后续目标。

---

## 🏁 14. 开发里程碑

| 阶段 | 当前结果 | 交付内容 |
| --- | --- | --- |
| M1 基础工程 | 已完成（演示级） | Spring Boot、Vue、H2 跨表事务与副本发布、持久化会话撤销、统一响应和运行资源打包 |
| M2 核心浏览 | 基本完成 | 餐厅/菜品/攻略/搜索、详情和本地素材 |
| M3 内容社区 | 已完成 | 点评、攻略、真实图片、收藏、点赞、打卡、审核和回复 |
| M4 公告与后台 | 基本完成 | 公告公开展示与管理员生命周期、商家维护、内容/入驻审核、用户和标签管理；部分生产级边界仍待补强 |
| M5 推荐算法与评估 | 已完成（合成数据验证） | 在线 UserCF/ItemCF/混合、冷启动、理由、缓存失效和共享引擎离线评估 |
| M6 联调与验收 | 基本完成 | 角色快照适配、失败重试/保留表单、HTTP 与离线三组测试、锁定开发依赖、一键脚本与 GitHub CI |
| M7 生产化 | 待推进 | 真实用户实验、关系化扩展、对象/分布式存储、压测、监控、TLS 与备份恢复演练 |

---

## 🎓 15. 演示方案

### 15.1 在线演示

1. `cd foodmap-server; mvn spring-boot:run`
2. 打开 `http://localhost:8080`
3. 用 `user1` 展示川菜/辣味偏好，用 `user2` 展示清淡偏好，用 `user3` 展示甜品/咖啡，用 `user4` 展示低价快餐
4. 在首页标记“不感兴趣”，在餐厅详情收藏、打卡并从写点评入口发布内容，再到个人中心查看记录；返回首页观察推荐变化
5. 用 `merchant1` 展示餐厅/菜品维护和点评回复，用 `admin` 展示内容与商家入驻审核
6. 用 `admin` 在 `/admin/announcements` 保存草稿并发布公告；回到用户端通过顶部铃铛和 `/announcements` 查看详情与站内跳转，再下架或归档并验证其不再公开
7. 选择真实 JPEG/PNG 上传到点评或攻略，先验证作者/管理员私图预览，再审核公开并验证匿名可读；下架后匿名读取返回 404
8. 在两个浏览器会话登录同一账号，演示当前退出只影响一个会话、退出所有设备/改密/禁用影响全部；重新启用和重启不恢复旧令牌
9. 执行 `powershell -ExecutionPolicy Bypass -File evaluation/run.ps1`，查看 `evaluation/reports/RESULTS.md`，说明合成数据、时间切分和方法之间的实际差异

### 15.2 离线演示

直接打开 `foodmap-web/index.html`。页面显示离线演示横条，使用内置 Mock，不依赖 Maven 或数据库；刷新页面会重置内存状态。HTTP 地址上的连接失败不会触发此模式。自动化验收在 `foodmap-web` 中执行 `npm ci --ignore-scripts` 和 `npm test`。

### 15.3 备份与回退

代码备份分支和独立检出命令见 [`README.md` 的“备份与回退”](./README.md#备份与回退)。GitHub 代码备份不包含 H2 运行数据库、上传图片、凭据或论文临时文件；业务恢复需服务停止后保存的完整 `foodmap-data` 及自定义上传目录副本。当前 SQL 含 `app_state/user_credentials/auth_sessions` 和 `username_key` 唯一索引；回退旧代码应同时恢复升级前数据，不应直接让旧代码处理新格式会话数据。

---

## ⚠️ 16. 风险与对策

| 风险 | 当前影响 | 对策 |
| --- | --- | --- |
| JSON 单行状态扩展性有限 | 并发写入和复杂查询成本上升 | 保留领域边界，后续迁移关系表 |
| 推荐评估基于合成数据 | 指标能验证实现与该数据上的差异，不能证明真实用户效果或统计显著性 | 使用独立授权真实数据、历史元数据、验证集与线上实验 |
| 单进程模型缓存与状态锁 | 数据增长后重建与全量 JSON 写入成本上升，多实例不能共享一致状态 | 压测后设计关系表、模型任务及分布式缓存 |
| 图片使用本地文件存储 | 多实例共享、缩略图、灾备和磁盘运维能力有限 | 增加对象存储适配、媒体备份、缩略图和扫描能力 |
| 缺少限流/压测 | 登录与行为突发流量没有正式容量承诺 | 增加限流、指标、基准和容量验证 |
| 公告没有已读状态 | 铃铛圆点只能表示存在有效公告，不能区分用户是否看过 | 后续按用户记录阅读游标或公告已读时间 |
| 本地演示配置与数据备份有限 | 默认账号/密钥和 H2 控制台不适合公开部署；代码备份不能恢复运行数据 | 独立生产配置，关闭演示入口，建立数据库备份保留及恢复演练 |

---

## 📈 17. 后续演进

按优先级建议：

1. 增加限流、生产安全配置、监控及数据库/媒体备份恢复演练
2. 为已实现的真实上传增加对象存储适配、缩略图和恶意文件扫描
3. 将 `app_state` 拆分为关系表，加入分页、查询索引和并发写入控制
4. 将现有 JSON 行为迁移为独立流水；按规模将同步 CF 与单模型缓存扩展为后台计算和分布式缓存
5. 为公告补充按用户记录的已读状态、定时发布任务和更完整的内容校验
6. 扩展已有共享引擎评估到真实授权数据，加入验证集、参数敏感性、置信区间及线上 A/B
7. 最后再评估 Vite/TypeScript、OpenAPI、Docker、Redis、对象存储和生产部署

---

## 📚 18. 修订记录

### v1.4 → v1.5（2026-11-11）

1. 实现 JPEG/PNG 真实上传与头像/内容绑定，增加解码重编码、体积/像素/用户配额、引用权限与未绑定图片回收
2. 新增持久化 `auth_sessions`、用户名唯一键和完整会话撤销；刷新单次原子轮换，改密/禁用后旧令牌不因重新启用或重启复活
3. 注册业务状态、凭据和会话通过 `TransactionTemplate` 同事务提交；锁覆盖提交，提交失败回滚，禁止嵌套与外层事务
4. 在线推荐使用真实 UserCF/ItemCF/画像混合，与时间切分评估复用 Java 引擎，提交可复现指标及合成数据局限说明
5. 扩展上传、会话、并发与事务故障、CF 数学和数据隔离测试；同步前端真实上传、私图预览、退出失败重试和全设备退出入口

### v1.3.1 → v1.4（2026-11-11）

1. 同步 106 账号、4 商家、50 餐厅、201 菜品、332 点评、18 攻略、2387 行为和公告固定有效期的数据基线
2. 增加角色初始化快照与统一公开过滤，修复商家归属/审核绕过、基本资料覆盖偏好和禁用令牌续用
3. 增加状态副本提交、失败写入隔离及读取副本，素材迁移保留已有业务字段，凭据初始化保留已有密码哈希
4. HTTP 模式采用真实 API、请求超时、错误重试和保存失败保留输入；仅文件预览启用明确标识的离线 Mock
5. 在线推荐模型标识为 `content-behavior-v1`，明确启发式策略与离线 CF 的边界；首页增加搜索入口并调整移动端信息布局
6. 固定前端测试依赖，补充 HTTP smoke、后端权限/持久化回归、一键验收、GitHub CI 和运行资源打包；记录代码与运行数据的回退范围

### v1.3 → v1.3.1（2026-08-16）

1. 按当前产品边界移除优惠活动相关页面、状态、接口、数据模型、推荐信号和验收说明
2. 将公告中心确认为现行完整模块，补齐公开有效性过滤、置顶排序、顶部最近 3 条、四类筛选、详情和站内跳转规则
3. 补齐管理员公告的新建、编辑、草稿、发布、下架、归档和 ADMIN RBAC 说明
4. 同步更新数据基线、路由、接口、里程碑、演示步骤、风险和前端验收范围

### v1.2 → v1.3（2026-08-16）

1. 新增当前实现基线、已完成/部分完成/未完成状态和可复现数据规模
2. 将技术栈从规划中的 Vite/MySQL/Redis/MinIO 改为仓库实际的静态 Vue、Spring Boot 3.3、H2 JSON 状态和本地素材目录
3. 将 API 前缀从 `/api/v1` 更正为 `/api`，补齐公告、密码、打卡、入驻、核销、管理员和商家端点
4. 区分离线 `recommend.js` 的 UserCF/ItemCF 与在线 `RecommendationService` 的启发式混合排序
5. 更新页面路由、数据模型、认证边界、测试入口、里程碑和演示步骤
6. 明确独立优惠页面、真实图片上传、生产安全、缓存、压测和离线指标仍未完成

### v1.1 → v1.2

保留历史记录：登录/注册与商家入驻使用全局弹窗、冷启动返回 `forYou/trending`、响应式/无障碍细化，以及前端原型附录。

### v1.0 → v1.1

保留历史记录：补充画像字段、评分权重、相似度收缩、商家入驻、优惠类型、权限和前端原型对齐说明。

---

## 📦 附录 A. 前端实现说明

### A.1 运行形态

- `index.html` 加载本地 Vue 全局构建，无构建步骤
- `app.js` 实现 hash 路由、角色守卫、HTTP 加载/错误重试状态和离线模式标识
- `store.js` 使用 Vue 响应式状态；在线由 `api.js` hydrate，离线使用 `data.js`
- `components.js` 绑定内置素材和真实上传图；私图由 Bearer fetch 获取、ObjectURL 渲染并及时释放，缺图保留渐变/Emoji 兜底
- `css/app.css` 集中管理主题变量、卡片、表格、抽屉、弹窗、断点和无障碍样式

### A.2 离线数据与测试

离线 `data.js` 与后端种子的数据规模见 §0.4。`data.js` 中的 `r15`～`r50` 及其菜品由辅助脚本从素材 catalog 注入；在线启动迁移只补齐缺失业务实体并同步图片映射，不重置已有业务编辑。干净状态共有 50 家餐厅、201 道菜，公开餐厅列表为 48 家。公告种子包含 5 条，其中 4 条状态为已发布、1 条草稿；实际公开数量取决于当前时间，固定有效期届满后可能为零。素材 catalog 提供 50 个餐厅图片映射、201 个菜品图片映射和 18 个攻略封面映射；来源与使用边界以 `assets/food/ATTRIBUTION.md` 为准。

`smoke-test.js` 覆盖游客、用户、商家、管理员、公告中心、越权路由和首页入口；`smoke-interactions.js` 覆盖离线推荐、负反馈、点赞、审核、公告、入驻及键盘交互；`smoke-api.js` 覆盖 HTTP 失败状态、身份切换、数据隔离与保存恢复。三者通过锁定的 `jsdom` 开发依赖运行，不能替代后端接口与 RBAC 集成测试。

### A.3 已知前端缺口

个人中心浏览历史尚无对应 tab；公告铃铛没有用户级已读状态；在线攻略浏览量未回写后端。前端保存刷新令牌但未自动续期，认证失效时提示重新登录；服务端提供单次刷新接口。新增路由或交互需同步相关 smoke（包含 HTTP 行为时更新 `smoke-api.js`）与第 6、13 节。

---

## 🔗 附录 B. 事实来源索引

| 主题 | 当前事实来源 |
| --- | --- |
| 启动、账号、目录和测试 | [`README.md`](./README.md) |
| 前端路由 | [`foodmap-web/js/app.js`](./foodmap-web/js/app.js) |
| 前端状态与在线适配 | [`foodmap-web/js/store.js`](./foodmap-web/js/store.js)、[`foodmap-web/js/api.js`](./foodmap-web/js/api.js) |
| 离线推荐 | [`foodmap-web/js/recommend.js`](./foodmap-web/js/recommend.js) |
| 后端端点 | [`foodmap-server/src/main/java/com/foodmap/api`](./foodmap-server/src/main/java/com/foodmap/api) |
| 公开与角色可见性 | [`VisibilityService.java`](./foodmap-server/src/main/java/com/foodmap/domain/VisibilityService.java) |
| 真实媒体上传 | [`MediaService.java`](./foodmap-server/src/main/java/com/foodmap/domain/MediaService.java)、[`MediaController.java`](./foodmap-server/src/main/java/com/foodmap/api/MediaController.java) |
| 认证和权限 | [`foodmap-server/src/main/java/com/foodmap/security`](./foodmap-server/src/main/java/com/foodmap/security) |
| 状态与素材迁移 | [`StateStore.java`](./foodmap-server/src/main/java/com/foodmap/state/StateStore.java)、[`catalog.json`](./foodmap-web/assets/food/catalog.json) |
| 后端验收 | [`src/test/java/com/foodmap`](./foodmap-server/src/test/java/com/foodmap) |
| 前端验收与锁定依赖 | [`package.json`](./foodmap-web/package.json)、[`package-lock.json`](./foodmap-web/package-lock.json) |
| 一键验证与 CI | [`verify.ps1`](./scripts/verify.ps1)、[`verify.yml`](./.github/workflows/verify.yml) |
| 在线推荐与评估 | [`recommendation/`](./foodmap-server/src/main/java/com/foodmap/recommendation)、[`evaluation/README.md`](./evaluation/README.md)、[`RESULTS.md`](./evaluation/reports/RESULTS.md) |
