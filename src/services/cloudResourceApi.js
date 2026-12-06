import request from './api'

// 云资产清单（后端 docs/cloud_resource_api.md）
// 任务模型：startSync 返回 202 + 任务行，用 utils/taskPoll.js 轮询 getSync 至终态
const cloudResourceApi = {
  // 发起资产刷新（admin/oper）；data: { account, page_size?, sleep_seconds? }
  startSync(data) {
    return request({
      url: '/resources/sync',
      method: 'post',
      data
    })
  },

  // 同步历史（分页外壳 data.items + data.pagination）；params: { account?, page?, per_page? }
  getSyncs(params = {}) {
    return request({
      url: '/resources/syncs',
      method: 'get',
      params
    })
  },

  // 同步任务详情（轮询端点）
  getSync(syncId) {
    return request({
      url: `/resources/syncs/${syncId}`,
      method: 'get'
    })
  },

  // 取消同步（协作式，生效可能延迟；已结束任务返回 409）
  cancelSync(syncId) {
    return request({
      url: `/resources/syncs/${syncId}/cancel`,
      method: 'post'
    })
  },

  // 资产概览：active/gone 计数 + by_type/by_region 分布 + latest_sync（最近一次可用同步，可能为 null）
  getSummary(params = {}) {
    return request({
      url: '/resources/summary',
      method: 'get',
      params
    })
  },

  // 资产明细分页；params: { account, resource_type?, region?, keyword?, status?(active/gone/all), page?, per_page? }
  getResources(params = {}) {
    return request({
      url: '/resources',
      method: 'get',
      params
    })
  }
}

export default cloudResourceApi
