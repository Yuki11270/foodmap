# FoodMap · 美食探店与个性化推荐系统

基于 **Spring Boot 3 + Vue 3** 的美食探店平台：餐厅 / 菜品 / 攻略 / 优惠浏览与搜索，收藏、点赞、打卡、点评等互动，以及由用户偏好画像与实时行为信号驱动的个性化推荐引擎；同时提供商家经营后台与管理员后台。

> 完整需求规格见 [`food-discovery-recommendation-spec 1.2.md`](./food-discovery-recommendation-spec%201.2.md)。

## 功能特性

- **探店浏览**：餐厅列表与详情、菜品详情、探店攻略、优惠领取（限领次数校验）、关键词搜索
- **个性化推荐**：基于注册时的口味 / 菜系 / 价位 / 商圈偏好生成画像，结合收藏、点赞、打卡、浏览、评分、不感兴趣等行为信号实时调整推荐结果，推荐理由可视化（如「评分 4.8，近期口碑不错」）
- **用户体系**：注册 / 登录（JWT）、个人中心、偏好设置、发布内容、消息与公告中心
- **商家后台**：经营总览、餐厅维护、菜品维护、点评回复、商家入驻申请
- **管理后台**：用户 / 内容 / 公告 / 优惠审核与管理、操作审计
- **权限控制**：游客、用户、商家、管理员四级角色（RBAC），后端统一鉴权与资源归属校验

## 技术栈

| 模块 | 说明 |
| --- | --- |
| `foodmap-web` | Vue 3（CDN 全局构建，免打包）+ 原生 CSS，自实现 hash 路由；HTTP 环境走真实 API，`file://` 打开时自动降级为内置 Mock 数据 |
| `foodmap-server` | Spring Boot 3.3 + Spring Security（JWT）+ Spring JDBC + H2（MySQL 模式，文件持久化） |
| 数据 | 首次启动自动加载与前端一致的 `seed.json` 种子数据，图片素材与映射由 `assets/food/catalog.json` 统一维护 |

## 项目结构

```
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

## 快速开始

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
| 商家 | `merchant1`、`merchant2` |
| 管理员 | `admin` |

数据持久化在项目根目录 `foodmap-data/foodmap.mv.db`，删除该目录后重启即可重置为种子数据。H2 控制台：<http://localhost:8080/h2-console>。

### 运行测试

```bash
cd foodmap-server
mvn test
```

集成测试覆盖公开目录、推荐策略、登录与 JWT、RBAC 越权拦截、匿名写入拦截、优惠限领，以及推荐评分与图片目录的一致性。

## 主要接口

响应统一为 `{ code, message, data, requestId }` 结构：

- **公开**：餐厅 / 菜品 / 攻略 / 优惠 / 公告 / 搜索 / 推荐、`/api/public/bootstrap`
- **登录用户**：收藏、点赞、打卡、行为上报、内容发布、优惠领取、推荐反馈（不感兴趣）、个人资料与偏好
- **商家 / 管理员**：餐厅与菜品维护、点评回复、公告管理、审核与审计，均执行后端角色与资源归属校验

## 说明

- JWT 密钥可通过环境变量 `FOODMAP_JWT_SECRET` 覆盖，令牌默认有效期 2 小时
- 前端亦可脱离后端独立预览：直接用浏览器打开 `foodmap-web/index.html`，自动使用内置 Mock 数据
