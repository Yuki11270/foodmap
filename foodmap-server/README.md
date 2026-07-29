# FoodMap 后端

Spring Boot 3 + Spring Security/JWT + H2 持久化后端，直接托管 `../foodmap-web` 原型，因此页面 DOM 与 CSS 保持原样。

## 运行

```powershell
mvn spring-boot:run
```

访问 `http://localhost:8080`。演示账号密码均为 `123456`：

- 用户：`user1`、`user2`、`user3`、`user4`
- 商家：`merchant1`、`merchant2`
- 管理员：`admin`

数据保存在项目根目录的 `foodmap-data/foodmap.mv.db`。首次启动自动加载与前端一致的 `seed.json`，密码单独以 BCrypt 保存。

## 验证

```powershell
mvn test
```

测试覆盖公开目录、推荐、登录、JWT、RBAC、匿名写入拦截和优惠限领。

## 主要接口

接口统一使用 `{ code, message, data, requestId }` 响应。公开接口包括餐厅、菜品、攻略、优惠、搜索和推荐；登录后支持收藏、点赞、打卡、行为、发布、领取与推荐反馈；商家与管理员接口均执行后端角色和资源归属校验。
