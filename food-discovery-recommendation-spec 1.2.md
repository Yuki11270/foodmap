# 基于 Spring Boot + Vue 的美食探店与个性化推荐系统 Spec

*FoodMap 当前实现基线与需求规格；面向课程设计、毕业设计和本地演示维护*

> 文档版本：v1.3.1
> 当前实现基线：2026-08-16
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
| 用户体系 | 用户名注册/登录、JWT、刷新令牌、资料/偏好、修改密码 | `AuthController`、`AuthService` |
| 用户互动 | 收藏、点赞、打卡、行为上报、点评/攻略发布、推荐反馈 | `UserController`、`DomainService`、`store.js` |
| 推荐 | 游客热门、冷启动、个性化、菜品/餐厅推荐理由、不感兴趣过滤 | `RecommendationService`、`recommend.js` |
| 内容治理 | 点评/攻略/餐厅/菜品/商家入驻审核，审计日志；公告独立由管理员管理 | `AdminController`、`DomainService.audit` |
| 商家工作台 | 餐厅和菜品维护、点评回复 | `MerchantController`、`admin.js` |
| 管理工作台 | 数据看板、公告、审核、用户状态、标签管理 | `AdminController`、`admin.js` |
| 权限 | 游客、用户、商家、管理员；控制器 RBAC 与编辑前归属校验已落地，归属字段不可变性仍需补强 | `SecurityConfig`、`@PreAuthorize`、`assertOwner` |
| 图片与素材 | 本地食品图片、头像、Hero 素材；`catalog.json` 统一映射并由后端启动迁移 | `assets/food/catalog.json`、`StateStore.migrateFoodCatalog` |

### 0.2 部分实现能力

| 能力 | 已实现边界 | 尚未覆盖 |
| --- | --- | --- |
| 餐厅筛选 | 关键词、菜系、商圈、人均价格上下限；返回 `items/total` | 后端分页、评分/营业状态/排序参数、地图模式 |
| 内容发布 | 前端点评正文 10～1000 字、评分、消费信息和“图片数量模拟”；攻略标题/正文校验 | 真实文件上传、MIME/大小校验和多图存储 |
| 推荐服务 | 前端离线 Mock 实现 UserCF/ItemCF；在线后端为同步启发式混合排序 | 在线相似矩阵、缓存、离线任务、指标看板 |
| 资料与偏好 | 偏好弹窗可提交完整 `profile`；昵称、头像和城市已有编辑入口 | 在线基本资料弹窗只提交 `profile.cityId`，后端整体替换 `profile` 会丢失其他偏好；`gender` 未由后端更新 |
| 前端运行 | HTTP 同源时优先真实 API；API 不可用或 `file://` 时回退 Mock | 没有 Vite/TypeScript 构建链和独立生产部署流水线 |
| 安全 | 无状态 JWT、BCrypt、角色和编辑前资源归属校验 | 访问令牌主动撤销、限流、CORS 白名单、TLS、上传/XSS 专项防护及归属字段锁定 |

### 0.3 尚未实现、仅作为后续目标

- 本地演示已有内置坐标与 Haversine 距离排序；地图模式、后端距离查询和持久化位置能力仍未实现
- 关注用户与内容流
- 推荐 A/B 实验、离线 Precision/Recall/Coverage/Diversity 看板
- MySQL/Redis/对象存储、Docker Compose、Nginx/TLS 等生产基础设施
- OpenAPI/Swagger 文档、压测、监控告警和正式备份恢复演练
- 在线支付、外卖履约、商家结算、实时聊天和大规模深度学习推荐

### 0.4 数据与账号基线

在干净的测试数据源上，`seed.json` 初始快照包含 7 个用户、2 个商家、14 家餐厅、29 道菜、15 条点评、11 篇攻略、74 条行为和 1 条商家入驻申请。后端启动时初始化 5 条公告（4 条已发布、1 条草稿），并读取 `foodmap-web/assets/food/catalog.json`，合并 `r15`～`r34`、`d30`～`d69` 及其图片映射；因此干净状态共有 34 家餐厅、69 道菜，公开餐厅接口返回其中 32 家营业中餐厅。

演示账号密码均为 `123456`：

| 角色 | 账号 |
| --- | --- |
| 用户 | `user1`、`user2`、`user3`、`user4` |
| 商家 | `merchant1`、`merchant2` |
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
| 账号、资料和兴趣偏好 | 部分实现 | 用户名注册/登录、JWT、偏好画像和个人中心已具备；在线基本资料更新存在整体覆盖画像的边界 |
| 餐厅/菜品浏览与搜索 | 已完成 | 公开目录、详情、关键词搜索和基础筛选 |
| 点评、攻略和互动 | 已完成 | 发布、审核、修改/删除点评、点赞、收藏、回复 |
| 公告中心与公告管理 | 已完成 | 顶部铃铛、公告列表/详情/分类、站内跳转，以及管理员草稿、发布、下架和归档 |
| 个性化推荐 | 已完成（演示级） | 离线 Mock CF + 在线启发式混合排序 |
| 商家和管理员后台 | 已完成（部分页面） | 商家餐厅/菜品/点评页面，管理员审核/公告/用户/标签页面 |
| 真实文件上传与生产部署 | 未完成 | 见第 16、17 节 |

### 3.2 增强功能

地图模式、后端距离查询、关注流、推荐实验、全文搜索、生产数据库/缓存和可观测性均保留为后续迭代。本地餐厅页已有基于内置坐标的距离排序。

---

## 🔄 4. 核心业务流程

### 4.1 用户发现与决策

1. 用户打开首页；HTTP 环境先请求 `/api/public/bootstrap`，离线或 API 不可用时使用内置 Mock
2. 推荐服务按游客热门、冷启动或个性化策略返回餐厅和菜品
3. 用户按关键词、菜系、商圈和价格筛选，进入详情查看菜品、点评和攻略；前端还可按评分和内置坐标距离排序
4. 用户可通过顶部铃铛查看最新公告，或进入 `/announcements` 按类型浏览公告和站内跳转
5. 登录用户可收藏、点赞、打卡、发布内容或提交推荐反馈
6. 行为在前端立即更新；在线模式同步到后端 H2 状态，下一次推荐请求读取最新快照

### 4.2 内容发布与审核

1. 登录用户在 `/publish` 选择点评或攻略
2. 前端执行基础长度和必填校验，后端写入 `pending` 审核状态
3. 管理员在 `/admin/audits` 审核通过或拒绝，并写入 `AUDIT_LOGS`
4. 公开列表只展示审核通过的攻略；点评是否计入前端聚合评分由审核状态决定
5. 商家只能回复自己餐厅的点评

### 4.3 公告发布与展示

1. 管理员在 `/admin/announcements` 新建公告，可保存草稿或立即发布
2. 公告包含类型、标题、摘要、正文、站内链接、置顶标记和可选到期时间
3. 公开接口只返回已发布、已到发布时间且未过期的公告，并按置顶和发布时间排序
4. 前端顶部铃铛展示最新 3 条公告，公告中心支持分类、详情弹窗和站内跳转
5. 管理员可编辑、发布、下架或归档公告；商家和普通用户不能调用管理接口

### 4.4 推荐生成

1. 收集偏好画像、收藏、打卡、评分、浏览和不感兴趣等信号
2. 前端 Mock 引擎计算 UserCF/ItemCF 和画像融合分；在线后端实时计算启发式分
3. 候选集过滤停业餐厅、下架菜品、收藏/打卡对象、负反馈和忌口命中项
4. 离线 Mock 按评分、偏好、质量、距离和新鲜度排序；在线后端按质量、兴趣、画像商圈匹配和新鲜度排序，生成规则化推荐理由
5. 推荐异常时，前端适配层回退到内置热门榜；后端没有 Redis 缓存降级层

---

## 🧩 5. 功能需求与实现状态

状态含义：**已实现**表示当前代码和测试可验证；**部分实现**表示演示链路存在但有明确边界；**规划**表示尚未进入当前交付。

### 5.1 账号与用户画像

| 编号 | 当前规则与验收条件 | 状态 |
| --- | --- | --- |
| FR-U01 | 用户名注册/登录；用户名至少 3 位，密码至少 6 位；登录返回访问令牌和刷新令牌 | 已实现 |
| FR-U02 | 可修改昵称、头像和 `profile`（菜系、口味、价格、商圈、忌口等） | 部分实现：偏好弹窗提交完整对象；在线基本资料弹窗会用仅含 `cityId` 的对象覆盖原 `profile`，且 `gender` 未持久化 |
| FR-U03 | 注册或个人中心可选择菜系、口味、预算、商圈和忌口；可为空并进入冷启动 | 已实现 |
| FR-U04 | 个人中心展示收藏、打卡、点评和攻略；`USER_STATE` 保留浏览历史结构 | 部分实现：历史页未渲染；在线浏览只追加 `BEHAVIORS`，不会同步 `USER_STATE.history` |
| FR-U05 | 支持退出登录和修改密码；禁用账号不能新登录 | 部分实现：已有访问令牌不会被即时撤销 |

### 5.2 餐厅与菜品

| 编号 | 当前规则与验收条件 | 状态 |
| --- | --- | --- |
| FR-R01 | 公开列表展示封面、名称、菜系、评分、人均和商圈；默认只返回 `open` 餐厅 | 已实现 |
| FR-R02 | API 支持 `keyword/category/district/minPrice/maxPrice`；前端另有本地筛选 | 部分实现：无后端分页、评分排序和地图距离参数 |
| FR-R03 | 详情页组合展示地址、营业时间、电话、标签、菜品、点评和攻略 | 已实现 |
| FR-R04 | 菜品详情展示图片、价格、标签、推荐度和所属餐厅 | 已实现 |
| FR-R05 | 登录用户可收藏/取消收藏餐厅或菜品、记录一次餐厅打卡；操作幂等 | 已实现 |
| FR-R06 | `/api/search?q=` 模糊匹配餐厅、菜品和攻略的名称/描述/标签 | 已实现 |

### 5.3 点评与攻略

| 编号 | 当前规则与验收条件 | 状态 |
| --- | --- | --- |
| FR-C01 | 前端校验点评评分 1～5 星、正文 10～1000 字和消费信息；图片字段当前为数量模拟 | 部分实现：后端未重复校验这些边界，也无真实上传 |
| FR-C02 | 作者可修改/删除自己的点评；修改后回到 `pending` | 已实现 |
| FR-C03 | 点评/攻略点赞与取消点赞幂等；商家只能回复所属餐厅点评 | 已实现 |
| FR-C04 | 攻略支持标题、正文、标签、关联餐厅和 Emoji 封面 | 已实现；无多图上传 |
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
| FR-A01 | 游客返回热门；离线 Mock 以行为数少于 3 条判定 `cold_start`，在线后端以兴趣分是否为空判定 | 已实现；仅有注册画像、没有行为的用户在线可直接进入 `personalized` |
| FR-A02 | 餐厅/菜品详情可展示 ItemCF 相似结果；数据不足时按同菜系补齐 | 已实现（前端 Mock） |
| FR-A03 | 每条个性化结果携带 `reason.text` 和 `reason.kind` | 已实现 |
| FR-A04 | 注册偏好、预算、商圈和忌口用于冷启动候选过滤/排序 | 已实现 |
| FR-A05 | 推荐排除停业、下架、收藏/打卡和不感兴趣对象，并执行忌口硬过滤 | 已实现 |
| FR-A06 | “不感兴趣”即时写入本地状态；在线同步后继续排除 | 已实现 |

### 5.6 商家与后台

| 编号 | 当前规则与验收条件 | 状态 |
| --- | --- | --- |
| FR-B01 | 商家可新增、编辑、下架自己名下餐厅；新增餐厅默认 `pending` | 部分实现（API + 页面）：页面编辑会送审，后端直接编辑未强制回到 `pending` |
| FR-B02 | 商家可维护自己餐厅的菜品和上下架状态；编辑前校验现有归属 | 部分实现：后端尚未锁定 `restaurantId/merchantId` 等归属字段 |
| FR-B03 | 管理员审核点评、攻略、餐厅、菜品和商家申请 | 已实现 |
| FR-B04 | 管理员可管理用户状态、标签和公告；公告管理执行 ADMIN RBAC，无举报模块 | 部分实现 |
| FR-B05 | 管理首页展示用户/内容/打卡/待审核等派生统计；没有推荐点击率埋点 | 部分实现 |
| FR-B06 | 用户提交商家入驻资料；管理员通过后账号升级为商家并生成商家主体 | 已实现 |

---

## 🧭 6. 页面与路由

前端使用 hash 路由，浏览器地址形式为 `#/...`。登录/注册和商家入驻使用全局弹窗，不单独占路由。

| 页面 | 当前路由 | 主要内容 |
| --- | --- | --- |
| 首页 | `/` | Hero、分类、热门榜、推荐和攻略；全局顶部提供公告入口 |
| 公告 | `/announcements` | 公告列表和详情弹窗 |
| 餐厅列表 | `/restaurants` | 搜索、菜系/商圈/价格筛选、列表 |
| 餐厅详情 | `/restaurants/:id` | 餐厅信息、菜品、点评和攻略 |
| 菜品详情 | `/dishes/:id` | 菜品信息、点评、相似菜品 |
| 攻略列表/详情 | `/guides`、`/guides/:id` | 攻略浏览、收藏、点赞 |
| 发布中心 | `/publish` | 发布点评或攻略（需登录） |
| 个人中心 | `/profile` | 资料、偏好、收藏、打卡、点评/攻略和账号安全；浏览历史状态暂未渲染 |
| 搜索 | `/search` | 餐厅、菜品、攻略统一结果 |
| 商家后台 | `/merchant`、`/merchant/restaurant`、`/merchant/dishes`、`/merchant/reviews` | 经营总览、餐厅、菜品、点评回复 |
| 管理后台 | `/admin`、`/admin/announcements`、`/admin/audits`、`/admin/users`、`/admin/tags` | 看板、公告、审核、用户、标签 |

公告中心是公开路由；管理页由前端角色守卫和后端 ADMIN RBAC 共同保护。顶部铃铛在全局用户端导航中提供最近公告入口，不单独记录用户已读状态。

---

## 🧠 7. 推荐算法设计

### 7.1 推荐对象与实现分层

系统区分两条路径：

1. **前端离线 Mock**：`foodmap-web/js/recommend.js` 实现行为权重、时间衰减、UserCF、ItemCF、画像融合、多样性和理由生成，用于 `file://` 演示和前端交互验收
2. **在线后端**：`RecommendationService` 在每次请求读取 H2 JSON 快照，按兴趣、收藏、打卡、行为、质量、画像匹配和新鲜度同步排序；当前没有持久化相似矩阵、Redis 缓存或定时任务

### 7.2 行为与权重

离线 Mock 使用以下初始权重：

| 行为 | 权重 |
| --- | ---: |
| 浏览详情 | 1 |
| 搜索后点击 | 1.5 |
| 点赞 | 2 |
| 收藏 | 3 |
| 到店打卡 | 4 |
| 发布点评 | 4 |
| 评分 | `(评分值 - 3) × 2.0` |
| 不感兴趣 | -4 |

离线偏好分为：

```text
preference(u, i) = Σ behaviorWeight × exp(-daysSinceAction / 30)
```

在线后端使用演示级兴趣分：评分信号按 `(评分值 - 3) × 4`，不感兴趣强负向；收藏、打卡、画像和行为会合并到菜系兴趣分。两条路径的权重不可直接用于论文指标对比，正式评估前需要统一参数和数据集。

### 7.3 UserCF 与 ItemCF（离线 Mock）

UserCF 使用用户-物品偏好矩阵和余弦相似度：

```text
sim(u, v) = dot(Ru, Rv) / (||Ru|| × ||Rv||)
sim_shrunk(u, v) = (n_common × sim(u, v)) / (n_common + C)
```

原型小数据集将收缩常数 `C` 设为 10；原设计建议生产数据使用更大的常数（如 50）。ItemCF 转置偏好矩阵，按用户已喜欢物品的相似项召回候选，作为离线 Mock 的主召回来源。

### 7.4 在线后端排序

在线 `RecommendationService` 不构建 UserCF/ItemCF 相似矩阵，而是对当前候选逐项计算：

```text
onlineScore = quality + interest + profileFit + freshness
```

其中 `quality` 来自餐厅有效评分或菜品推荐度/评分，`interest` 汇总画像、收藏、打卡和行为信号；`profileFit` 匹配口味、预算和商圈，`freshness` 使用创建时间衰减。该实现用于本地联调和演示，模型版本标记为 `hybrid-user-item-cf-v2` 以兼容前端协议，但不能替代离线 CF 指标。

### 7.5 画像融合与重排

离线 Mock 对候选集先做 CF 分数归一化，再使用：

```text
finalScore = 0.55 × cfScore
           + 0.20 × profileMatch
           + 0.10 × popularity
           + 0.10 × distanceScore
           + 0.05 × freshness
```

其中距离使用用户坐标与餐厅经纬度的 Haversine 距离映射；忌口、停业、下架和已反馈项目属于硬过滤。在线后端当前采用 `quality + interest + profileFit + freshness` 的同步启发式，不宣称已经完成上述离线公式的服务化迁移。

### 7.6 冷启动与降级

| 场景 | 离线 Mock | 在线后端 |
| --- | --- | --- |
| 游客 | `hot`，按热门榜返回 | `hot`，按热门榜返回 |
| 新注册且没有画像 | `cold_start`，返回 `forYou/trending` | `cold_start`，返回 `forYou/trending` |
| 新注册但已选择菜系/画像 | 行为少于 3 条时仍为 `cold_start` | 画像兴趣非空即为 `personalized` |
| 有效行为用户 | `personalized`，执行 CF 融合 | `personalized`，按最新快照启发式排序 |
| 前端 API 不可用 | `api.js` 切换到内置 Mock | 不适用 |
| 前端推荐异常 | `recommend.js` 返回 `fallback` 热门榜 | 不适用 |
| 后端推荐异常 | 不适用 | 返回统一 500；当前没有 Redis 热门榜兜底 |

### 7.7 多样性与解释

离线 Mock 对同一菜系占比施加不超过 50% 的约束，并从以下规则生成理由：收藏同品类、相似物品、相似用户、商圈热门、画像匹配和城市热门。在线后端返回同样的 `reason.text/reason.kind` 字段，但理由生成逻辑是轻量规则，不调用生成式模型。

### 7.8 更新与持久化策略

在线行为和互动写入 `StateStore.mutate`，每次变更后更新 `app_state` JSON；推荐请求读取当前快照，因此不需要单独刷新缓存。离线 Mock 刷新页面会重置内存数据。每日离线相似度、推荐缓存、曝光/点击埋点和 Scheduler 任务均属于后续演进。

### 7.9 算法评估

当前仓库已有行为级验收（冷启动标签匹配、行为改变排序、不感兴趣过滤、相似餐厅、推荐降级），尚未产出时间切分后的 Precision@10、Recall@10、HitRate、Coverage 或 Diversity 报告。论文或答辩需要比较热门、ItemCF 和混合策略时，应先固定数据快照、训练/测试切分和统一权重。

---

## ⚙️ 8. 技术架构

### 8.1 当前技术选型

| 层级 | 当前实现 |
| --- | --- |
| 前端 | Vue 3 全局构建（本地 `vendor/vue.global.prod.js`）、原生 JavaScript、原生 CSS、手写 hash 路由 |
| API 适配 | `foodmap-web/js/api.js`；HTTP 同源请求 `/api`，`file://` 或 API 不可用时回退 Mock |
| 服务端 | Java 17、Spring Boot 3.3.6、Spring Web、Spring Security、Spring JDBC |
| 认证 | 自实现 HS256 JWT、BCrypt cost 6、访问令牌 2 小时、刷新令牌 30 天 |
| 持久化 | H2 `MODE=MySQL` 文件数据库；业务快照为 JSON CLOB，凭据单独存储 |
| 素材 | `foodmap-web/assets/food` 本地图片；`catalog.json` 提供分类、餐厅、菜品和攻略图片映射 |
| 部署 | Maven 将 `foodmap-web` 复制到后端 classpath，Spring Boot 在 8080 同源托管静态页 |

### 8.2 运行时结构

```mermaid
flowchart TB
    accTitle: FoodMap runtime architecture
    accDescr: Browser requests use the static Vue frontend and same-origin REST API; the backend persists a JSON state in H2 and loads seed and catalog data at startup, while offline mode uses the embedded mock store.

    browser([👤 用户浏览器]) --> frontend[🌐 Vue 静态前端]
    frontend --> api_gateway[🌐 /api REST 接口]
    api_gateway --> security[🔐 JWT 与 RBAC]
    security --> domain_service[⚙️ 领域与推荐服务]
    domain_service --> state_store[(💾 H2 JSON 状态)]
    seed_catalog[🔧 seed 与 catalog 迁移] --> state_store
    frontend -.-> offline_mock[📋 离线 Mock 模式]

    classDef action fill:#dbeafe,stroke:#2563eb,stroke-width:2px,color:#1e3a5f
    classDef secure fill:#ede9fe,stroke:#7c3aed,stroke-width:2px,color:#3b0764
    classDef storage fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#14532d

    class browser,frontend,api_gateway,domain_service,seed_catalog action
    class security,offline_mock secure
    class state_store storage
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
  ├─ security/       JWT、登录、Spring Security
  ├─ domain/         互动、发布、审核、商家领域操作
  └─ state/          H2 JSON 状态、种子和素材迁移
```

---

## 💾 9. 数据模型

### 9.1 运行时 JSON 集合

当前实现不把每类业务对象拆成独立关系表，而是将以下集合存入 `app_state.state` JSON：

| 集合 | 主要字段/用途 |
| --- | --- |
| `USERS` | 用户名、昵称、头像、角色、状态、偏好 `profile` |
| `MERCHANTS` | 商家主体与所属用户 |
| `RESTAURANTS` | 菜系、商圈、地址、经纬度、价格、评分、状态、图片 |
| `DISHES` | 所属餐厅、名称、价格、标签、推荐度、状态、图片 |
| `REVIEWS` | 作者、餐厅/菜品、评分、正文、消费信息、审核状态、回复 |
| `GUIDES` | 标题、正文、标签、关联餐厅、审核状态、浏览/点赞数 |
| `BEHAVIORS` | 用户行为事件、对象类型/ID、动作、评分和时间 |
| `USER_STATE` | 收藏、点赞、不感兴趣、打卡和浏览历史 |
| `MERCHANT_APPS` | 商家入驻申请及审核状态 |
| `AUDIT_LOGS` | 审核目标、管理员、结果、理由和时间 |
| `CATEGORIES/TAGS/DISTRICTS` | 菜系、口味/场景标签和商圈基础数据 |
| `ANNOUNCEMENTS` | 类型、标题、摘要、正文、站内链接、置顶标记、状态、发布时间和过期时间 |

### 9.2 实际 SQL 表

`foodmap-server/src/main/resources/schema.sql` 当前只创建两张表：

| 表 | 字段 | 用途 |
| --- | --- | --- |
| `app_state` | `id`、`state`、`version`、`updated_at` | 单行业务 JSON 快照和版本号 |
| `user_credentials` | `user_id`、`password_hash`、`refresh_token_hash`、`refresh_expires_at` | BCrypt 密码和刷新令牌哈希 |

所有领域写操作通过同步的 `StateStore.mutate` 更新快照；首次启动读取 `seed.json`，再执行公告初始化和食品素材迁移。该模型适合当前中小规模演示，不等同于原规划中的 MySQL 关系模型。

### 9.3 状态与约束

- 餐厅状态主要为 `open/closed/pending`，菜品使用 `on/off/pending` 等状态
- 点评和攻略使用 `pending/approved/rejected` 审核状态
- 公告使用 `draft/published/archived` 状态；公开查询还检查 `publishAt/expireAt`
- 收藏、点赞和打卡通过数组判重
- 公开列表、推荐候选和前端展示应过滤不可用状态；详情 API 仍返回原始对象，生产化时需补充统一的公开过滤层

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

### 10.2 认证接口

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 公开 | 用户名、密码和偏好注册 |
| POST | `/api/auth/login` | 公开 | 返回 `accessToken`、`refreshToken` 和用户 |
| POST | `/api/auth/refresh` | 公开 | 使用有效刷新令牌换取新令牌 |

访问令牌默认 7200 秒，刷新令牌服务端以 SHA-256 哈希保存，默认有效期 30 天。

### 10.3 公开查询与推荐接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/public/bootstrap` | 返回前端初始化快照 |
| GET | `/api/restaurants?keyword=&category=&district=&minPrice=&maxPrice=` | 营业餐厅列表与 `items/total` |
| GET | `/api/restaurants/{id}` | 餐厅对象 |
| GET | `/api/restaurants/{id}/dishes` | 该餐厅的在售菜品 |
| GET | `/api/dishes/{id}` | 菜品对象 |
| GET | `/api/guides`、`/api/guides/{id}` | 已审核攻略列表/详情 |
| GET | `/api/announcements` | 已发布、已到发布时间且未过期的公告；置顶优先、发布时间倒序 |
| GET | `/api/search?q=` | 餐厅、菜品、攻略模糊搜索 |
| GET | `/api/recommendations/home?restaurantLimit=6&dishLimit=4` | 首页推荐 |
| GET | `/api/recommendations/restaurants?limit=10` | 餐厅推荐 |
| GET | `/api/recommendations/dishes?limit=10` | 菜品推荐 |

推荐首页在线响应示例（字段按当前控制器结构；`meta` 是用户过滤后的候选数量，会随收藏、打卡、负反馈和忌口变化）：

```json
{
  "code": 0,
  "message": "success",
  "data": {
    "strategy": "personalized",
    "modelVersion": "hybrid-user-item-cf-v2",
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
    "meta": { "restaurantCount": 32, "dishCount": 68 }
  },
  "requestId": "abc123"
}
```

游客 `strategy=hot` 时，`restaurants` 和 `dishes` 为原始对象数组；`forYou/trending` 仍作为兼容字段返回。冷启动时 `forYou` 和 `trending` 均为带 `item/reason` 的条目。

### 10.4 登录用户接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/users/me` | 当前用户资料 |
| PUT | `/api/users/me/profile` | 更新昵称、头像和偏好 |
| PUT | `/api/users/me/password` | 修改密码 |
| POST | `/api/behaviors` | 上报浏览、评分等行为 |
| POST/DELETE | `/api/favorites` | 收藏或取消收藏 `{type,id}` |
| POST/PUT/DELETE | `/api/reviews`、`/api/reviews/{id}` | 发布、修改、删除自己的点评 |
| POST | `/api/guides` | 发布攻略 |
| POST/DELETE | `/api/reviews/{id}/likes`、`/api/guides/{id}/likes` | 点赞/取消点赞 |
| POST | `/api/restaurants/{id}/checkins` | 餐厅打卡（同一用户一次） |
| POST | `/api/recommendations/{type}/{id}/feedback` | 记录不感兴趣 |
| POST | `/api/merchant-applications` | 提交商家入驻申请 |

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

---

## 🔐 11. 权限与安全

### 11.1 当前已落地措施

- Spring Security 使用无状态会话和自定义 HS256 JWT 过滤器
- BCrypt cost 6 保存密码；响应不返回密码字段
- `@PreAuthorize` 保护商家和管理员控制器，领域层在编辑/删除前校验现有对象归属
- 统一异常响应和 `requestId`，匿名写入返回认证错误
- 刷新令牌只保存哈希，并设置过期时间

### 11.2 当前演示边界

> **演示环境警告：** 默认 JWT 密钥来自配置中的演示值，可用 `FOODMAP_JWT_SECRET` 覆盖；H2 控制台已开启；`/api/public/bootstrap` 会返回完整初始化快照，包含用户状态和行为数据。以上设置只适合本地演示，不能直接用于生产。

当前尚未实现访问令牌黑名单/即时撤销、登录和行为限流、真实文件上传安全校验、富文本 XSS 清洗、生产 CORS 白名单、HTTPS/HSTS、备份保留和恢复演练。禁用用户会阻止新登录，但已有未过期访问令牌不会被过滤器主动失效。

商家编辑接口先校验旧对象归属，再把请求体字段整体写回；因此直接调用 API 仍可能覆盖 `merchantId` 或 `restaurantId`，后端也没有为关键修改强制回到 `pending`。当前前端表单不暴露这些字段，但生产化前必须改为字段白名单、锁定归属字段并在更新后再次校验。

---

## ⚡ 12. 非功能需求与现状

| 类别 | 当前基线 | 验证方式/缺口 |
| --- | --- | --- |
| 启动 | JDK 17、Maven 3.9+，后端 8080 同源托管前端 | `mvn spring-boot:run` |
| 持久化 | H2 文件 `../foodmap-data/foodmap.mv.db`；删除目录可重置种子 | 手工启动验证 |
| 响应 | `{code,message,data,requestId}` | API 集成测试 |
| 前端适配 | 免构建静态页；HTTP 真 API、离线 Mock | 路由和交互冒烟脚本 |
| 响应式/无障碍 | 720px/480px 断点、Esc 关闭弹窗、Tab 焦点约束、`focus-visible`、动效降级 | 代码检查；smoke 动态验证 Esc，静态验证断点/焦点样式/动效；Tab 尚未自动验收 |
| 性能与并发 | 尚未压测，暂无 P95/并发承诺 | 后续补充基准 |
| 可用性 | 前端 API 失败可回退 Mock；后端无缓存降级 | 后续增加缓存和监控 |
| 可观测性 | 有短 `requestId` 和审计日志 | 无慢查询、指标和告警 |
| 数据更新完整性 | 偏好弹窗可提交完整画像；商家操作有编辑前归属校验 | 基本资料部分更新会覆盖画像，商家请求体可覆盖归属字段 |

---

## 🧪 13. 测试与验收

### 13.1 当前测试入口

后端测试（标准入口）：

```powershell
cd foodmap-server
mvn test
```

`ApiIntegrationTest` 覆盖公开目录、推荐、登录/JWT、RBAC、匿名写入拦截、公告公开查询与管理员生命周期、推荐行为变化和图片目录一致性；`StateStoreMigrationTest` 使用独立内存 H2 验证旧状态清理及持久化结果。

前端测试脚本位于 `foodmap-web/`：

```powershell
cd foodmap-web
# 需要可用的 jsdom，并将其所在 node_modules 放入 NODE_PATH
node smoke-test.js
node smoke-interactions.js
```

交付前执行以下检查；断言数量随有效覆盖同步调整，不在本文固定为验收依据：

| 检查 | 通过标准 | 覆盖/备注 |
| --- | --- | --- |
| `mvn --% -Dsurefire.useFile=false test` | 退出码为 0，全部用例通过 | PowerShell 停止参数重解析并关闭 surefire 文件输出，适用于当前 `target` 报告文件拒绝写入的工作区 |
| `node smoke-test.js` | 退出码为 0，无失败断言 | 覆盖游客、用户、商家、管理员、公告中心和越权路由 |
| `node smoke-interactions.js` | 退出码为 0，无失败断言 | 覆盖推荐、互动、审核、公告展示与管理、降级、入驻和键盘交互 |
| `node --check`（前端 JS） | 所有脚本退出码为 0 | 对实际脚本逐个执行语法检查 |

仓库未提交 `package.json` 或 `node_modules`，前端脚本需要调用方自行提供 `jsdom` 并设置 `NODE_PATH`。当前工作区直接运行 `mvn test` 时，测试进程虽能启动，但 surefire 可能因报告文件拒绝写入而错误汇总；此时应使用上表命令，并以控制台退出码和即时汇总为准，仓库中较早的文本报告不能代表当前工作树。

### 13.2 核心验收场景

1. 新用户选择川菜、辣味和预算后，冷启动 `forYou` 返回匹配结果
2. 收藏、打卡、评分或浏览行为改变后续推荐排序
3. 标记不感兴趣后，推荐流即时隐藏该对象
4. 重复点赞和重复打卡会被幂等处理
5. 点评审核通过后公开并影响前端评分，下架后不再计入
6. 停业餐厅和下架菜品不进入正常公开列表或推荐候选
7. 公开公告只展示当前有效数据，且置顶公告优先、同级按发布时间倒序
8. 公告中心支持四类筛选、详情和站内跳转；顶部铃铛只展示最近 3 条有效公告
9. 管理员可保存公告草稿、发布、下架和归档；普通用户与商家不能访问公告管理路由或接口
10. 前端推荐异常时回退城市热门榜，API 不可用时回退 Mock
11. 普通用户不能访问管理路由；正常页面/API 路径下商家不能操作其他商家资源，归属字段直改仍按已知缺口处理
12. 商家入驻通过后账号获得商家角色和工作台权限

### 13.3 当前完成定义

当前版本视为“演示完成”的条件：后端可启动、后端集成测试通过、在提供 `jsdom` 后前端路由冒烟和交互验收通过、公告公开与管理链路可验证，且 README 与本 spec 的启动入口一致。真实上传、OpenAPI、Docker Compose、生产数据库、压测和 100+ 用户离线指标等不属于当前完成定义。

---

## 🏁 14. 开发里程碑

| 阶段 | 当前结果 | 交付内容 |
| --- | --- | --- |
| M1 基础工程 | 已完成 | Spring Boot、Vue 静态前端、H2 状态、认证和统一响应 |
| M2 核心浏览 | 基本完成 | 餐厅/菜品/攻略/搜索、详情和本地素材 |
| M3 内容社区 | 已完成 | 点评、攻略、收藏、点赞、打卡、审核和回复 |
| M4 公告与后台 | 基本完成 | 公告公开展示与管理员生命周期、商家维护、内容/入驻审核、用户和标签管理；部分生产级边界仍待补强 |
| M5 推荐算法 | 演示完成 | 离线 CF Mock、在线启发式推荐、冷启动、理由和负反馈 |
| M6 联调与视觉验收 | 基本完成 | API 适配、素材目录、Hero/头像、路由/交互测试已复核；前端测试依赖仍由外部 `jsdom` 提供，尚未项目化 |
| M7 生产化与论文指标 | 待开始 | 真实上传、缓存、压测、离线指标、部署和安全加固 |

---

## 🎓 15. 演示方案

### 15.1 在线演示

1. `cd foodmap-server; mvn spring-boot:run`
2. 打开 `http://localhost:8080`
3. 用 `user1` 展示川菜/辣味偏好，用 `user2` 展示清淡偏好，用 `user3` 展示甜品/咖啡，用 `user4` 展示低价快餐
4. 在首页标记“不感兴趣”，在餐厅详情收藏、打卡并从写点评入口发布内容，再到个人中心查看记录；返回首页观察推荐变化
5. 用 `merchant1` 展示餐厅/菜品维护和点评回复，用 `admin` 展示内容与商家入驻审核
6. 用 `admin` 在 `/admin/announcements` 保存草稿并发布公告；回到用户端通过顶部铃铛和 `/announcements` 查看详情与站内跳转，再下架或归档并验证其不再公开

### 15.2 离线演示

直接打开 `foodmap-web/index.html`。前端使用内置 Mock，不依赖 Maven 或数据库；刷新页面会重置内存状态。进入 `foodmap-web` 并设置 `NODE_PATH` 指向可用的 `jsdom` 后，可运行两份 smoke 脚本进行自动化验收。

---

## ⚠️ 16. 风险与对策

| 风险 | 当前影响 | 对策 |
| --- | --- | --- |
| JSON 单行状态扩展性有限 | 并发写入和复杂查询成本上升 | 保留领域边界，后续迁移关系表 |
| 在线推荐不是完整 CF | 论文指标不能直接代表在线服务 | 固定数据集，统一离线/在线特征后再评估 |
| bootstrap 暴露全量快照 | 本地演示存在隐私风险 | 生产拆分公开目录与用户私有状态 |
| 资料更新整体替换 profile | 基本资料的部分更新可能覆盖已有偏好 | 使用服务端合并 DTO 和字段级校验 |
| 商家编辑字段未锁定 | 直接 API 请求可能改写 `merchantId/restaurantId` | 只允许白名单字段，并在更新后再次校验归属 |
| 真实图片上传缺失 | 内容社区只能演示素材或数量 | 增加对象存储、校验、缩略图和权限 |
| 无缓存/限流/压测 | 大规模访问性能未知 | 增加 Redis、指标、压测和降级策略 |
| 公告没有已读状态 | 铃铛圆点只能表示存在有效公告，不能区分用户是否看过 | 后续按用户记录阅读游标或公告已读时间 |

---

## 📈 17. 后续演进

按优先级建议：

1. 先修复公开 bootstrap 的数据隔离、访问令牌撤销和统一公开状态过滤
2. 把点评/攻略图片从模拟字段升级为受控上传和本地/对象存储
3. 将 `app_state` 拆分为关系表，加入分页、查询索引和并发写入控制
4. 为在线推荐补充持久化行为流水、ItemCF 相似矩阵、缓存失效和定时计算
5. 为公告补充按用户记录的已读状态、定时发布任务和更完整的内容校验
6. 固定论文数据集，产出热门、ItemCF、混合推荐的离线指标和可复现实验脚本
7. 最后再评估 Vite/TypeScript、OpenAPI、Docker、Redis、对象存储和生产部署

---

## 📚 18. 修订记录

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
- `app.js` 实现 hash 路由和角色守卫
- `store.js` 使用 Vue 响应式状态；在线由 `api.js` hydrate，离线使用 `data.js`
- `components.js` 绑定本地餐厅、菜品、攻略和头像素材；缺图时保留渐变/Emoji 兜底
- `css/app.css` 集中管理主题变量、卡片、表格、抽屉、弹窗、断点和无障碍样式

### A.2 离线数据与测试

离线 `data.js` 与后端 seed 的基础规模均为 106 用户、50 餐厅、201 菜品、332 点评、18 攻略和 2387 条行为（对齐 §12 的 100 用户 / 50 餐厅 / 200 菜品 / 1000+ 行为下限）：100 名普通用户按 4 个口味簇各 25 人生成（`food1`～`food96`，演示号 `user1`～`user4`），另有零行为的冷启动演示号 `newfood`、4 个商家账号和 1 名管理员；点评含 6 条待审核、3 条已驳回样本，餐厅含停业（r13）与待审核（r14）样本。公告初始化提供 5 条公告，其中 4 条已发布、1 条为草稿。`data.js` 中的 `r15`～`r50` 及其菜品由构建脚本从素材 catalog 注入（与后端迁移保持一致）；后端启动时 catalog 仍会 upsert 合并进 H2 状态，干净状态总量为 50 家餐厅、201 道菜，公开餐厅列表过滤后为 48 家。素材 catalog 提供 50 个餐厅图片映射、201 个菜品图片映射和 18 个攻略封面映射，全部为 VCG 800px 预览图且全局不重复（见 `ATTRIBUTION.md`）。

`smoke-test.js` 覆盖游客、商家、管理员、公告中心和越权路由；`smoke-interactions.js` 覆盖冷启动、推荐变化、负反馈、点赞、审核、公告过滤与管理、降级、越权、入驻以及响应式/键盘资源。两者都依赖外部 `jsdom`，不能替代后端接口与 RBAC 集成测试。

### A.3 已知前端缺口

个人中心的浏览历史状态尚未有对应 tab；公告铃铛没有用户级已读状态；在线攻略浏览量未回写后端；点评图片字段是模拟数量，虽然头像编辑使用本地 Data URL，也没有独立上传接口。在线资料更新还要求客户端发送完整 `profile`，否则服务端整体替换会丢字段。新增任一路由或交互后，必须同步修改 `smoke-test.js`、`smoke-interactions.js` 和本 spec 的第 6、13 节。

---

## 🔗 附录 B. 事实来源索引

| 主题 | 当前事实来源 |
| --- | --- |
| 启动、账号、目录和测试 | [`README.md`](./README.md) |
| 前端路由 | [`foodmap-web/js/app.js`](./foodmap-web/js/app.js) |
| 前端状态与在线适配 | [`foodmap-web/js/store.js`](./foodmap-web/js/store.js)、[`foodmap-web/js/api.js`](./foodmap-web/js/api.js) |
| 离线推荐 | [`foodmap-web/js/recommend.js`](./foodmap-web/js/recommend.js) |
| 后端端点 | [`foodmap-server/src/main/java/com/foodmap/api`](./foodmap-server/src/main/java/com/foodmap/api) |
| 认证和权限 | [`foodmap-server/src/main/java/com/foodmap/security`](./foodmap-server/src/main/java/com/foodmap/security) |
| 状态与素材迁移 | [`StateStore.java`](./foodmap-server/src/main/java/com/foodmap/state/StateStore.java)、[`catalog.json`](./foodmap-web/assets/food/catalog.json) |
| 后端验收 | [`ApiIntegrationTest.java`](./foodmap-server/src/test/java/com/foodmap/ApiIntegrationTest.java) |
