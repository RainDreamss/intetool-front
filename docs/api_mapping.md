# 接口 ↔ service ↔ 页面 对照表

> 本表是前端侧的调用索引，不是接口契约。请求参数、响应字段、错误码一律以 [后端 docs/README.md](https://github.com/RainDreamss/intetool-backend/blob/main/docs/README.md) 全量速查表与各 `*_api.md` 为准，本仓库不复制后端文档。
>
> 生成方式：穷举 `src/services/*.js` 中全部请求定义（14 个业务 service，`api.js` 为共享 axios 实例不计，共 102 个请求定义；其中扫描导出走 `download()` 助手、无 `url:` 键，按 `url:` grep 计数会少 1），与后端 `app/routes/*.py` 实际注册路由逐条比对，并 grep 全部组件确认每个方法的真实调用方。
> 对齐范围：路径 + HTTP 方法是否存在 + 有无调用方；字段级对齐（入参/出参/分页/错误码）以后端文档为准，不在本表展开。
> 后端存在而前端未调用的路由（各模块单资源 GET、`/health`、`/consul/reloadconf` 等）在各节就近标注，不计入本表。

## 通用约定

| 项 | 约定 |
|---|---|
| baseURL | `src/services/api.js` 取 `process.env.VUE_APP_BASE_API`（`.env` 中为 `/api`），下表 URL 列均省略该前缀 |
| 鉴权 | 请求拦截器自动加 `Authorization: Bearer <token>`，token 取自 cookie `token`，回退 localStorage `authToken` |
| 响应外壳 | 后端统一 `{ code, message, data, trace_id }`（**body 无 status 字段**，HTTP 状态码只走响应行）；2xx 时拦截器返回响应体本身（不是 axios response），组件直接用。后端 2xx 恒 `code:"success"`，非 2xx 一律由拦截器 reject |
| 错误处理 | 集中在 `api.js` 响应拦截器：非 2xx 统一压平为结构化 `ApiError`（`httpStatus / code / message / traceId / errorId / fieldErrors`，保留 `.response` 兼容旧写法）后 reject。401 按 code 分流：`Login_Failed`（密码错误）交还调用方提示；`Missing_Token` / `Invalid_Token` 走 `clearSession()`（cookie + localStorage + pinia 一处清齐）+ 派发 `show-login-dialog` + toast；403 透传后端 message，`Account_Disabled` 特例清会话弹框；其余 4xx 默认 toast 后端 message（`Validation_Error` 附 `data.errors[]` 字段错误，挂在 `fieldErrors`；Phase 3 已落地：写表单经 `utils/formErrors.js` 的 `useFieldErrors` 绑到 el-form-item `:error` 做字段级标红，toast 仍由拦截器统一发，查询/同步触发类接口走业务错误无结构化字段不标红）；5xx 弹框 Error ID（取 `data.error_id`，缺则退显 `trace_id`）；网络错误/超时统一 toast。请求配置带 `silent: true` 可跳过拦截器提示（组件自行处理） |
| 时间字段 | 后端全出口统一为**带 `+00:00` 偏移的 ISO 8601**（库内 naive==UTC），带时区入参归一化为 UTC 存取；响应不出现 naive ISO 或 RFC 1123。前端一律 `new Date()` 解析后 `toLocaleString` 格式化，**无任何时区兼容 shim**，不做固定格式切片/正则 |
| 文件流例外 | 扫描结果 Excel 导出（`GET /scans/{id}/export`）返回 xlsx 文件流，**不走 JSON 外壳**：`api.js` 拦截器对 `responseType:'blob'` 的请求返回完整 axios response，由 `download()` 解析 Content-Disposition（RFC 5987 `filename*` 优先，支持 UTF-8 中文文件名）并触发浏览器保存；blob 错误体（如 409 扫描未成功）先还原成 JSON 再走统一 ApiError 分类 |
| 预取拉全 | 下拉候选 / ID→名字映射等「预取全量」场景一律走 `utils/fetchAllPages.js`（2027-01-02 方案 A 拍板）：`fetchAllPages(fetcher, params, {pageSize=100, maxPages=50})` 自 page=1 逐页拉全，以首页 `data.pagination.total_pages` 为终止条件，返回累积 items 数组；`total_pages > maxPages` 时 throw（message 含实体规模，绝不静默截断，吸取 hosts 导出漏行事故教训），调用方 catch 按约定 console.error+状态清理、不加用户弹窗；fetcher reject 原样上抛；pagination 缺失按单页回落。管理页自身的 el-pagination 翻页列表不适用。2027-01-02 已替换 13 处预取点（云账号×5 / 邮箱×2 / 机器人×2 / profile×2 / 远程主机×1 / 用户名映射×1）；OPQuery 一切预取因 op_system 将下线跳过不改。单行定位优先后端精确过滤（如 scan-shields 的 `resource_id`）而非拉全 |
| baseURL 例外 | 无。全部业务请求统一走 `/api` 前缀；指向 InteTool 之外内部服务的直连分支已移除，见第十四节 |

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

九条全部对齐。后端另有 `GET /api/users/{user_id}`，前端未调用。停用账号登录恒返回 401 `Login_Failed`（与密码错误不可区分，反账号枚举的刻意设计），登录页通用「用户名或密码错误」提示即正确；403 `Account_Disabled` 只出现在携带合法 token 的业务接口（会话中途账号被停用/删除），拦截器「清会话弹框」挂业务接口的做法正确。

凭据邮件（后端 0d334c1，`smtp_api.md` §6）：`createUser` 与 `resetPassword` 请求体各支持可选 `notify_email`（bool，后端默认 false）。UserManagement 两个对话框各带勾选框（默认不勾选，偏好由 localStorage `intetool_notify_email_pref` 记忆，目标用户无邮箱时禁用）；`notify_email=true` 时响应 `data` 追加 additive 字段 `email_notification={status: sent/skipped/failed, reason?}`，三种结果下用户操作本身均已成功（HTTP 201/200），前端 sent→success toast、skipped/failed→warning toast 展示 reason，**failed 不得当接口失败处理**；`notify_email=false` 时该键不出现，行为与既往一致。发信配置管理见第十三节。

## 二、cloudAccountApi.js → 后端 cloud_account 模块

后端文档：`cloud_account_api.md`

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| GET | `/cloud-accounts` | ✅ | `getCloudAccounts` | CloudAccountManagement.vue、CloudResourceManagement.vue、PublicIP.vue、RamUserQuery.vue、Dashboard.vue |
| POST | `/cloud-accounts` | ✅ | `createCloudAccount` | CloudAccountManagement.vue |
| PUT | `/cloud-accounts/{id}` | ✅ | `updateCloudAccount` | CloudAccountManagement.vue |
| DELETE | `/cloud-accounts/{id}` | ✅ | `deleteCloudAccount` | CloudAccountManagement.vue |

四条全部对齐。后端另有 `GET /cloud-accounts/{id}`，前端未调用。

## 三、ipApi.js + ramUserApi.js → 后端 cloud_tool 模块

后端文档：`cloud_tool_api.md`

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| POST | `/cloud-tools/ip/instances` | ✅ | `ipApi.queryIpInstances` | PublicIP.vue |
| POST | `/cloud-tools/ip/location/batch-with-details` | ✅ | `ipApi.queryIpLocation` | PublicIP.vue |
| GET | `/cloud-tools/aliyun/regions` | ✅ | `ipApi.fetchRegions` | PublicIP.vue |
| POST | `/cloud-tools/ram/users/batch` | ✅ | `ramUserApi.batchQueryRamUsers` | RamUserQuery.vue |

四条全部对齐。后端另有 `POST /api/cloud-tools/ip/location/batch`（无 details 版），前端未调用。

## 四、bandwidthApi.js → 后端 cloud_monitor 模块

后端文档：`cloud_monitor_api.md`。模块根 `/cloud-monitor` 无可用端点（返回 404），只调用下列子路径。两个 bandwidth 端点强制 Bearer 鉴权（全角色），未带 token 返回 401 `Missing_Token`，由 `api.js` 拦截器统一弹登录框；请求与响应字段结构不随路径变化。

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| POST | `/cloud-monitor/bandwidth-rank` | ✅ 🔑 | `getBandwidthList` | SharedBandwidth.vue |
| POST | `/cloud-monitor/packages` | ✅ 🔑 | `fetchPackages` | SharedBandwidth.vue |
| GET | `/cloud-accounts` | ✅ | `fetchAccounts` | SharedBandwidth.vue |
| GET | `/cloud-tools/aliyun/regions` | ✅ | `fetchRegions` | SharedBandwidth.vue |
| GET | `/cloud-tools/volcengine/regions` | ✅ | `fetchVolcengineRegions` | SharedBandwidth.vue |

后端 cloud_monitor 只支持阿里云 / 华为云 / 火山引擎，SharedBandwidth.vue 的账号下拉按 `SUPPORTED_PROVIDERS` 过滤；云账号管理页仍可管理腾讯云账号，那是另一条链路。本模块能力全部由 SharedBandwidth.vue 承载。

**关键字过滤由前端本地完成，属设计而非缺陷**：后端无缓存，加条件即重查云 API，成本高。SharedBandwidth.vue 的 `applyFilter` 对已返回结果按 `eip_name` / `target_instance_name` 做大小写不敏感匹配（contain / prefix / not_contain，下拉另有 nomatch 重置），表格 / 图表 / 导出同源跟随过滤后数据，不触发重查。原后端预留字段 `keyword` / `match_type` 已移除（后端 `cloud_monitor_api.md` §4），请求体不发送；携带遗留字段会被后端按未知字段静默忽略。`fetchAccounts` 自 2027-01-02 起接受 params（原硬编码 `{page:1, per_page:100}`），供 `fetchAllPages` 逐页拉全账号候选。

## 五、groupApi.js → 后端 oper_group 模块

后端文档：`oper_group_api.md`

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| GET | `/oper-groups` | ✅ | `getGroups` | GroupManagement.vue |
| POST | `/oper-groups` | ✅ | `createGroup` | GroupManagement.vue |
| GET | `/oper-groups/{gid}` | ✅ | `getGroupById` | GroupManagement.vue |
| PUT | `/oper-groups/{gid}` | ✅ | `updateGroup` | GroupManagement.vue |
| DELETE | `/oper-groups/{gid}` | ✅ | `deleteGroup` | GroupManagement.vue |

五条全部对齐。`GET /oper-groups` 分页外壳为 `data.items` + `data.pagination{page, per_page, total, total_pages}`，元素字段不变。列表请求参数为 `page` / `per_page`（`per_page` 取值 1-100，非法或超限返回 400 `Validation_Error`，结构化 `data.errors`）；旧名 `page_size` 不被识别，会被静默忽略并回落默认 20。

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

八条全部对齐。`GET /remotehosts` 列表外壳为 `data.items` + `data.pagination{page, per_page, total, total_pages}`（total 来自数据库 count）。`/read` 与 `/batch-search` 响应外壳同为 `data.items` + 标准 `pagination`；请求参数 `page_size` 不被识别（静默回落默认值），应使用 `per_page`（默认 100、上限 500）。`/bulk-add`、`/bulk-delete` 响应结构为 `data.results`。

导出与全量查询须以 `per_page=500` 逐页拉取；用 `page_size=total` 一次拉全量会在 total>500 时被静默截断漏数据。后端另有 `GET /remotehosts/{id}` 与 `POST /api/remotehosts/search`（单主机搜索），前端未调用。

主机凭证对象含 `port`（1-65535，默认 22）与 `auth_type`（`password` | `key`）；`password` / `private_key` 仅写入、任何响应不回显（私钥为 PEM 文本 ≤20000 字符，支持 RSA / Ed25519 / ECDSA，带口令的私钥不支持；格式在首次实际连接时才校验，创建仅查长度）。PUT 只更新显式提供字段，凭证空串/未传 = 不修改；切换 `auth_type` 须携带新凭证，否则后端合并态校验 400（中文 message）。写操作（bulk-add / bulk-delete）对非 root 用户自动经 sudo：密码认证用登录密码供 sudo，密钥认证要求目标机为该用户配置 NOPASSWD sudo，失败原因在 `results[].reason`（中文）逐条返回，前端原样展示。表单约定（HostsManagement）：凭证输入框按 `auth_type` 二选一显隐，编辑态 placeholder「留空表示不修改」，必填星号按「创建或切换了认证方式」动态显示（`passwordRequired` / `privateKeyRequired` computed），提交体显式挑字段（不带 id / created_at / updated_at，凭证只带当前认证方式一侧）。

## 七、emailApi.js → 后端 email_forwarder 模块

后端文档：`email_forwarder_api.md`。后端 `url_prefix='/api'`，17 个请求定义全部命中。

| 方法 | URL | service 方法 | 调用方 |
|---|---|---|---|
| GET | `/mailboxes` | `getMailboxes` | MailboxManagement、ForwardRuleManagement、ShieldRuleManagement |
| POST | `/mailboxes` | `createMailbox` | MailboxManagement |
| PUT | `/mailboxes/{id}` | `updateMailbox` | MailboxManagement |
| DELETE | `/mailboxes/{id}` | `deleteMailbox` | MailboxManagement |
| GET | `/notification-bots` | `getNotificationBots` | NotificationBotManagement、ForwardRuleManagement、SchedulerSettings |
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

四个调用方均在 `src/components/email/`，由 EmailMonitor.vue 以 5 个 Tab 装配（「轮询设置」Tab 为 SchedulerSettings.vue，走 schedulerApi，见第十二节）。后端另有四个单资源 GET（`/mailboxes/{id}`、`/notification-bots/{id}`、`/forward-rules/{id}`、`/shield-rules/{id}`），前端未调用。

`GET /forward-rules` 支持可选 `rule_name` 模糊过滤（规则名包含即命中）；`GET /shield-rules` 支持可选 `search`（对 10 个匹配条件字段——发件人/收件人/CC/主题/正文的「包含」与「不包含」——做 OR 模糊匹配）。`%` 与 `_` 由服务端按字面量转义，前端无需预处理；关键词上限 200 字符（输入框 maxlength 与后端 400 双保险）。搜索框约定：300ms 输入防抖自动查询，回车/清空/搜索按钮立即查询并清掉 pending 定时器（防重复请求）。

库内敏感列（bot url/secret、邮箱 imap_server/imap_username/imap_password、云账号 AK/SK 等）服务端 Fernet 加密存储。响应形态：bot url 仍回显；secret 只出 `has_secret`；imap_password / ak / sk 不回显。长度上限：bot `url` ≤500、`secret` ≤256，邮箱 `imap_server` / `imap_username` / `imap_password` 各 ≤256，超限 400 `Validation_Error`（对应表单已有 max 校验）。bot URL 查重：创建或更新撞 url 均返回 409（message "Bot with this URL already exists"），由拦截器 4xx toast 承接，组件无需特殊处理。

邮箱对象含 `last_error`（string|null，≤500 字符，轮询引擎写入、成功一轮自动清空，前端只读）。MailboxManagement「健康度」列判定优先级：`last_error` 非空 → 红「轮询失败」+ tooltip 全文（引擎写入的权威信号，全角色可见）；调度器轮询全局暂停 → 「轮询已暂停」；`last_check_at` 距今超 3 倍轮询间隔 → 黄「停滞」；从未成功轮询 → 「尚未轮询」；否则绿「正常」；未启用邮箱显示 `-`。暂停/停滞判定依赖调度器配置（仅 admin/oper 可读），MailboxManagement 以 `silent:true` 静默拉取，普通角色 403 时降级为只展示 `last_error` 红标、不弹错。

## 八、opApi.js → 后端 op_system 模块（规划剥离）

后端文档：`op_system_api.md`。模块需经 `OP_SYSTEM_DB_*` 环境变量注入才可用；调用方全部是 OPQuery.vue。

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

九条路径全部对齐；整条链路随后端 op_system 剥离一并下线。

## 九、cloudResourceApi.js → 后端 cloud_resource 模块

后端文档：`cloud_resource_api.md`。同步（写操作）已支持全部四云 aliyun / volcengine / tencentcloud / huaweicloud（后端 Phase 5 c314038+03e1b67、华为 588621f，与 `cid_data_service.RESOURCE_SYNC_SUPPORTED_PROVIDERS` 保持一致），查询类接口不受厂商限制；未来新增厂商未支持前发起同步返回 400，前端按 `SUPPORTED_PROVIDERS` 约定禁用写按钮并提示「该云厂商即将支持」。厂商差异前端无感：腾讯 `expected_total` 恒 null（`?? '-'` 兜住）、华为为服务端独立计数且有值；华为 region 可能出现 `global`（IAM 等全局资源，正常展示）。**火山 `resource_id` 存在合成形态**「原生id@类型@地域」（如 `default@Kafka.allowlist@cn-beijing`，后端 79539d7 对重复原生 id 消歧）：前端一律当不透明字符串（展示/复制/勾选/例外项原样回传），不解析、不假设分隔符；资产列表可能出现一条 status=gone 的旧原生 id 行（消歧前合并行的软删），属预期。

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| POST | `/resources/sync` | ✅ 🔑 admin/oper | `startSync` | cloud-resource/ResourceInventory.vue |
| GET | `/resources/syncs` | ✅ 🔑 | `getSyncs` | ResourceInventory.vue |
| GET | `/resources/syncs/{syncId}` | ✅ 🔑 | `getSync` | ResourceInventory.vue（轮询端点，经 `utils/taskPoll.js`） |
| POST | `/resources/syncs/{syncId}/cancel` | ✅ 🔑 admin/oper | `cancelSync` | ResourceInventory.vue |
| GET | `/resources/summary` | ✅ 🔑 | `getSummary` | ResourceInventory.vue、ScanCenter.vue、Dashboard.vue（首排卡片聚合） |
| GET | `/resources` | ✅ 🔑 | `getResources` | ResourceInventory.vue |

任务模型：发起返回 202 + 任务行，前端用 `utils/taskPoll.js` 的 `createTaskPoller` 轮询详情端点至终态（success/partial/failed）；failed 不得渲染成「0 个资源」的空清单。分页外壳同通用约定（`data.items` + `data.pagination`），per_page ≤ 100。

`GET /resources` 的 `resource_type` / `region` 支持多值 IN：重复同名参数或逗号分隔等价且可混用，单字段 ≤100 值，超限 400 `Validation_Error` 带字段级定位；空串/纯逗号视为未筛选。`GET /resources/summary` 支持与列表同语义的 4 个可选筛选参数，聚合在服务端 SQL 完成。口径：`active_count` / `gone_count` 为 type/region/keyword 筛选内按 status 的拆分，不受 status 参数影响；`by_type` / `by_region` 含 status 筛选（默认 active）；`latest_sync` 不受任何筛选影响。

前端约定（ResourceInventory.vue）：筛选器候选项源用**不带筛选**的 summary（带筛选的 by_type/by_region 只含已选中项，做选项源会越选越少）；统计卡与图表用带筛选的 summary（图表跟筛选联动）；类型/地域筛选为多选，提交时逗号 join。gone 与 active 同表同结构仅 status 列不同，按 status=gone 筛选即可。

## 十、alarmRuleApi.js → 后端 alarm_rule 模块

后端文档：`alarm_rule_api.md`。同步已支持全部四云（同第九节）；规则数据按账号整替更新（每次成功同步覆盖旧数据）。**华为特有顺序依赖**（588621f）：告警规则按地域管理、地域清单来自该账号已同步资产，必须先「刷新资产」成功再「同步规则」，顺序反了 400 且 message 为中文可操作提示（拦截器直接透传展示）；前端 AlarmRulesPanel 对华为账号做前置预检（最近资产同步 success/partial 才解禁按钮，tooltip 说明原因；预检接口异常时放行，由后端 400 兜底），Tab 激活时重查以感知刚完成的资产刷新。

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| POST | `/alarm-rules/sync` | ✅ 🔑 admin/oper | `startSync` | cloud-resource/AlarmRulesPanel.vue |
| GET | `/alarm-rules/syncs` | ✅ 🔑 | `getSyncs` | AlarmRulesPanel.vue、ScanCenter.vue（前置状态） |
| GET | `/alarm-rules/syncs/{syncId}` | ✅ 🔑 | `getSync` | AlarmRulesPanel.vue（轮询端点） |
| POST | `/alarm-rules/syncs/{syncId}/cancel` | ✅ 🔑 admin/oper | `cancelSync` | AlarmRulesPanel.vue |
| GET | `/alarm-rules` | ✅ 🔑 | `getRules` | AlarmRulesPanel.vue |

任务行的 `warning` 在 status=success 时也可能有值（0 规则的权限静默失败提示 / PARSE_ERROR 行提示 / 华为 GLOBAL_DIMENSION 全局规则英文提示，中文化归后端统一立项），前端以非阻断警示条展示，不得静默；`scope_counts`（INSTANCE/ALL/TAG/GROUP/GLOBAL_DIMENSION/PARSE_ERROR 分布，GLOBAL_DIMENSION 为华为全局规则新增键）在同步历史行内以小标签展示，前端为通用遍历渲染、新增键自动出标签。`GET /alarm-rules/syncs` 支持可选 `status` 单值过滤（pending/running/success/failed；空串等价不传，非法非空 400；与 account/分页 AND 交集；列表恒 id 降序），故 `status=success&per_page=1` 可精确取最近一次成功（total=0 即从未成功）。后端 1583314 已上线且本地后端已含该提交（2026-12-15 实测：非法值 400 Validation_Error、空串等价不传、status=failed 过滤正确返回 total=0），前端已于 2026-12-15 切换为 `status=success&per_page=1` 精确查询（AlarmRulesPanel.loadLatestSync / ScanCenter.loadRulePrereq，旧「单页 100 条内 find success」缓解写法已删）。

`GET /alarm-rules/syncs` 查询参数：`account`、`status`（单值 pending/running/success/failed，空串等价不传，非法值 400，后端 1583314）、`page`、`per_page`。「上次同步」与扫描前置均用 `status=success&per_page=1` 直接取最近成功记录。

## 十一、alarmScanApi.js → 后端 alarm_scan 模块

后端文档：`alarm_scan_api.md`。扫描前置条件：账号已有可用资产同步（success/partial）+ 成功规则同步（success），否则 400（message 含指引）；扫描页顶部有前置状态指示并可一键跳转对应 Tab。

扫描任务 status 枚举仅 pending/running/success/failed，**不存在 partial**（partial 只有资产同步任务有，后端 8830a53 写明；取消与崩溃归 failed，靠 error 区分）；导出仅 success 可导，其余 409。`GET /scans` 查询参数：`account`、`status`（单值，同 syncs，后端 1583314）、`page`、`per_page`。

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| POST | `/scans` | ✅ 🔑 admin/oper | `createScan` | cloud-resource/ScanCenter.vue |
| GET | `/scans` | ✅ 🔑 | `getScans` | ScanCenter.vue、Dashboard.vue（首排「最近扫描未配规则」卡） |
| GET | `/scans/{scanId}` | ✅ 🔑 | `getScan` | ScanCenter.vue（轮询/历史查看） |
| POST | `/scans/{scanId}/cancel` | ✅ 🔑 admin/oper | `cancelScan` | ScanCenter.vue |
| GET | `/scans/{scanId}/findings` | ✅ 🔑 | `getFindings` | ScanCenter.vue |
| GET | `/scans/{scanId}/export` | ✅ 🔑 文件流 | `exportFindings` | ScanCenter.vue（走 api.js `download()` 通道，见通用约定「文件流例外」） |
| GET | `/scan-profiles` | ✅ 🔑 | `getProfiles` | ScanCenter.vue、ScanConfig.vue、ScanSchedules.vue |
| GET | `/scan-profiles/resolve` | ✅ 🔑（只读，登录即可不限角色） | `resolveProfile` | ScanConfig.vue（选中账号时展示「该账号当前生效」横幅，后端 05a294b） |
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
| GET | `/scan-shields` | ✅ 🔑 | `getScanShields` | cloud-resource/ScanShields.vue、ScanCenter.vue（行内编辑/解除前定位屏蔽行） |
| POST | `/scan-shields` | ✅ 🔑 admin/oper | `createScanShield` | cloud-resource/ShieldDialog.vue（ScanCenter 行内与 ScanShields 共用） |
| PUT | `/scan-shields/{id}` | ✅ 🔑 admin/oper | `updateScanShield` | ShieldDialog.vue |
| DELETE | `/scan-shields/{id}` | ✅ 🔑 admin/oper | `deleteScanShield` | ScanCenter.vue、ScanShields.vue |

调用方均在 `src/components/cloud-resource/`，由 CloudResourceManagement.vue（路由 `/cloud-resources`）以 6 个 Tab 装配：资产清单、告警规则、扫描检查、定时计划、屏蔽管理、配置管理（配置管理仅 admin；定时计划与屏蔽管理全角色可见、写操作按钮 admin/oper 显隐）。scope 三模式与「模式×字段」矩阵（后端 720634a 起显式校验，违规 400 Validation_Error 且 data.errors 指明字段；「携带」=非 null 且非空，空数组/空串视为未提供）：all 禁带任何条件字段；filtered 允许 resource_types/regions/keyword/excluded_resource_ids、禁带 resource_ids；selected 必填非空 resource_ids（≤1000，跨页勾选由资产清单 Tab 的 reserve-selection 攒 id）、允许 excluded_resource_ids、禁带其余条件字段。excluded_resource_ids = 反选例外，filtered 下自 720634a 起真实扣减候选集（720634a 之前 filtered 静默丢弃该字段），例外中落在筛选集合外的 id 无害。前端入口：资产清单「按当前筛选扫描」带入筛选条件；勾选列语义单一（只表示「指向这些行」），含义在扫描检查表单二选一——「按勾选资源」= 只要这些（selected），filtered 模式下开「作为排除例外」开关 = 除勾选外全扫（excluded_resource_ids，开关默认关、旁显勾选台数、开启后整行转警示色）；stats 口径守恒：total_filtered = covered_instance + covered_all + whitelisted + uncovered + suspected_covered。导出在扫描未成功时前端置灰（后端 409 兜底）。`GET /alarm-ns-type-map` 外壳为 `data.items`（不分页列表，无 pagination 字段）。

处置闭环 `/scan-shields`（§9）：屏蔽键为 (account_en_name, resource_id)，只服务「真豁免监控」的资源。POST 为 upsert 语义：同键已有记录时无论原状态（active/released/revoked）一律复活并返回原 id 与 201，「重新屏蔽」直接再 POST 即可。展示一律用 `effective_status`（active/expired/released/revoked）而非 `status`：「已到期」是派生态不落库（expired 行库内 status 仍 active）。PUT 仅 active 行可改，released/revoked 返回 400 引导走 POST 复活；`expires_at` 显式 null=转永久、`reason` 显式 null 视为未提供。失效三通道：资源释放自动 released（扫描 worker 判定前置）、到期派生 expired 重新浮出复核、手动 DELETE 置 revoked（软删留审计，幂等）。findings 行带读取侧派生的 `disposition`（new/shielded/expired），列表与导出的 `disposition` 参数缺省均为 `new,expired`（默认隐藏已屏蔽），前端筛选器显式传同值并让导出携带当前筛选态（所见即所得）；扫描详情的 `disposition_summary` 三桶实时派生、仅详情响应携带（列表行没有），ScanCenter 渲染最近扫描后需补拉一次 `getScan`。findings 行不带 shield id：ScanCenter 行内编辑/续期/解除前按键精确查询 `getScanShields({account_en_name, status:'all', resource_id, per_page:1})` 定位行（后端 05441e9 新增 `resource_id` 精确过滤参数，≤255 字符，与其余筛选 AND 叠加，无匹配返回空列表 200 非 404，到期派生行同样命中），替换旧「拉第一页 100 条页内找」的 >100 静默漏行写法。不能用 `status=active`：列表过滤按派生态会排除「到期待复核」行，而行内续期恰恰主要服务到期行（2026-12-15 实测踩坑后修正）；命中后再校验 effective_status ∈ {active, expired} 防竞态（released/revoked 视为未找到，走调用方刷新兜底）。ShieldDialog 为 ScanCenter 行内与「屏蔽管理」Tab 共用对话框（create=POST / edit=PUT）。

`GET /scans` 同样支持 `status` 过滤（语义同上；前端现有 getScans 消费方——接管进行中扫描、最近扫描渲染、仪表盘卡片、历史抽屉——都需要任意状态的最新记录，暂未消费该参数）。扫描任务 status 枚举仅 pending/running/success/failed：用户取消与线程崩溃均归 failed，**无 partial**（partial 只属于资产同步任务；扫描前置接受的「可用资产同步」含 success/partial 资产快照，系混淆源）；导出口径严格 `status=='success'`，其余 409。`PUT /alarm-ns-type-map/{id}` 可更新字段仅 namespace/resource_type_pattern/note（provider 不可改，携带被静默忽略，与前端「编辑时厂商不可改」UI 一致）。`GET /scan-profiles` 响应行 = id/name/provider/account_en_name（null=云级默认）/config/is_active/created_by/created_at/updated_at + 标准外壳；created_by/created_at/updated_at 已由 ScanConfig 列表消费（46000f6 增三列）。`GET /scan-profiles/resolve?account=<en_name>`（后端 05a294b）返回该账号当前实际生效的 profile 与来源 `data={account_en_name, provider, resolved: profile行|null（null=空配置不过滤）, source: account/provider_default/none}`，与扫描时自动解析（账号级 active → 云级默认 active → 空配置）严格同源，前端用它替代「拉全列表自行推断」，在 ScanConfig 选中账号时展示「当前生效」横幅（账号级绿标/云级默认黄标/空配置灰标），profile 增删改后同步刷新。

定时扫描计划 `/scan-schedules`：每账号最多一条，同账号重复 409。计划不是任务：调度器 tick 固定 60s 粒度，到期以计划创建人身份发起普通扫描（与手动 `POST /scans` 同管线，进度/取消/导出/历史全复用）。到期语义：`last_run_at` 为空即视为到期，启用状态下新建后约 1 分钟内首次触发（创建对话框有文案警示）。`last_status` 三态前端徽标：`triggered` 绿「已触发」/ `skipped_in_flight` 灰「跳过 · 扫描运行中」（正常现象非错误）/ `error` 红「失败」+ tooltip 展示 `last_error` 与引导「请先完成资产与规则同步」；`null` 显示「尚未触发」。PUT 语义：`profile_id`/`scope` 显式 null=恢复自动解析/默认范围，`enabled`/`interval_minutes` 显式 null 视为未提供。前端 v1 收窄两处：不做 scope 编辑（创建不传走默认全量，编辑不提交保持原值）；间隔默认 1440 分钟（运维习惯：监控扫描一般 1 天）。单条 `GET /scan-schedules/{id}` 前端无调用方，未封装。

## 十二、schedulerApi.js → 后端 scheduler 模块

后端文档：`scheduler_api.md`。平台内置进程内调度器（APScheduler 单进程，随平台启停），承载邮件轮询与定时扫描 tick 两类常驻任务；本 service 只覆盖全局配置接口，定时扫描计划见第十一节。

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| GET | `/scheduler/settings` | ✅ 🔑 admin/oper | `getSettings` | email/SchedulerSettings.vue；email/MailboxManagement.vue（健康度判定，silent） |
| PUT | `/scheduler/settings` | ✅ 🔑 admin/oper | `updateSettings` | email/SchedulerSettings.vue |

契约要点：GET `data` 为 `{ email_poll_enabled, email_poll_interval_seconds, error_notify_bot_id, updated_at }`；`updated_at=null` 表示从未修改过（配置行不存在），其余字段为出厂默认（true / 60 / null），GET 无副作用不落库。PUT 三字段至少提供一个有效字段否则 400 `Validation_Error`；`email_poll_interval_seconds` 范围 5-3600；`error_notify_bot_id` 必须指向存在的机器人（候选拉 `GET /notification-bots`），显式传 null=清除（恢复仅记日志）；未提供字段保持原值；修改即时生效（服务端对轮询任务改期/暂停/恢复），无需重启。

前端约定：配置面板放 EmailMonitor「轮询设置」Tab（仅 admin/oper 显示页签，UI 门禁，真实校验在后端）；MailboxManagement 以 `silent:true` 静默拉取配置做邮箱健康度判定，普通角色 403 时降级不弹错（见第七节）。

## 十三、smtpApi.js → 后端 smtp 模块

后端文档：`smtp_api.md`。SMTP 发信配置管理（DB 表 smtp_settings），服务「创建用户/重置密码」的触发式凭据邮件（见第一节）。**全部端点仅 admin**（oper/user 访问 403，比通知机器人更严）；入口在头像下拉「SMTP 发信配置」（仅 admin 显示），路由 `/smtp-settings`。

| 方法 | URL | 后端 | service 方法 | 调用方 |
|---|---|---|---|---|
| GET | `/smtp-settings` | ✅ 🔑 admin | `getSettings` | SmtpSettingsManagement.vue |
| POST | `/smtp-settings` | ✅ 🔑 admin | `createSetting` | SmtpSettingsManagement.vue |
| PUT | `/smtp-settings/{id}` | ✅ 🔑 admin | `updateSetting` | SmtpSettingsManagement.vue（对话框 + 行内启用开关单字段） |
| DELETE | `/smtp-settings/{id}` | ✅ 🔑 admin | `deleteSetting` | SmtpSettingsManagement.vue（硬删除，确认框警示不可恢复） |
| POST | `/smtp-settings/{id}/test` | ✅ 🔑 admin | `testSetting` | SmtpSettingsManagement.vue（同步测试发信） |

契约要点：列表恒 id 升序，query 支持 `page`/`per_page`(1-100)/`is_active`；`password` 只写入、任何响应**永不回显**（无该键），更新时空串或未提供 = 不修改（编辑表单 placeholder「留空则保持不变」）；`from_name` 显式 null/空串 = 清空显示名；PUT 一个字段都不传（`{}`）→ 400「至少提供一个要修改的字段」（前端恒传表单字段，不触发）。**发信配置选取规则：凭据邮件总是使用第一条 `is_active=true`（按 id 升序）的配置**，页面顶部 alert 明示。测试发信：`to` 必填（`subject` ≤200 / `content` ≤2000 可选，缺省用后端默认文案），成功 `data={status:'sent',to}`；失败 400 `Validation_Error`，message 为中文原因（SMTP 认证失败…/收件人地址被拒绝…/发件地址被拒绝…/连接超时/服务器拒绝发送：…/无法连接 SMTP 服务器…），拦截器直接 toast，前端不硬编码任何 SMTP 错误文案。

## 十四、不可用的外部链路

以下链路不属于 intetool-backend，实现已从本仓库移除，不要重新引入：

| 链路 | 现状与原因 |
|---|---|
| `cdnApi.js` + `CDNBandwidth.vue`（整页） | InteTool 后端无 `POST /cdn_bandwidth`；原目标 `/cdn-api` 是另一台内部服务器；旧 service 还自建了与 `api.js` 重复的 axios 实例和拦截器 |
| `bandwidthApi.fetchSpecialRegions` | 原 `GET /bwp/regions`（baseURL `/bandwidth-special`）在后端无对应路由 |
| `bandwidthApi.getBandwidthList` 腾讯云分支 | 原 `POST /bwp`（baseURL `/bandwidth-special`）指向另一台内部服务器，后端无此接口 |

`vue.config.js` 的 devServer 只保留 `/api` 一条代理；`/cdn-api`、`/bandwidth-special` 不存在。

## 维护约定

- 新增或修改 `src/services/*` 的请求定义，同步更新本表对应段落。
- 后端接口有破坏性变更时，先查后端 `docs/*_api.md` 与后端 git log（subject 带 `[重要]` 的即破坏性变更）确认迁移动作；改完更新本表对应段落，并在 commit body 注明涉及页面。
- 「后端」列以后端仓库 `app/routes/*.py` 实际注册路由为准，不以文档为准（文档可能滞后）。
- 「调用方」列以组件内 `xxxApi.method` 的实际引用为准，注意排除注释掉的代码。