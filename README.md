# FoodMap · 美食探店与个性化推荐系统

基于 **Spring Boot 3 + Vue 3** 的美食探店平台：支持餐厅、菜品、攻略与公告浏览，提供搜索、收藏、点赞、打卡、点评等互动，以及由用户偏好画像和实时行为信号驱动的个性化推荐；同时包含商家经营后台和管理员后台。

> 当前实现基线与需求规格见 [`food-discovery-recommendation-spec 1.2.md`](./food-discovery-recommendation-spec%201.2.md)（正文版本 v1.3.1）。

## 📋 功能特性

- **探店浏览**：餐厅列表与详情、菜品详情、探店攻略和关键词搜索
- **个性化推荐**：基于注册时的口味 / 菜系 / 价位 / 商圈偏好生成画像，结合收藏、点赞、打卡、浏览、评分、不感兴趣等行为信号实时调整推荐结果，推荐理由可视化（如「评分 4.8，近期口碑不错」）
- **公告中心**：顶部铃铛展示最近 3 条有效公告；公告中心支持新店、新品、主题活动、服务通知四类筛选、详情弹窗和站内跳转
- **用户体系**：注册 / 登录（JWT）、个人中心、偏好设置与内容发布
- **商家后台**：经营总览、餐厅维护、菜品维护、点评回复和商家入驻申请
- **管理后台**：用户与标签管理、内容和入驻审核、公告草稿 / 发布 / 下架 / 归档、操作审计
- **权限控制**：游客、用户、商家、管理员四级角色（RBAC），后端统一鉴权与资源归属校验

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

数据持久化在项目根目录 `foodmap-data/foodmap.mv.db`，删除该目录后重启即可重置为种子数据。H2 控制台：<http://localhost:8080/h2-console>。

### 运行测试

```bash
cd foodmap-server
mvn test
```

集成测试覆盖公开目录、公告公开查询与后台权限、推荐策略、登录与 JWT、RBAC 越权拦截、匿名写入拦截、已删除接口与状态回归、旧 H2 状态迁移，以及推荐评分与图片目录的一致性。

若当前 Windows 工作区因 `target/surefire-reports` 报告文件拒绝写入而错误汇总为 0，可在 PowerShell 中运行 `mvn --% -Dsurefire.useFile=false test`，并以控制台测试汇总为准。

前端路由与交互测试位于 `foodmap-web/`，需要调用方提供 `jsdom` 并通过 `NODE_PATH` 指向对应的 `node_modules`：

```powershell
cd foodmap-web
node smoke-test.js
node smoke-interactions.js
```

## 🌐 主要接口

响应统一为 `{ code, message, data, requestId }` 结构：

- **公开**：餐厅 / 菜品 / 攻略 / 公告 / 搜索 / 推荐、`/api/public/bootstrap`
- **登录用户**：收藏、点赞、打卡、行为上报、内容发布、推荐反馈（不感兴趣）、个人资料与偏好
- **商家**：所属餐厅与菜品维护、所属餐厅点评回复
- **管理员**：公告管理、内容与入驻审核、用户与标签管理、审计查询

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
