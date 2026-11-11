# FoodMap 后端

Spring Boot 3 + Spring Security/JWT + H2 持久化后端，提供公开探店与推荐、用户互动、商家内容维护、管理员审核和公告管理接口，并同源托管 `../foodmap-web` 静态前端。

## 🔧 运行

```powershell
mvn spring-boot:run
```

访问 `http://localhost:8080`。演示账号密码均为 `123456`：

- 用户：`user1`、`user2`、`user3`、`user4`
- 冷启动用户：`newfood`
- 商家：`merchant1`、`merchant2`、`merchant3`、`merchant4`
- 管理员：`admin`

从本目录启动时，数据保存在项目根目录的 `foodmap-data/foodmap.mv.db`。首次启动自动加载 `seed.json`，再合并食品素材映射；密码单独以 BCrypt 保存，已有密码不会在重启时重置。种子基线为 106 个账号、4 个商家主体、50 家餐厅（48 家公开）、201 道菜、332 条点评、18 篇攻略、2387 条行为和 5 条公告。

`StateStore` 在副本执行修改，单条数据库更新成功后才发布内存状态。异常不污染内存；catalog 仅补齐缺失实体并同步素材字段，保留已有名称、归属、上下架状态和合法坐标。

初始化接口按身份返回数据。公开列表、详情和搜索统一过滤；商家维护只允许业务字段，锁定归属与 ID，编辑和恢复上架均重新待审核。用户偏好按字段合并，省略字段保留。JWT 使用当前服务端账号状态和角色，禁用期间访问与刷新均被拒绝。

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

`BackendAccessTest` 验证身份隔离、越权、资料合并、当前角色与禁用令牌；`StateStoreReliabilityTest` 验证失败回滚、读写对象隔离、重启保留编辑。测试使用隔离内存库。公告测试自行发布有效数据，不依赖种子公告的固定有效期。

在仓库根目录运行 `powershell -File scripts/verify.ps1` 可同时执行前端测试及 `mvn clean verify`。生成的 JAR 只打包运行资源；从本目录用 `java -jar target/foodmap-server-1.0.0.jar` 启动。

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

未认证返回 `401`，已认证越权返回 `403`，无效 JSON/输入类型返回 `400`。`GET /api/public/bootstrap` 的 `__CURRENT_USER_ID` 标识当前用户；商家累计打卡通过 `MERCHANT_STATS.checkinCount` 返回聚合数。

当前边界：单行 JSON 适合演示规模，注册写入业务快照与凭据仍为两步；密码修改不主动撤销未过期访问令牌；重新启用账号后旧访问令牌可能恢复；无生产限流与上传。上线前需单独完成这些能力及密钥、H2 控制台配置。

公告接口：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/announcements` | 获取当前有效公告 |
| `POST` | `/api/admin/announcements` | 新建公告；未传 `status` 时默认保存为草稿 |
| `PUT` | `/api/admin/announcements/{id}` | 编辑公告 |
| `PUT` | `/api/admin/announcements/{id}/status` | 切换草稿、发布或归档状态 |
| `DELETE` | `/api/admin/announcements/{id}` | 归档公告 |
