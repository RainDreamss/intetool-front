# 接口 ↔ service ↔ 页面 对照表

> 本表是前端侧的调用索引，不是接口契约。请求参数、响应字段、错误码一律以 [后端 docs/README.md](https://github.com/RainDreamss/intetool-backend/blob/main/docs/README.md) 全量速查表与各 `*_api.md` 为准，本仓库不复制后端文档。
>
> 生成方式：穷举 `src/services/*.js` 中全部请求定义（10 个业务 service，`api.js` 为共享 axios 实例不计），与后端 `app/routes/*.py` 实际注册路由逐条比对，并 grep 全部组件确认每个方法的真实调用方。
> 现存 12 个业务 service、86 个请求定义，与后端 `app/routes/*.py` 注册路由逐条比对，路径与调用方级零失配。
> 只做到「路径 + 方法是否存在 + 有无调用方」级对齐；字段级对齐（入参/出参/分页/错误码）尚未执行。

## 通用约定

| 项 | 约定 |
|---|---|
| baseURL | `src/services/api.js` 取 `process.env.VUE_APP_BASE_API`（`.env` 中为 `/api`），下表 URL 列均省略该前缀 |
| 鉴权 | 请求拦截器自动加 `Authorization: Bearer <token>`，token 取自 cookie `token`，回退 localStorage `authToken` |
| 响应外壳 | 后端统一 `{ code, message, data, trace_id }`（**body 无 status 字段**，HTTP 状态码只走响应行；旧版本文档误写为 status）；2xx 时拦截器返回响应体本身（不是 axios response），组件直接用。后端 2xx 恒 `code:"success"`，非 2xx 一律由拦截器 reject |
| 错误处理 | 集中在 `api.js` 响应拦截器（2026-11-28 Phase 1 重写）：非 2xx 统一压平为结构化 `ApiError`（`httpStatus / code / message / traceId / errorId / fieldErrors`，保留 `.response` 兼容旧写法）后 reject。401 按 code 分流——`Login_Failed`（密码错误）交还调用方提示；`Missing_Token` / `Invalid_Token` 走 `clearSession()`（cookie + localStorage + pinia 一处清齐）+ 派发 `show-login-dialog` + toast；403 透传后端 message，`Account_Disabled` 特例清会话弹框；其余 4xx 默认 toast 后端 message（`Validation_Error` 附 `data.errors[]` 字段错误，挂在 `fieldErrors` 供标红）；5xx 弹框 Error ID（取 `data.error_id`，缺则退显 `trace_id`）；网络错误/超时统一 toast。请求配置带 `silent: true` 可跳过拦截器提示（组件自行处理） |
| 时间字段 | 后端第十八批（2026-11-28，commit `37bcbeb`）起全出口统一为**带 `+00:00` 偏移的 ISO 8601**（库内 naive==UTC），带时区入参归一化为 UTC 存取；不再有 naive ISO 与 RFC 1123。前端一律 `new Date()` 解析后 `toLocaleString` 格式化，**无任何时区兼容 shim**，不做固定格式切片/正则 |
| 文件流例外 | 扫描结果 Excel 导出（`GET /scans/{id}/export`）返回 xlsx 文件流，**不走 JSON 外壳**：`api.js` 拦截器对 `responseType:'blob'` 的请求返回完整 axios response，由 `download()` 解析 Content-Disposition（RFC 5987 `filename*` 优先，支持 UTF-8 中文文件名）并触发浏览器保存；blob 错误体（如 409 扫描未成功）先还原成 JSON 再走统一 ApiError 分类 |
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
| GET | `/cloud-accounts` | ✅ | `getCloudAccounts` | CloudAccountManagement.vue、PublicIP.vue、RamUserQuery.vue、Dashboard.vue |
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
2026-12-06 适配后端破坏性变更（后端模块 `app/routes/oper_group.py`，适配时点后端改动尚未 commit，后落为 e2ca699）：`GET /oper-groups` 分页外壳由 `data.oper_groups` / `data.total` / `data.pages` 改为 `data.items` + `data.pagination{page, per_page, total, total_pages}`，元素字段不变。GroupManagement.vue 已同步；当时同批改的 Dashboard.vue 已于 2026-12-07 重做为云资产图表面板，不再调用本接口。
2026-12-07 适配后端 e2ca699 + 5a41f20（分页契约全模块统一）：请求参数 `page_size` 改名 `per_page`（旧名不再识别，会被静默忽略并回落默认 20）；`per_page` 取值 1-100，非法或超限不再静默截断，返回 400 `Validation_Error`（结构化 `data.errors`）。groupApi.js 与 GroupManagement.vue（列表请求 + 导出逐页拉取两处）已切换。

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
2026-12-06 更正：`GET /remotehosts` 列表外壳一直是标准分页外壳（`data.items` + `data.pagination{page, per_page, total, total_pages}`，total 来自数据库 count）。
2026-12-07 适配后端 5a41f20（分页契约全模块统一）：`/read`、`/search`、`/batch-search` 一组响应外壳由 `data.records` + `pagination{page, page_size, total_lines, total_pages}` 改为标准 `data.items` + `pagination{page, per_page, total, total_pages}`；请求体参数 `page_size` 改名 `per_page`（默认 100、上限 500 不变，旧名静默回落默认值）。`bulk-add` / `bulk-delete` 响应结构不变（`data.results`）。前端调用方已切换：HostsManagement.vue（查询配置、批量查询、导出全部——导出原以 page_size=total 一次拉全量，total>500 时会被静默截断漏数据，已改为 per_page=500 逐页拉取）、OPQuery.vue（hosts 查找，原 page_size:1000 一直被后端截为 500，同改逐页拉取）。`/search` 前端无调用方。至此后端全模块分页外壳统一为标准结构。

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

四个调用方均在 `src/components/email/`，由 EmailMonitor.vue 以 5 个 Tab 装配（2026-12-09 起新增第五个「轮询设置」Tab，组件 SchedulerSettings.vue，走 schedulerApi，见第十二节）。后端另有四个单资源 GET（`/mailboxes/{id}`、`/notification-bots/{id}`、`/forward-rules/{id}`、`/shield-rules/{id}`），前端未调用。
原 v1 五个 `/email-forwarder/forward-rules*` 方法（`getAllRules` / `getRuleById` / `createRule` / `updateRule` / `deleteRule`）后端无该前缀且无调用方，已整段摘除。
2026-12-07 后端 dab53ab：库内敏感列（bot url/secret、邮箱 imap_server/imap_username/imap_password、云账号 AK/SK 等）全量 Fernet 加密。响应形态全部不变（bot url 仍回显；secret 仍只出 `has_secret`；imap_password / ak / sk 不回显）。对外可见变化两处，前端已同步：① 新增长度上限——bot `url` ≤500、`secret` ≤256，邮箱 `imap_server` / `imap_username` / `imap_password` 各 ≤256，超限 400 `Validation_Error`，NotificationBotManagement / MailboxManagement 表单已加 max 校验规则；② bot URL 查重语义——创建撞 url 409（message "Bot with this URL already exists"），更新撞 url 由 500 修复为 409，由拦截器 4xx toast 承接，组件无需特殊处理。
2026-12-09 后端 790ff30（增量非破坏）：邮箱对象新增 `last_error`（string|null，≤500 字符，轮询引擎写入、成功一轮自动清空，前端只读）。MailboxManagement 新增「健康度」列，判定优先级：`last_error` 非空 → 红「轮询失败」+ tooltip 全文（引擎写入的权威信号，全角色可见）；调度器轮询全局暂停 → 「轮询已暂停」；`last_check_at` 距今超 3 倍轮询间隔 → 黄「停滞」；从未成功轮询 → 「尚未轮询」；否则绿「正常」；未启用邮箱显示 `-`。暂停/停滞判定依赖调度器配置（仅 admin/oper 可读），MailboxManagement 以 `silent:true` 静默拉取，普通角色 403 时降级为只展示 `last_error` 红标、不弹错。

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

## 九、cloudResourceApi.js → 后端 cloud_resource 模块

后端文档：`cloud_resource_api.md`。2026-12-06 新增（云资源管理模块接入）。当前仅阿里云支持同步（写操作），查询类接口不受厂商限制；未支持的厂商发起同步返回 400，前端按 `SUPPORTED_PROVIDERS` 约定禁用写按钮并提示「该云厂商即将支持」。

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| POST | `/resources/sync` | ✅ 🔑 admin/oper | `startSync` | cloud-resource/ResourceInventory.vue |
| GET | `/resources/syncs` | ✅ 🔑 | `getSyncs` | ResourceInventory.vue |
| GET | `/resources/syncs/{syncId}` | ✅ 🔑 | `getSync` | ResourceInventory.vue（轮询端点） |
| POST | `/resources/syncs/{syncId}/cancel` | ✅ 🔑 admin/oper | `cancelSync` | ResourceInventory.vue |
| GET | `/resources/summary` | ✅ 🔑 | `getSummary` | ResourceInventory.vue、ScanCenter.vue、Dashboard.vue（首排卡片聚合） |
| GET | `/resources` | ✅ 🔑 | `getResources` | ResourceInventory.vue |

任务模型：发起返回 202 + 任务行，前端用 `utils/taskPoll.js` 的 `createTaskPoller` 轮询详情端点至终态（success/partial/failed）；failed 不得渲染成「0 个资源」的空清单。分页外壳同通用约定（`data.items` + `data.pagination`），per_page ≤ 100。

2026-12-07 后端 commit `7891522`（非破坏增量）：`GET /resources` 的 `resource_type` / `region` 支持多值 IN（重复同名参数或逗号分隔等价可混用，单字段 ≤100 值，超限 400 `Validation_Error` 带字段级定位；空串/纯逗号视为未筛选）；`GET /resources/summary` 新增与列表同语义的 4 个可选筛选参数，聚合全在服务端 SQL。口径：`active_count` / `gone_count` 为 type/region/keyword 筛选内按 status 的拆分、不受 status 参数影响；`by_type` / `by_region` 含 status 筛选（默认 active）；`latest_sync` 不受任何筛选影响。前端约定（ResourceInventory.vue）：筛选器候选项源用**不带筛选**的 summary（带筛选的 by_type/by_region 只含已选中项，做选项源会越选越少）；统计卡与图表用带筛选的 summary（图表跟筛选联动）；类型/地域筛选为多选，提交时逗号 join。gone 与 active 同表同结构仅 status 列不同，按 status=gone 筛选即可。

## 十、alarmRuleApi.js → 后端 alarm_rule 模块

后端文档：`alarm_rule_api.md`。2026-12-06 新增。仅阿里云支持同步；规则数据 per 账号整替更新（每次成功同步覆盖旧数据）。

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| POST | `/alarm-rules/sync` | ✅ 🔑 admin/oper | `startSync` | cloud-resource/AlarmRulesPanel.vue |
| GET | `/alarm-rules/syncs` | ✅ 🔑 | `getSyncs` | AlarmRulesPanel.vue、ScanCenter.vue（前置状态） |
| GET | `/alarm-rules/syncs/{syncId}` | ✅ 🔑 | `getSync` | AlarmRulesPanel.vue（轮询端点） |
| POST | `/alarm-rules/syncs/{syncId}/cancel` | ✅ 🔑 admin/oper | `cancelSync` | AlarmRulesPanel.vue |
| GET | `/alarm-rules` | ✅ 🔑 | `getRules` | AlarmRulesPanel.vue |

任务行的 `warning` 在 status=success 时也可能有值（0 规则的权限静默失败提示 / PARSE_ERROR 行提示），前端以非阻断警示条展示，不得静默；`scope_counts`（INSTANCE/ALL/TAG/GROUP/PARSE_ERROR 分布）在同步历史行内以小标签展示。

## 十一、alarmScanApi.js → 后端 alarm_scan 模块

后端文档：`alarm_scan_api.md`。2026-12-06 新增。扫描前置条件：账号已有可用资产同步（success/partial）+ 成功规则同步（success），否则 400（message 含指引）；扫描页顶部有前置状态指示并可一键跳转对应 Tab。

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| POST | `/scans` | ✅ 🔑 admin/oper | `createScan` | cloud-resource/ScanCenter.vue |
| GET | `/scans` | ✅ 🔑 | `getScans` | ScanCenter.vue、Dashboard.vue（首排「最近扫描未配规则」卡） |
| GET | `/scans/{scanId}` | ✅ 🔑 | `getScan` | ScanCenter.vue（轮询/历史查看） |
| POST | `/scans/{scanId}/cancel` | ✅ 🔑 admin/oper | `cancelScan` | ScanCenter.vue |
| GET | `/scans/{scanId}/findings` | ✅ 🔑 | `getFindings` | ScanCenter.vue |
| GET | `/scans/{scanId}/export` | ✅ 🔑 文件流 | `exportFindings` | ScanCenter.vue（走 api.js `download()` 通道，见通用约定「文件流例外」） |
| GET | `/scan-profiles` | ✅ 🔑 | `getProfiles` | ScanCenter.vue、ScanConfig.vue |
| POST | `/scan-profiles` | ✅ 🔑 admin | `createProfile` | ScanConfig.vue |
| PUT | `/scan-profiles/{id}` | ✅ 🔑 admin | `updateProfile` | ScanConfig.vue |
| DELETE | `/scan-profiles/{id}` | ✅ 🔑 admin | `deleteProfile` | ScanConfig.vue |
| GET | `/alarm-ns-type-map` | ✅ 🔑 | `getNsTypeMap` | ScanConfig.vue |
| POST | `/alarm-ns-type-map` | ✅ 🔑 admin | `createNsTypeMap` | ScanConfig.vue |
| PUT | `/alarm-ns-type-map/{id}` | ✅ 🔑 admin | `updateNsTypeMap` | ScanConfig.vue |
| DELETE | `/alarm-ns-type-map/{id}` | ✅ 🔑 admin | `deleteNsTypeMap` | ScanConfig.vue |
| GET | `/scan-schedules` | ✅ 🔑 | `getScanSchedules` | cloud-resource/ScanSchedules.vue |
| POST | `/scan-schedules` | ✅ 🔑 admin/oper | `createScanSchedule` | ScanSchedules.vue |
| PUT | `/scan-schedules/{id}` | ✅ 🔑 admin/oper | `updateScanSchedule` | ScanSchedules.vue（表格启用开关单字段 + 编辑对话框） |
| DELETE | `/scan-schedules/{id}` | ✅ 🔑 admin/oper | `deleteScanSchedule` | ScanSchedules.vue |

调用方均在 `src/components/cloud-resource/`，由 CloudResourceManagement.vue（路由 `/cloud-resources`）以 5 个 Tab 装配（2026-12-09 起新增「定时计划」Tab，全角色可见、写操作按钮 admin/oper 显隐；配置管理 Tab 仍仅 admin）。scope 三模式：all / filtered（存条件不存 id）/ selected（≤1000，跨页勾选由资产清单 Tab 的 reserve-selection 攒 id）；stats 口径守恒：total_filtered = covered_instance + covered_all + whitelisted + uncovered + suspected_covered。导出在扫描未成功时前端置灰（后端 409 兜底）。`GET /alarm-ns-type-map` 于 2026-12-06 联调实测确认：外壳为 `data.items`（不分页列表，无 pagination 字段）。

2026-12-09 后端 cd069e5（增量非破坏）：定时扫描计划 `/scan-schedules`，每账号最多一条，同账号重复 409（message 暂为英文，见欠账）。计划不是任务：调度器 tick 固定 60s 粒度，到期以计划创建人身份发起普通扫描（与手动 `POST /scans` 同管线，进度/取消/导出/历史全复用）。到期语义：`last_run_at` 为空即视为到期，启用状态下新建后约 1 分钟内首次触发（创建对话框有文案警示）。`last_status` 三态前端徽标：`triggered` 绿「已触发」/ `skipped_in_flight` 灰「跳过 · 扫描运行中」（正常现象非错误）/ `error` 红「失败」+ tooltip 展示 `last_error` 与引导「请先完成资产与规则同步」；`null` 显示「尚未触发」。PUT 语义：`profile_id`/`scope` 显式 null=恢复自动解析/默认范围，`enabled`/`interval_minutes` 显式 null 视为未提供。前端 v1 收窄两处：不做 scope 编辑（创建不传走默认全量，编辑不提交保持原值）；间隔默认 1440 分钟（用户运维习惯：监控扫描一般 1 天）。单条 `GET /scan-schedules/{id}` 前端无调用方，未封装。

## 十二、schedulerApi.js → 后端 scheduler 模块

后端文档：`scheduler_api.md`。2026-12-09 新增（后端 afbb4d7 调度基建 / 790ff30 邮件轮询平台化，增量非破坏）。平台内置进程内调度器（APScheduler 单进程，随平台启停），承载邮件轮询与定时扫描 tick 两类常驻任务；本 service 只覆盖全局配置接口，定时扫描计划见第十一节。

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| GET | `/scheduler/settings` | ✅ 🔑 admin/oper | `getSettings` | email/SchedulerSettings.vue；email/MailboxManagement.vue（健康度判定，silent） |
| PUT | `/scheduler/settings` | ✅ 🔑 admin/oper | `updateSettings` | email/SchedulerSettings.vue |

契约要点：GET `data` 为 `{ email_poll_enabled, email_poll_interval_seconds, error_notify_bot_id, updated_at }`；`updated_at=null` 表示从未修改过（配置行不存在），其余字段为出厂默认（true / 60 / null），GET 无副作用不落库。PUT 三字段至少提供一个有效字段否则 400 `Validation_Error`；`email_poll_interval_seconds` 范围 5-3600；`error_notify_bot_id` 必须指向存在的机器人（候选拉 `GET /notification-bots`），显式传 null=清除（恢复仅记日志）；未提供字段保持原值；修改即时生效（服务端对轮询任务改期/暂停/恢复），无需重启。
前端约定：配置面板放 EmailMonitor「轮询设置」Tab（仅 admin/oper 显示页签，UI 门禁，真实校验在后端）；MailboxManagement 以 `silent:true` 静默拉取配置做邮箱健康度判定，普通角色 403 时降级不弹错（见第七节）。

## 十三、已移除的链路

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

前端 86 个请求定义与后端 95 条注册路由逐条比对零失配；后端另有 11 条路由前端未调用（各模块的单资源 GET、`/health`、`/consul/reloadconf`、`POST /api/cloud-tools/ip/location/batch`、`POST /api/remotehosts/search`），属后端侧冗余，不是前端欠账。云资源管理三模块（cloud_resource / alarm_rule / alarm_scan）的 25 条路由前端全覆盖（2026-12-06 接入）。

## 维护约定

- 新增或修改 `src/services/*` 的请求定义，同步更新本表对应段落与欠账汇总。
- 后端接口有破坏性变更时，先查后端 `docs/*_api.md` 与后端 git log（subject 带 `[重要]` 的即破坏性变更）确认迁移动作；改完更新本表对应段落，并在 commit body 注明涉及页面。
- 「后端」列以后端仓库 `app/routes/*.py` 实际注册路由为准，不以文档为准（文档可能滞后）。
- 「调用方」列以组件内 `xxxApi.method` 的实际引用为准，注意排除注释掉的代码。
