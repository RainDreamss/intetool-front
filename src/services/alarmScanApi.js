import request, { download } from './api'

// 告警扫描 + 扫描 profile + Namespace↔类型映射（后端 docs/alarm_scan_api.md）
// 扫描为后台任务（通常秒级）：createScan 202 + 任务行，轮询 getScan 至终态。
// 发起前置条件：账号已有可用资产同步（success/partial）+ 成功规则同步（success），否则 400。
const alarmScanApi = {
  // 发起扫描（admin/oper）；data: { account, profile_id?, scope? }
  // scope 三模式：{mode:'all'} / {mode:'filtered', resource_types?, regions?, keyword?}
  //              / {mode:'selected', resource_ids(≤1000), excluded_resource_ids?}
  createScan(data) {
    return request({
      url: '/scans',
      method: 'post',
      data
    })
  },

  // 扫描历史（分页外壳）；params: { account?, status?, page?, per_page? }
  // status 单值过滤 pending/running/success/failed（后端 1583314，空串等价不传，非法值 400）
  getScans(params = {}) {
    return request({
      url: '/scans',
      method: 'get',
      params
    })
  },

  // 扫描详情（轮询端点；完成后 stats 含 total_filtered/uncovered/suspected_covered 等，口径守恒）
  getScan(scanId) {
    return request({
      url: `/scans/${scanId}`,
      method: 'get'
    })
  },

  // 取消扫描（协作式；已结束任务返回 409）
  cancelScan(scanId) {
    return request({
      url: `/scans/${scanId}/cancel`,
      method: 'post'
    })
  },

  // 扫描结果明细（分页外壳）；params: { finding_type?(UNCOVERED/SUSPECTED_COVERED), resource_type?, region?, keyword?, disposition?, page?, per_page? }
  // disposition: 逗号分隔多值 new/shielded/expired，缺省=后端默认 new,expired（默认隐藏已屏蔽）；
  // 每行返回 disposition 派生字段（按当前屏蔽状态实时派生，不落 finding 行，见 alarm_scan_api.md §9）
  getFindings(scanId, params = {}) {
    return request({
      url: `/scans/${scanId}/findings`,
      method: 'get',
      params
    })
  },

  // 导出 Excel：文件流不走 JSON 外壳，经 api.js 的 download 通道触发浏览器保存并 resolve 文件名。
  // params: { finding_type?, disposition? }；disposition 缺省与列表一致为 new,expired，
  // 导出应携带列表当前筛选态（所见即所得）；扫描未成功（pending/running/failed）后端 409，前端应提前置灰按钮。
  exportFindings(scanId, params = {}) {
    return download(`/scans/${scanId}/export`, params, '扫描结果.xlsx')
  },

  // ---- 扫描 profile（过滤配置）：查询全角色，写操作仅 admin ----

  // params: { provider?, account?, page?, per_page? }
  getProfiles(params = {}) {
    return request({
      url: '/scan-profiles',
      method: 'get',
      params
    })
  },

  // 账号当前实际生效的过滤配置与来源（后端 05a294b，docs/alarm_scan_api.md §4）：
  // 与扫描时自动解析严格同源（账号级 active → 云级默认 active → 空配置），只读、登录即可。
  // 返回 data: { account_en_name, provider, resolved: profile行|null（null=空配置不过滤）,
  //             source: 'account'|'provider_default'|'none' }
  resolveProfile(accountEnName) {
    return request({
      url: '/scan-profiles/resolve',
      method: 'get',
      params: { account: accountEnName }
    })
  },

  // data: { name, provider, account_en_name?(省略=云级默认), is_active, config }；同三元组重名 409
  createProfile(data) {
    return request({
      url: '/scan-profiles',
      method: 'post',
      data
    })
  },

  // data: { name?, is_active?, config? }；config 整体替换
  updateProfile(id, data) {
    return request({
      url: `/scan-profiles/${id}`,
      method: 'put',
      data
    })
  },

  deleteProfile(id) {
    return request({
      url: `/scan-profiles/${id}`,
      method: 'delete'
    })
  },

  // ---- 定时扫描计划（后端 cd069e5，docs/alarm_scan_api.md 第 8 章）----
  // 每账号最多一条；计划不是任务，到点由调度器以创建人身份走 POST /scans 同一管线。
  // 查询全角色，写操作 admin/oper。调度 tick 固定 60s 粒度，新建计划 last_run_at 为空
  // 即视为到期：启用状态下保存后约一分钟内就会首次触发

  // params: { account?, page?, per_page? }；标准 items+pagination 外壳
  getScanSchedules(params = {}) {
    return request({
      url: '/scan-schedules',
      method: 'get',
      params
    })
  },

  // 单条 GET /scan-schedules/{id} 前端无调用方（列表已覆盖），按无死代码约定不封装

  // data: { account(必填，不存在 404), interval_minutes(必填 5-10080), profile_id?, scope?, enabled? }
  // 同账号重复 409
  createScanSchedule(data) {
    return request({
      url: '/scan-schedules',
      method: 'post',
      data
    })
  },

  // data: { enabled?, interval_minutes?, profile_id?, scope? } 至少一个有效字段；
  // profile_id/scope 显式 null=恢复自动解析/默认范围；enabled/interval_minutes 显式 null 视为未提供
  updateScanSchedule(id, data) {
    return request({
      url: `/scan-schedules/${id}`,
      method: 'put',
      data
    })
  },

  deleteScanSchedule(id) {
    return request({
      url: `/scan-schedules/${id}`,
      method: 'delete'
    })
  },

  // ---- 扫描屏蔽（后端 591ecff，docs/alarm_scan_api.md §9：处置闭环）----
  // 屏蔽键 (account_en_name, resource_id)，只服务「真豁免监控」的资源。失效三通道：
  // 资源释放自动置 released；expires_at 到期派生 expired（不落库，库内 status 仍 active）；
  // DELETE 置 revoked。GET 全角色，写操作 admin/oper。
  // 展示一律用 effective_status（active/expired/released/revoked），不要直接用 status

  // params: { account_en_name?, status?(active/expired/released/revoked/all，默认 all),
  //           resource_id?(精确匹配 ≤255 字符，按键定位单行，后端 05441e9；无匹配空列表 200 非 404), page?, per_page? }
  getScanShields(params = {}) {
    return request({
      url: '/scan-shields',
      method: 'get',
      params
    })
  },

  // POST = upsert：同 (account, resource_id) 已有记录时无论原状态一律复活（覆盖 reason/expires_at、
  // 置 active、返回原 id 与 201），「重新屏蔽」直接再 POST，不必先查旧记录。
  // data: { account_en_name(必填，账号不存在 404), resource_id(必填，须为该账号 active 资产否则 400),
  //         resource_name?(缺省后端取当前资产名), reason(必填非空), expires_at?(null/缺省=永久，非空须晚于当前) }
  createScanShield(data) {
    return request({
      url: '/scan-shields',
      method: 'post',
      data
    })
  },

  // data: { reason?, expires_at?, resource_name? } 至少提供一个，否则 400；
  // expires_at 显式 null=转永久；reason 显式 null 视为未提供（NOT NULL 列）；resource_name 显式 null=清空快照。
  // 仅 active 行可改（含派生 expired）；released/revoked → 400，引导走 POST 复活
  updateScanShield(id, data) {
    return request({
      url: `/scan-shields/${id}`,
      method: 'put',
      data
    })
  },

  // 手动解除（软删置 revoked，行保留供审计与复活；重复 DELETE 幂等 200）；资源立即回到 findings 的 new 态
  deleteScanShield(id) {
    return request({
      url: `/scan-shields/${id}`,
      method: 'delete'
    })
  },

  // ---- Namespace↔资源类型映射：查询全角色（不分页），写操作仅 admin ----

  // params: { provider? }
  getNsTypeMap(params = {}) {
    return request({
      url: '/alarm-ns-type-map',
      method: 'get',
      params
    })
  },

  // data: { provider, namespace, resource_type_pattern(SQL LIKE 通配), note? }；同三元组重复 409
  createNsTypeMap(data) {
    return request({
      url: '/alarm-ns-type-map',
      method: 'post',
      data
    })
  },

  updateNsTypeMap(id, data) {
    return request({
      url: `/alarm-ns-type-map/${id}`,
      method: 'put',
      data
    })
  },

  deleteNsTypeMap(id) {
    return request({
      url: `/alarm-ns-type-map/${id}`,
      method: 'delete'
    })
  }
}

export default alarmScanApi
