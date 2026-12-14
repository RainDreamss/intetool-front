import request from './api'

// 告警规则（后端 docs/alarm_rule_api.md）
// 任务模型同资产模块：startSync 202 + 任务行，轮询 getSync 至终态。
// 注意：任务行带 warning 字段，status=success 时也可能有值（0 规则权限提示 / PARSE_ERROR 提示），
// 前端必须以非阻断警示条展示，不能静默。
const alarmRuleApi = {
  // 发起规则同步（admin/oper）；data: { account, page_size?, sleep_seconds? }
  startSync(data) {
    return request({
      url: '/alarm-rules/sync',
      method: 'post',
      data
    })
  },

  // 同步历史（分页外壳）；params: { account?, status?, page?, per_page? }
  // status 单值过滤 pending/running/success/failed（后端 1583314，空串等价不传，非法值 400）
  getSyncs(params = {}) {
    return request({
      url: '/alarm-rules/syncs',
      method: 'get',
      params
    })
  },

  // 同步任务详情（轮询端点）
  getSync(syncId) {
    return request({
      url: `/alarm-rules/syncs/${syncId}`,
      method: 'get'
    })
  },

  // 取消同步（协作式；已结束任务返回 409）
  cancelSync(syncId) {
    return request({
      url: `/alarm-rules/syncs/${syncId}/cancel`,
      method: 'post'
    })
  },

  // 规则列表（分页外壳）；params: { account, namespace?, keyword?, enabled?, page?, per_page? }
  getRules(params = {}) {
    return request({
      url: '/alarm-rules',
      method: 'get',
      params
    })
  }
}

export default alarmRuleApi
