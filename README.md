# FoodMap · 美食探店与个性化推荐系统

基于 **Spring Boot 3 + Vue 3** 的美食探店平台：支持餐厅、菜品、攻略与公告浏览，提供搜索、收藏、点赞、打卡、点评等互动，以及由用户偏好画像和实时行为信号驱动的个性化推荐；同时包含商家经营后台和管理员后台。

> 当前实现基线与需求规格见 [`food-discovery-recommendation-spec 1.2.md`](./food-discovery-recommendation-spec%201.2.md)（正文版本 v1.5）。

## 📋 功能特性

- **探店浏览**：餐厅列表与详情、菜品详情、探店攻略和关键词搜索
- **个性化推荐**：在线 UserCF + ItemCF，结合口味 / 预算 / 商圈画像、热门、距离与新鲜度；实时行为使模型缓存失效，推荐理由不暴露其他用户身份
- **公告中心**：顶部铃铛展示最近 3 条有效公告；公告中心支持新店、新品、主题活动、服务通知四类筛选、详情弹窗和站内跳转
- **用户体系**：注册 / 登录（JWT + 持久化会话）、刷新令牌单次轮换、当前 / 全设备退出、改密及禁用即时撤销；注册业务状态、凭据、会话同事务提交
- **真实图片**：头像、点评、攻略、餐厅与菜品上传 JPEG/PNG；解码校验、重新编码、存储配额和按内容公开状态授权读取
- **商家后台**：经营总览、餐厅维护、菜品维护、点评回复和商家入驻申请
- **管理后台**：用户与标签管理、内容和入驻审核、公告草稿 / 发布 / 下架 / 归档、操作审计
- **权限控制**：游客、用户、商家、管理员四级角色（RBAC），后端统一鉴权与资源归属校验
- **可靠保存**：在线操作等待服务器确认，失败保留表单；资料按字段合并；重启保留商家编辑和上下架状态

HTTP 模式始终使用真实服务：加载失败显示重试入口，不切换为演示数据。初始化数据按身份隔离，游客只获得公开目录和作者公开资料，登录用户只获得自己的互动与申请，商家获得自己的经营数据，管理员获得管理数据。商家新增、编辑和重新上架均进入待审核，停业/下架可立即执行。

公告公开列表只展示已发布、已到发布时间且尚未过期的数据，并按置顶优先、发布时间倒序排列。铃铛圆点表示当前存在有效公告，不记录已读 / 未读状态。公告管理接口仅允许管理员调用。

## ⚙️ 技术栈

| 模块 | 说明 |
| --- | --- |
| `foodmap-web` | Vue 3（本地全局构建，免打包）+ 原生 CSS，自实现 hash 路由；HTTP 环境走真实 API，`file://` 打开时自动降级为内置 Mock 数据 |
| `foodmap-server` | Spring Boot 3.3 + Spring Security（JWT）+ Spring JDBC + H2（MySQL 模式，文件持久化） |
| 数据 | 首次启动自动加载与前端一致的 `seed.json` 种子数据，图片素材与映射由 `assets/food/catalog.json` 统一维护 |

## 📦 项目结构

```text
foodmap/
├── foodmap-web/                 # 前端（静态站点，无构建步骤）
│   ├── index.html
│   ├── css/app.css              # 全站唯一样式文件（:root 主题变量）
│   ├── js/                      # store / 路由 / 组件 / 页面 / 管理后台
│   ├── assets/food/             # 本地图片素材 + catalog.json 映射
│   └── vendor/                  # vue.global.prod.js
├── foodmap-server/              # 后端（Spring Boot）
│   ├── src/main/java/com/foodmap/
│   │   ├── api/                 # REST 控制器、统一响应、推荐服务
│   │   ├── security/            # JWT 签发校验、Spring Security 配置
│   │   ├── domain/              # 领域服务
│   │   ├── recommendation/      # 在线和评估共用 CF 模型、评估 CLI
│   │   └── state/               # H2 状态存储与目录/图片迁移
│   ├── src/main/resources/      # application.yml、schema.sql、seed.json
│   └── scripts/                 # 种子导出、素材抓取等辅助脚本
├── foodmap-data/                # H2 数据库与 uploads 图片（运行时生成，不入库）
├── evaluation/                 # 时间切分评估脚本、方法及 JSON/CSV/Markdown 结果
└── food-discovery-recommendation-spec 1.2.md   # 需求规格说明书
```

## 🔧 快速开始

### 环境要求

- JDK 17+
- Maven 3.9+（仅后端需要，前端免构建）
- Node.js 24.15+（仅自动化前端测试需要，推荐 Node 24 LTS）

### 启动

```bash
cd foodmap-server
mvn spring-boot:run
```

打开 <http://localhost:8080> 即可访问（后端通过 Maven resources 将 `foodmap-web` 打入 classpath 直接托管前端）。

演示账号（密码均为 `123456`）：

| 角色 | 账号 |
| --- | --- |
| 用户 | `user1`、`user2`、`user3`、`user4` |
| 冷启动演示号（零行为） | `newfood` |
| 商家 | `merchant1`、`merchant2`、`merchant3`、`merchant4` |
| 管理员 | `admin` |

种子数据规模（对齐 Spec §12 的推荐演示要求）：106 个账号（100 名分属 4 个口味簇的普通用户 + 冷启动演示号 + 4 个商家 + 管理员，生成用户可用 `food1`～`food96` 登录）、50 家餐厅（10 个菜系 × 5 家、5 个商圈 × 10 家，含停业与待审核样本）、201 道菜品、332 条点评（含待审核与已驳回样本）、18 篇攻略、约 2400 条用户行为。除演示号外，冷启动策略可先用 `newfood` 登录验证。

从 `foodmap-server` 启动时，数据持久化在项目根目录 `foodmap-data/foodmap.mv.db`。重置演示数据前先停止服务、备份该目录，再移走原数据目录并重启。H2 控制台：<http://localhost:8080/h2-console>。

种子内的 4 条已发布公告有固定有效期；超过有效期时公告列表为空是正常行为。可用管理员在公告管理页发布当前公告进行演示。素材迁移只补齐缺失实体并同步图片映射，不覆盖已有业务编辑。

### 运行测试

```bash
cd foodmap-server
mvn test
```

集成测试覆盖公开目录、公告公开查询与后台权限、推荐策略、登录与 JWT、RBAC 越权拦截、匿名写入拦截、已删除接口与状态回归、旧 H2 状态迁移，以及推荐评分与图片目录的一致性。

若当前 Windows 工作区因 `target/surefire-reports` 报告文件拒绝写入而错误汇总为 0，可在 PowerShell 中运行 `mvn --% -Dsurefire.useFile=false test`，并以控制台测试汇总为准。

前端测试位于 `foodmap-web/`，`jsdom` 是固定版本的开发依赖，不影响浏览器运行与免构建部署：

```powershell
cd foodmap-web
npm ci --ignore-scripts
npm test
```

三组检查覆盖离线路由、离线交互和 HTTP 模式（失败保存、真实上传请求、私图预览、退出失败、全设备退出、会话切换和数据隔离）。后端另覆盖文件内容/尺寸/配额、公开引用权限、并发注册/刷新、改密与禁用撤销、跨表故障回滚，以及共享 CF 的数学结果和评估防泄漏。后端测试使用内存 H2 和临时图片目录。

在仓库根目录一键验证并生成可运行 JAR：

```powershell
powershell -File scripts/verify.ps1
```

JAR 位于 `foodmap-server/target/foodmap-server-1.0.0.jar`；在 `foodmap-server` 目录运行 `java -jar target/foodmap-server-1.0.0.jar`。打包只包含浏览器运行资源，不包含测试脚本、npm 依赖或临时图片文件。一键脚本也运行推荐评估；GitHub Actions 在推送和 PR 时执行前后端检查、在 Linux 重现并比对指标报告，保存 JAR 和报告。

## 🌐 主要接口

响应统一为 `{ code, message, data, requestId }` 结构：

- **公开**：餐厅 / 菜品 / 攻略 / 公告 / 搜索 / 推荐、`/api/public/bootstrap`
- **登录用户**：收藏、点赞、打卡、行为上报、内容发布、推荐反馈（不感兴趣）、个人资料与偏好
- **商家**：所属餐厅与菜品维护、所属餐厅点评回复
- **管理员**：公告管理、内容与入驻审核、用户与标签管理、审计查询

`GET /api/public/bootstrap` 保持集合字段形状，按当前认证身份过滤。`__CURRENT_USER_ID` 表示当前用户；`MERCHANT_STATS.checkinCount` 是当前商家所属餐厅的打卡总数，不暴露顾客的个人互动数据。列表、详情、搜索采用相同公开规则。未登录写入返回 `401`，已登录越权返回 `403`。

公告相关接口：

- `GET /api/announcements`：获取当前有效公告
- `POST /api/admin/announcements`：新建草稿或已发布公告；未传 `status` 时默认保存为草稿
- `PUT /api/admin/announcements/{id}`：编辑公告
- `PUT /api/admin/announcements/{id}/status`：切换草稿、发布或归档状态
- `DELETE /api/admin/announcements/{id}`：归档公告

## 图片与账号安全

在发布中心选择图片后提交点评/攻略；攻略第一张图片作为封面。个人资料可更换头像，商家编辑弹窗可更换餐厅/菜品图片，管理员审核页可展开完整正文和图片。每篇最多 9 张，每张不超过 5 MiB、1600 万像素，仅接受真实 JPEG/PNG；服务端重新编码去除附带内容。每个账号最多 100 张、100 MiB。超过 24 小时未被任何内容引用的图片，在该账号下一次上传时回收；已绑定的待审核图片保留。

- `POST /api/uploads`：带 Bearer 的 multipart 请求，字段名 `file`；返回 `{id,url,mimeType,width,height,size}`。
- `GET /api/uploads/{id}`：头像或公开内容引用可匿名查看；未绑定/待审核内容仅作者和管理员可见，商家还可查看所属餐厅的已通过点评图片。
- `DELETE /api/uploads/{id}`：上传者或管理员删除未引用图片；仍被引用返回 `409`。不可见图片统一 `404`。

点评和攻略写入 `imageUrls`，`images` 由后端派生；头像使用 `avatar`，餐厅/菜品使用 `image`，攻略封面使用 `coverImage`。字段只接受合法站内上传地址或内置素材，不能使用任意远程 URL。图片存储在 `foodmap-data/uploads`；通过 `FOODMAP_UPLOAD_DIRECTORY` 可改变目录。

导航栏“退出登录”调用 `POST /api/auth/logout` 撤销当前会话；个人中心 → 账号安全 → 管理账号安全 → “退出所有设备”调用 `POST /api/auth/logout-all`。修改密码与禁用账号立即撤销该用户全部会话，重新启用及服务重启不会恢复旧令牌。旧版无 `sid` 的 JWT 需要重新登录。网络失败时退出操作保留身份并提示重试。

## 可复现推荐评估

从根目录执行 `powershell -ExecutionPolicy Bypass -File evaluation/run.ps1`，生成 [`evaluation/reports/RESULTS.md`](evaluation/reports/RESULTS.md)、JSON 和 CSV。在线与评估使用同一 Java `CollaborativeEngine`；报告比较热门、UserCF、ItemCF、混合策略的 Precision@10、Recall@10、HitRate@10、NDCG@10、Coverage 和类别多样性。

数据为仓库内 2387 条**合成演示行为**，全局时间约 80/20 划分，固定 cutoff、训练已见项屏蔽、完整候选排序；不使用测试期间行为或最终收藏/评分计数训练。当前快照的混合餐厅 Recall@10 为 0.6911、NDCG@10 为 0.4004，UserCF 的 NDCG@10 为 0.4472；混合策略并非所有指标最优。详细数据排除、参数、静态画像假设和局限见 [`evaluation/README.md`](evaluation/README.md)。这些结果用于验证实现和撰写方法分析，不能当作真实用户效果。

## 📌 说明

- JWT 密钥可通过环境变量 `FOODMAP_JWT_SECRET` 覆盖，令牌默认有效期 2 小时
- 前端亦可脱离后端独立预览：直接用浏览器打开 `foodmap-web/index.html`，自动使用内置 Mock 数据
- 当前页面、接口、数据和已知边界以 spec 为唯一事实来源；功能变更时应同步更新代码测试、README 与 spec
- 在线推荐模型及评估方法版本见 `evaluation/README.md`；`file://` 使用独立的前端 Mock，只作离线预览
- JWT 默认密钥、演示账号和 H2 控制台是本地演示配置；公开部署需配置独立密钥并关闭演示入口

## 备份与回退

本轮改造前的代码备份为 [`codex/backup-before-rebuild-20261111`](https://github.com/Yuki11270/foodmap/tree/codex/backup-before-rebuild-20261111)，对应提交 `80bc2eae8a07b5143273dc7036677f753eedb49f`。要查看旧版可创建独立检出，保留当前修改：

```powershell
git fetch origin
git worktree add ../foodmap-before-rebuild origin/codex/backup-before-rebuild-20261111
```

GitHub 代码备份不包含本地 H2 运行数据、上传图片、论文临时文件或凭据。需要恢复业务数据时使用停止服务后保存的整个 `foodmap-data` 副本；代码回退不会自动回滚数据库内容。上传目录自定义时也需一起备份。本版本增加 `auth_sessions` 和 `user_credentials.username_key` 唯一索引，启动时幂等升级并保留已有 BCrypt 密码；旧刷新令牌失效。注册遗留的非种子孤立用户不会被赋予默认密码。切回旧版应同时恢复升级前的数据备份，避免把新格式数据交给旧代码。

方案依据：公开身份使用 [Spring Security Authentication](https://docs.spring.io/spring-security/reference/servlet/authentication/architecture.html)，业务写入使用 [OWASP 字段白名单建议](https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html)。测试复用 MIT 许可的 [jsdom](https://github.com/jsdom/jsdom)，仅在开发时安装，可独立移除。

跨表原子性使用 [Spring TransactionTemplate](https://docs.spring.io/spring-framework/reference/data-access/transaction/programmatic.html)，图片校验参考 [OWASP File Upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)，会话撤销参考 [OWASP JWT](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html)。本轮上传、事务和协同计算复用已有 Java/Spring 能力，没有新增运行依赖。
