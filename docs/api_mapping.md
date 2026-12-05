# 接口 ↔ service ↔ 页面 对照表

> 本表是前端侧的调用索引，不是接口契约。请求参数、响应字段、错误码一律以 [后端 docs/README.md](https://github.com/RainReam233/intetool-backend/blob/main/docs/README.md) 全量速查表与各 `*_api.md` 为准，本仓库不复制后端文档。
>
> 生成方式：穷举 `src/services/*.js` 中全部请求定义（10 个业务 service，`api.js` 为共享 axios 实例不计），与后端 `app/routes/*.py` 实际注册路由逐条比对，并 grep 全部组件确认每个方法的真实调用方。
> 现存 9 个业务 service、61 个请求定义，与后端 `app/routes/*.py` 注册路由逐条比对，路径与调用方级零失配。
> 只做到「路径 + 方法是否存在 + 有无调用方」级对齐；字段级对齐（入参/出参/分页/错误码）尚未执行。

## 通用约定

| 项 | 约定 |
|---|---|
| baseURL | `src/services/api.js` 取 `process.env.VUE_APP_BASE_API`（`.env` 中为 `/api`），下表 URL 列均省略该前缀 |
| 鉴权 | 请求拦截器自动加 `Authorization: Bearer <token>`，token 取自 cookie `token`，回退 localStorage `authToken` |
| 响应外壳 | 后端统一 `{ code, message, data, trace_id }`（**body 无 status 字段**，HTTP 状态码只走响应行；旧版本文档误写为 status）；2xx 时拦截器返回响应体本身（不是 axios response），组件直接用。后端 2xx 恒 `code:"success"`，非 2xx 一律由拦截器 reject |
| 错误处理 | 集中在 `api.js` 响应拦截器（2026-11-28 Phase 1 重写）：非 2xx 统一压平为结构化 `ApiError`（`httpStatus / code / message / traceId / errorId / fieldErrors`，保留 `.response` 兼容旧写法）后 reject。401 按 code 分流——`Login_Failed`（密码错误）交还调用方提示；`Missing_Token` / `Invalid_Token` 走 `clearSession()`（cookie + localStorage + pinia 一处清齐）+ 派发 `show-login-dialog` + toast；403 透传后端 message，`Account_Disabled` 特例清会话弹框；其余 4xx 默认 toast 后端 message（`Validation_Error` 附 `data.errors[]` 字段错误，挂在 `fieldErrors` 供标红）；5xx 弹框 Error ID（取 `data.error_id`，缺则退显 `trace_id`）；网络错误/超时统一 toast。请求配置带 `silent: true` 可跳过拦截器提示（组件自行处理） |
| 时间字段 | 后端第十八批（2026-11-28，commit `37bcbeb`）起全出口统一为**带 `+00:00` 偏移的 ISO 8601**（库内 naive==UTC），带时区入参归一化为 UTC 存取；不再有 naive ISO 与 RFC 1123。前端一律 `new Date()` 解析后 `toLocaleString` 格式化，**无任何时区兼容 shim**，不做固定格式切片/正则 |
| baseURL 例外 | 无。原先 `bandwidthApi.js` 腾讯云分支走 `/bandwidth-special`、`cdnApi.js` 走 `/cdn-api`，两者都指向 InteTool 之外的内部服务，已于 2026-11-24 移除 |

### 时间契约复验记录（2026-11-28，后端第十八批修复，前端复验通过）

第十七批后前端实测曾发现两个缺陷：① `api_response_pagination` 缺 `mode="json"`，分页列表（`/admin/users`、email 四组）仍 RFC 1123；② naive ISO 无时区后缀而库内语义为 UTC，东八区显示早 8 小时（ShieldRule `end_time` 回填同错）。按用户要求前端**未加任何时区兼容层**（曾试验的 `src/utils/datetime.js` shim 当日即撤销），问题原样上报。

后端第十八批（commit `37bcbeb`）修复：`api_response_pagination` 改 `model_dump(mode="json")`、新增 `time_util`（`to_iso_utc`）+ `UTCDatetime` 序列化类型覆盖全部响应模型与 DAO 出口、shield-rule `end_time` 写库前归一化 naive UTC。

前端复验（起后端实测，临时数据造后即删，**全部通过**）：

| 项 | 结果 |
|---|---|
| 格式（缺陷 A 回归） | `POST /auth` data.user、`GET /me`、`GET /admin/users` 列表、`GET /remotehosts` 列表、email 四组列表（mailbox / notification-bot / forward-rule / shield-rule 逐一造数据实测）全部匹配 `^\d{4}-…(\.\d+)?\+00:00$`；无 naive、无 RFC 1123 |
| 显示（缺陷 B 回归） | TZ=Asia/Shanghai 下按组件原逻辑 `new Date(v).toLocaleString('zh-CN')` 模拟：`end_time` 入参 `2026-12-01T08:00:00+08:00` → 存 `2026-12-01T00:00:00+00:00` → 显示 `2026/12/1 08:00:00` ✓；新建 mailbox 的 `created_at` 显示为当前本地时刻 ✓ |
| round-trip | ShieldRule 编辑回填值（`new Date().toISOString()` 去毫秒）原样 PUT 提交 → 再 GET `end_time` 不变（`2026-12-01T00:00:00+00:00`），不漂移 ✓ |
| 前端残留兼容（清单第 4 条） | `src/` 无任何手工补 Z / 时区 shim ✅ |

注：UserManagement / HostsManagement 表格本就不渲染时间列，UserProfile 不显示时间，LoginDialog 只存不显——受影响 UI 实际只有 email 四面板与 ShieldRule 回填，均已覆盖。前端未改任何代码（第十八批修复对前端零改动）。

## 一、userApi.js → 后端 auth / user 模块

后端文档：`auth_api.md`、`user_api.md`

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| POST | `/auth` | ✅ | `login` | LoginDialog.vue |
| GET | `/me` | ✅ | `getUserInfo` | UserProfile.vue |
| PUT | `/me` | ✅ | `updateProfile` | UserProfile.vue |
| PUT | `/me/password` | ✅ | `changePassword` | UserProfile.vue |
| GET | `/admin/users` | ✅ | `getUsers` | UserManagement.vue |
| POST | `/admin/users` | ✅ | `createUser` | UserManagement.vue |
| PUT | `/admin/users/{userId}` | ✅ | `updateUser` | UserManagement.vue |
| DELETE | `/admin/users/{userId}` | ✅ | `deleteUser` | UserManagement.vue |
| PUT | `/admin/users/{userId}/password` | ✅ | `resetPassword` | UserManagement.vue |

九条全部对齐，无欠账。后端另有 `GET /api/users/{user_id}`，前端未调用。
原 `toggleUserStatus`（`POST /users/{id}/disactive`）、`getUserPermissions`、`updateUserPermissions` 三条既无后端路由也无调用方，已于 2026-11-24 摘除。

## 二、cloudAccountApi.js → 后端 cloud_account 模块

后端文档：`cloud_account_api.md`

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| GET | `/cloud-accounts` | ✅ | `getCloudAccounts` | CloudAccountManagement.vue、PublicIP.vue、RamUserQuery.vue |
| POST | `/cloud-accounts` | ✅ | `createCloudAccount` | CloudAccountManagement.vue |
| PUT | `/cloud-accounts/{id}` | ✅ | `updateCloudAccount` | CloudAccountManagement.vue |
| DELETE | `/cloud-accounts/{id}` | ✅ | `deleteCloudAccount` | CloudAccountManagement.vue |

无欠账。原 `getCloudAccount`（`GET /cloud-accounts/{id}`）后端有路由但无调用方，已摘除；需要时按同格式加回即可。

## 三、ipApi.js + ramUserApi.js → 后端 cloud_tool 模块

后端文档：`cloud_tool_api.md`

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| POST | `/cloud-tools/ip/instances` | ✅ | `ipApi.queryIpInstances` | PublicIP.vue |
| POST | `/cloud-tools/ip/location/batch-with-details` | ✅ | `ipApi.queryIpLocation` | PublicIP.vue |
| GET | `/cloud-tools/aliyun/regions` | ✅ | `ipApi.fetchRegions` | PublicIP.vue |
| POST | `/cloud-tools/ram/users/batch` | ✅ | `ramUserApi.batchQueryRamUsers` | RamUserQuery.vue |

后端另有 `POST /api/cloud-tools/ip/location/batch`（无 details 版），前端未调用。
原 `ipApi.fetchAccounts` 与 `cloudAccountApi.getCloudAccounts` 打同一接口且无调用方，已摘除。

## 四、bandwidthApi.js → 后端 cloud_monitor 模块

后端文档：`cloud_monitor_api.md`。URL 历经两次更名：2026-11-21 `/bwp/*` → `/cloud-monitor*`；2026-11-28（后端第十六批）排行端点子路径化 `/cloud-monitor` → `/cloud-monitor/bandwidth-rank`，**模块根 `/cloud-monitor` 现返回 404，不要再调用**。两次均仅 URL 变、请求与响应字段不变。前端已同步（2026-11-24 / 2026-11-28）。
自 2026-11-28（后端第十四批）起两接口强制 Bearer 鉴权（🔑 全角色，原 🔓 公开），未带 token 返回 401 `Missing_Token`，由 `api.js` 拦截器统一弹登录框。

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| POST | `/cloud-monitor/bandwidth-rank` | ✅ 🔑 | `getBandwidthList` | SharedBandwidth.vue |
| POST | `/cloud-monitor/packages` | ✅ 🔑 | `fetchPackages` | SharedBandwidth.vue |
| GET | `/cloud-accounts` | ✅ | `fetchAccounts` | SharedBandwidth.vue |
| GET | `/cloud-tools/aliyun/regions` | ✅ | `fetchRegions` | SharedBandwidth.vue |
| GET | `/cloud-tools/volcengine/regions` | ✅ | `fetchVolcengineRegions` | SharedBandwidth.vue |

原 `getBandwidthList` 的腾讯云分支（`POST /bwp`，baseURL `/bandwidth-special`）与 `fetchSpecialRegions`（`GET /bwp/regions`）已移除：前者指向 InteTool 之外的内部服务器，后者后端根本没有对应路由；`getBandwidthList` 的第二个参数 `cloudProvider` 一并去掉，响应解析也随之只保留统一格式分支。
后端 cloud_monitor 只支持阿里云 / 华为云 / 火山引擎，因此 SharedBandwidth.vue 的账号下拉现在按 `SUPPORTED_PROVIDERS` 过滤，腾讯云账号不再出现（云账号管理页仍可管理腾讯云账号，那是另一条链路，不受影响）。
本模块能力全部由 SharedBandwidth.vue 承载。前端曾有 `el-empty` 占位页 CloudMonitor.vue（不发任何请求，与本模块接口无关），2026-12-05 连同其前端路由 `/cloud-monitor` 与菜单项一并删除。

## 五、groupApi.js → 后端 oper_group 模块

后端文档：`oper_group_api.md`

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| GET | `/oper-groups` | ✅ | `getGroups` | GroupManagement.vue |
| POST | `/oper-groups` | ✅ | `createGroup` | GroupManagement.vue |
| GET | `/oper-groups/{gid}` | ✅ | `getGroupById` | GroupManagement.vue |
| PUT | `/oper-groups/{gid}` | ✅ | `updateGroup` | GroupManagement.vue |
| DELETE | `/oper-groups/{gid}` | ✅ | `deleteGroup` | GroupManagement.vue |

无欠账。SharedBandwidth.vue 中原有一段注释掉的 `groupApi.deleteGroup(5557)` 调试残留（含真实运维组 ID），已于 2026-11-24 删除。
2026-12-06 适配后端破坏性变更（后端模块 `app/routes/oper_group.py`，适配时点后端改动尚未 commit）：`GET /oper-groups` 分页外壳由 `data.oper_groups` / `data.total` / `data.pages` 改为 `data.items` + `data.pagination{page, per_page, total, total_pages}`，元素字段不变；请求参数不变（`page` / `page_size` / `op_group` / `owner` / `backup_oper`）。GroupManagement.vue 与 Dashboard.vue 已同步。

## 六、hostsApi.js → 后端 remote_host 模块

后端文档：`remote_host_api.md`

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| GET | `/remotehosts` | ✅ | `getRemoteHosts` | HostsManagement.vue、OPQuery.vue |
| POST | `/remotehosts` | ✅ | `createRemoteHost` | HostsManagement.vue |
| PUT | `/remotehosts/{hostId}` | ✅ | `updateRemoteHost` | HostsManagement.vue |
| DELETE | `/remotehosts/{hostId}` | ✅ | `deleteRemoteHost` | HostsManagement.vue |
| POST | `/remotehosts/read` | ✅ | `readHosts` | HostsManagement.vue |
| POST | `/remotehosts/bulk-add` | ✅ | `bulkAddHosts` | HostsManagement.vue、OPQuery.vue |
| POST | `/remotehosts/bulk-delete` | ✅ | `bulkDeleteHosts` | HostsManagement.vue、OPQuery.vue |
| POST | `/remotehosts/batch-search` | ✅ | `batchSearch` | HostsManagement.vue、OPQuery.vue |

八条全部对齐，无欠账。原 `getRemoteHost`（单条查询）与 `searchHostsEntries`（单主机搜索）后端有路由但无调用方，已被批量接口取代，已摘除。
2026-12-06 更正：`GET /remotehosts` 列表外壳一直是标准分页外壳（`data.items` + `data.pagination{page, per_page, total, total_pages}`，total 来自数据库 count）；用 `data.records` + `pagination{total_lines, page_size}` 外壳的是 `/read`、`/search`、`/batch-search` 那一组，该组不变。至此 remotehosts / oper-groups / mailboxes 三个列表接口分页外壳统一。

## 七、emailApi.js → 后端 email_forwarder 模块

后端文档：`email_forwarder_api.md`。后端 `url_prefix='/api'`，17 个请求定义全部命中。

| 方法 | URL | service 方法 | 调用方 |
|---|---|---|---|
| GET | `/mailboxes` | `getMailboxes` | MailboxManagement、ForwardRuleManagement、ShieldRuleManagement |
| POST | `/mailboxes` | `createMailbox` | MailboxManagement |
| PUT | `/mailboxes/{id}` | `updateMailbox` | MailboxManagement |
| DELETE | `/mailboxes/{id}` | `deleteMailbox` | MailboxManagement |
| GET | `/notification-bots` | `getNotificationBots` | NotificationBotManagement、ForwardRuleManagement |
| POST | `/notification-bots` | `createNotificationBot` | NotificationBotManagement |
| PUT | `/notification-bots/{id}` | `updateNotificationBot` | NotificationBotManagement |
| DELETE | `/notification-bots/{id}` | `deleteNotificationBot` | NotificationBotManagement |
| GET | `/forward-rules` | `getForwardRules` | ForwardRuleManagement |
| POST | `/forward-rules` | `createForwardRule` | ForwardRuleManagement |
| PUT | `/forward-rules/{id}` | `updateForwardRule` | ForwardRuleManagement |
| DELETE | `/forward-rules/{id}` | `deleteForwardRule` | ForwardRuleManagement |
| GET | `/shield-rules` | `getShieldRules` | ShieldRuleManagement |
| POST | `/shield-rules` | `createShieldRule` | ShieldRuleManagement |
| PUT | `/shield-rules/{id}` | `updateShieldRule` | ShieldRuleManagement |
| DELETE | `/shield-rules/{id}` | `deleteShieldRule` | ShieldRuleManagement |
| DELETE | `/shield-rules/cleanup-expired` | `deleteExpiredRules` | ShieldRuleManagement |

四个调用方均在 `src/components/email/`，由 EmailMonitor.vue 以 4 个 Tab 装配。后端另有四个单资源 GET（`/mailboxes/{id}`、`/notification-bots/{id}`、`/forward-rules/{id}`、`/shield-rules/{id}`），前端未调用。
原 v1 五个 `/email-forwarder/forward-rules*` 方法（`getAllRules` / `getRuleById` / `createRule` / `updateRule` / `deleteRule`）后端无该前缀且无调用方，已整段摘除。

## 八、opApi.js → 后端 op_system 模块（规划剥离）

后端文档：`op_system_api.md`。模块在后端剥离主线中，需经 `OP_SYSTEM_DB_*` 环境变量注入才可用。调用方全部是 OPQuery.vue。

| 方法 | URL | 后端 | service 方法 |
|---|---|---|---|
| POST | `/op-system/hosts/by-public-ips` | ✅ | `getHostsByPublicIps` |
| POST | `/op-system/hosts/by-names` | ✅ | `getHostsByNames` |
| POST | `/op-system/hosts/by-series` | ✅ | `getHostsBySeries` |
| POST | `/op-system/hosts/by-ipv6` | ✅ | `getHostsByIpv6` |
| POST | `/op-system/hosts/by-desc` | ✅ | `getHostsByKeywords` |
| POST | `/op-system/hosts/by-node` | ✅ | `getHostsByNode` |
| GET | `/op-system/nodes` | ✅ | `getNodes` |
| POST | `/op-system/hosts/ping` | ✅ | `pingHosts` |
| POST | `/op-system/hosts/dns-check` | ✅ | `dnsCheck` |

九条路径全部对齐，无契约欠账；整条链路随后端 op_system 剥离一并下线。

## 九、已移除的链路

| 原 service / 分支 | 原 URL | 移除原因 |
|---|---|---|
| `cdnApi.js` + `CDNBandwidth.vue`（整页下线） | `POST /cdn_bandwidth`，baseURL `/cdn-api` | InteTool 后端无此接口，打的是另一台内部服务器；该 service 还自建了一份与 `api.js` 重复的 axios 实例和拦截器 |
| `bandwidthApi.fetchSpecialRegions` | `GET /bwp/regions`，baseURL `/bandwidth-special` | 后端无对应路由 |
| `bandwidthApi.getBandwidthList` 腾讯云分支 | `POST /bwp`，baseURL `/bandwidth-special` | 指向另一台内部服务器，新后端无对应接口 |

`vue.config.js` 中对应的 `/cdn-api`、`/bandwidth-special` 两条 devServer 代理已一并删除，现在只剩 `/api` 一条。

## 欠账汇总

| # | 事项 | 涉及文件 | 依据 |
|---|---|---|---|
| 1 | 字段级对齐（入参/出参/分页/错误码）尚未执行，本表只到路径与调用方级 | 全部 service | 本表范围外 |
| 2 | op_system 整链路随后端剥离下线 | opApi.js、OPQuery.vue | 后端主线 |

前端 61 个请求定义与后端 70 条注册路由逐条比对零失配；后端另有 11 条路由前端未调用（各模块的单资源 GET、`/health`、`/consul/reloadconf`、`POST /api/cloud-tools/ip/location/batch`、`POST /api/remotehosts/search`），属后端侧冗余，不是前端欠账。

## 维护约定

- 新增或修改 `src/services/*` 的请求定义，同步更新本表对应段落与欠账汇总。
- 后端接口有破坏性变更时，先查后端 `docs/*_api.md` 与后端 git log（subject 带 `[重要]` 的即破坏性变更）确认迁移动作；改完更新本表对应段落，并在 commit body 注明涉及页面。
- 「后端」列以后端仓库 `app/routes/*.py` 实际注册路由为准，不以文档为准（文档可能滞后）。
- 「调用方」列以组件内 `xxxApi.method` 的实际引用为准，注意排除注释掉的代码。
