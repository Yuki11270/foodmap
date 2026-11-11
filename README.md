# FoodMap · 美食探店与个性化推荐系统

基于 **Spring Boot 3 + Vue 3** 的美食探店平台：支持餐厅、菜品、攻略与公告浏览，提供搜索、收藏、点赞、打卡、点评等互动，以及由用户偏好画像和实时行为信号驱动的个性化推荐；同时包含商家经营后台和管理员后台。

> 当前实现基线与需求规格见 [`food-discovery-recommendation-spec 1.2.md`](./food-discovery-recommendation-spec%201.2.md)（正文版本 v1.4）。

## 📋 功能特性

- **探店浏览**：餐厅列表与详情、菜品详情、探店攻略和关键词搜索
- **个性化推荐**：基于注册时的口味 / 菜系 / 价位 / 商圈偏好生成画像，结合收藏、点赞、打卡、浏览、评分、不感兴趣等行为信号实时调整推荐结果，推荐理由可视化（如「评分 4.8，近期口碑不错」）
- **公告中心**：顶部铃铛展示最近 3 条有效公告；公告中心支持新店、新品、主题活动、服务通知四类筛选、详情弹窗和站内跳转
- **用户体系**：注册 / 登录（JWT）、个人中心、偏好设置与内容发布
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
│   │   └── state/               # H2 状态存储与目录/图片迁移
│   ├── src/main/resources/      # application.yml、schema.sql、seed.json
│   └── scripts/                 # 种子导出、素材抓取等辅助脚本
├── foodmap-data/                # H2 数据库文件（运行时生成，不入库）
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

三组检查覆盖离线路由、离线交互和 HTTP 模式（失败保存、会话切换、数据隔离与恢复）。后端另覆盖商家越权、字段合并、禁用令牌、公开内容过滤和写入/重启一致性。所有后端测试使用内存 H2。

在仓库根目录一键验证并生成可运行 JAR：

```powershell
powershell -File scripts/verify.ps1
```

JAR 位于 `foodmap-server/target/foodmap-server-1.0.0.jar`；在 `foodmap-server` 目录运行 `java -jar target/foodmap-server-1.0.0.jar`。打包只包含浏览器运行资源，不包含测试脚本、npm 依赖或临时图片文件。GitHub Actions 在推送和 PR 时执行同样的前后端检查并保存 JAR。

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

## 📌 说明

- JWT 密钥可通过环境变量 `FOODMAP_JWT_SECRET` 覆盖，令牌默认有效期 2 小时
- 前端亦可脱离后端独立预览：直接用浏览器打开 `foodmap-web/index.html`，自动使用内置 Mock 数据
- 当前页面、接口、数据和已知边界以 spec 为唯一事实来源；功能变更时应同步更新代码测试、README 与 spec
- 当前在线推荐为画像与行为的启发式排序（`content-behavior-v1`），离线演示包含 CF；尚未完成在线协同过滤和论文指标评估
- JWT 默认密钥、演示账号和 H2 控制台仍是本地演示配置；密码修改撤销刷新令牌，已有访问令牌到期前仍有效，禁用账号则立即拒绝认证

## 备份与回退

本轮改造前的代码备份为 [`codex/backup-before-rebuild-20261111`](https://github.com/Yuki11270/foodmap/tree/codex/backup-before-rebuild-20261111)，对应提交 `80bc2eae8a07b5143273dc7036677f753eedb49f`。要查看旧版可创建独立检出，保留当前修改：

```powershell
git fetch origin
git worktree add ../foodmap-before-rebuild origin/codex/backup-before-rebuild-20261111
```

GitHub 代码备份不包含本地 H2 运行数据、论文临时文件或凭据。需要恢复业务数据时使用停止服务后保存的 `foodmap-data` 副本；代码回退不会自动回滚数据库内容。本轮没有修改 SQL 表结构。

方案依据：公开身份使用 [Spring Security Authentication](https://docs.spring.io/spring-security/reference/servlet/authentication/architecture.html)，业务写入使用 [OWASP 字段白名单建议](https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html)。测试复用 MIT 许可的 [jsdom](https://github.com/jsdom/jsdom)，仅在开发时安装，可独立移除。
