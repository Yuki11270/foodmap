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

`StateStore` 用 `TransactionTemplate` 将业务回调中的 JDBC 写入和状态 JSON 写入纳入同一事务，提交后才发布内存状态；同步锁覆盖提交，拒绝嵌套 mutate 与外层事务。注册用户、BCrypt 凭据和首个会话一起提交，失败全部回滚。catalog 补齐缺失实体并同步内置素材，保留上传图片和已有业务编辑。

初始化接口按身份返回数据。公开列表、详情和搜索统一过滤；商家维护只允许业务字段，锁定归属与 ID，编辑和恢复上架均重新待审核。用户偏好按字段合并，省略字段保留。JWT 包含持久化会话 `sid`，每次认证检查当前角色、账号状态和会话是否有效；退出/改密/禁用后立即失效，重启与重新启用不会复活旧令牌。刷新令牌单次轮换，多个同时刷新请求只有一个成功。

SQL 包含 `app_state`、`user_credentials` 和 `auth_sessions`。启动幂等增加用户名标准化唯一索引和会话表，保留既有密码，清理旧刷新令牌。仅 seed.json 中 ID 和用户名同时匹配的演示账号可补初始密码；旧版失败注册残留不会获得默认密码。无 sid 的旧 JWT 必须重新登录。

图片存放于 `../foodmap-data/uploads`，可用 `FOODMAP_UPLOAD_DIRECTORY` 指定绝对路径。上传使用 multipart `file`，JPEG/PNG 每张≤5 MiB且≤1600万像素，解码后重新编码，每用户≤100张/100 MiB。`MEDIA`元数据在状态JSON中，未引用图片超过24小时于本人下次上传时回收；文件不经静态目录直接公开。备份应停止服务后一起保存数据库和上传目录。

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

`BackendAccessTest` 验证身份隔离、越权、资料合并；`AuthLifecycleTest` 验证会话撤销、并发注册/刷新、跨表故障回滚、旧库升级和禁用后重启不复活；`StateStoreReliabilityTest` 验证失败回滚、读写隔离和重启保留编辑。`MediaIntegrationTest` 使用临时目录测试真实图片解码、权限/绑定/删除、配额、坏文件和过期回收。`CollaborativeEngineTest` 验证共享CF、时间切分和指标。全部使用隔离内存库或纯模型，不读取运行数据库。

在仓库根目录运行 `powershell -File scripts/verify.ps1` 可同时执行前端测试、`mvn clean verify` 和推荐评估。生成的 JAR 只打包运行资源；从本目录用 `java -jar target/foodmap-server-1.0.0.jar` 启动。CI 另比较重新生成报告与仓库结果的一致性。

若 Windows 工作区因 `target/surefire-reports` 报告文件拒绝写入而错误汇总，可在 PowerShell 中运行：

```powershell
mvn --% -Dsurefire.useFile=false test
```

## 🌐 主要接口

接口统一使用 `{ code, message, data, requestId }` 响应：

- **公开**：`/api/public/bootstrap`、餐厅、菜品、攻略、公告、搜索和推荐查询
- **认证**：注册、登录和单次刷新令牌；Bearer认证的`POST /api/auth/logout`与`POST /api/auth/logout-all`
- **登录用户**：资料与密码、收藏、点赞、打卡、行为上报、点评/攻略发布、推荐反馈和商家入驻申请
- **商家**：所属餐厅与菜品维护、所属餐厅点评回复
- **管理员**：公告管理、内容与入驻审核、用户状态、标签和审计信息

未认证返回 `401`，已认证越权返回 `403`，无效 JSON/输入类型返回 `400`。`GET /api/public/bootstrap` 的 `__CURRENT_USER_ID` 标识当前用户；商家累计打卡通过 `MERCHANT_STATS.checkinCount` 返回聚合数。

上传接口：`POST /api/uploads`返回`{id,url,mimeType,width,height,size}`，`GET /api/uploads/{id}`按公开引用、作者、管理员或所属商家权限返回二进制，`DELETE`仅删除未引用媒体。图片不存在或无可见权限返回404，引用中删除或配额冲突返回409，超过体积返回413。前端以带Bearer的fetch读取私图，ObjectURL会在会话切换和卸载时释放。

在线`RecommendationService`与离线评估共用`recommendation/CollaborativeEngine`，模型随快照SHA256变化或60秒TTL失效。餐厅和菜品使用真实UserCF/ItemCF及画像混合；少于3条有效行为属于冷启动。根目录运行`powershell -File evaluation/run.ps1`生成四种方法、六项指标的固定时间切分报告；方法和合成数据限制见[评估说明](../evaluation/README.md)。

部署边界：H2单行JSON与进程锁适用于单实例本地演示；没有多实例并发控制或生产限流。正式部署需独立密钥、数据库/图片备份策略、TLS及关闭H2控制台与演示账号。

公告接口：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/announcements` | 获取当前有效公告 |
| `POST` | `/api/admin/announcements` | 新建公告；未传 `status` 时默认保存为草稿 |
| `PUT` | `/api/admin/announcements/{id}` | 编辑公告 |
| `PUT` | `/api/admin/announcements/{id}/status` | 切换草稿、发布或归档状态 |
| `DELETE` | `/api/admin/announcements/{id}` | 归档公告 |
