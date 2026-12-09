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

  // 扫描历史（分页外壳）；params: { account?, page?, per_page? }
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

  // 扫描结果明细（分页外壳）；params: { finding_type?(UNCOVERED/SUSPECTED_COVERED), resource_type?, region?, keyword?, page?, per_page? }
  getFindings(scanId, params = {}) {
    return request({
      url: `/scans/${scanId}/findings`,
      method: 'get',
      params
    })
  },

  // 导出 Excel：文件流不走 JSON 外壳，经 api.js 的 download 通道触发浏览器保存并 resolve 文件名。
  // params: { finding_type? }；扫描未成功（pending/running/failed）后端 409，前端应提前置灰按钮。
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
