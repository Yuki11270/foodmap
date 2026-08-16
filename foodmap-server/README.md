# FoodMap 后端

Spring Boot 3 + Spring Security/JWT + H2 持久化后端，提供公开探店与推荐、用户互动、商家内容维护、管理员审核和公告管理接口，并同源托管 `../foodmap-web` 静态前端。

## 🔧 运行

```powershell
mvn spring-boot:run
```

访问 `http://localhost:8080`。演示账号密码均为 `123456`：

- 用户：`user1`、`user2`、`user3`、`user4`
- 商家：`merchant1`、`merchant2`
- 管理员：`admin`

数据保存在项目根目录的 `foodmap-data/foodmap.mv.db`。首次启动自动加载 `seed.json`，再初始化公告并合并 `../foodmap-web/assets/food/catalog.json` 的食品素材映射；密码单独以 BCrypt 保存。

## 📋 公告模块

- 公开接口只返回已发布、已到发布时间且尚未过期的公告
- 公告按置顶优先、发布时间倒序排列
- 公告类型限定为新店开张、商品上新、主题活动和服务通知
- 管理员可新建、编辑、保存草稿、发布、下架和归档公告
- `/api/admin/**` 由 ADMIN RBAC 保护，普通用户和商家不能调用公告管理接口

## 🧪 验证

```powershell
mvn test
```

测试覆盖公开目录、推荐、登录、JWT、RBAC、匿名写入拦截、公告公开与管理、初始化快照约束、旧 H2 状态迁移，以及已移除接口和输入类型的防回归检查。

若 Windows 工作区因 `target/surefire-reports` 报告文件拒绝写入而错误汇总，可在 PowerShell 中运行：

```powershell
mvn --% -Dsurefire.useFile=false test
```

## 🌐 主要接口

接口统一使用 `{ code, message, data, requestId }` 响应：

- **公开**：`/api/public/bootstrap`、餐厅、菜品、攻略、公告、搜索和推荐查询
- **认证**：注册、登录和刷新令牌
- **登录用户**：资料与密码、收藏、点赞、打卡、行为上报、点评/攻略发布、推荐反馈和商家入驻申请
- **商家**：所属餐厅与菜品维护、所属餐厅点评回复
- **管理员**：公告管理、内容与入驻审核、用户状态、标签和审计信息

公告接口：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/announcements` | 获取当前有效公告 |
| `POST` | `/api/admin/announcements` | 新建公告；未传 `status` 时默认保存为草稿 |
| `PUT` | `/api/admin/announcements/{id}` | 编辑公告 |
| `PUT` | `/api/admin/announcements/{id}/status` | 切换草稿、发布或归档状态 |
| `DELETE` | `/api/admin/announcements/{id}` | 归档公告 |
