import request from './api'

// 后端 cloud_monitor 模块仅支持阿里云 / 华为云 / 火山引擎（见后端 docs/cloud_monitor_api.md）。
// 迁移历史：/bwp/v2 → /cloud-monitor（2026-11-21）→ /cloud-monitor/bandwidth-rank（2026-11-28，
// 后端第十六批子路径化，模块根 /cloud-monitor 现返回 404，不要再调用）。
// /bwp/packages → /cloud-monitor/packages（2026-11-21，此后未变）。
// 两接口自 2026-11-28（第十四批）起强制 Bearer 鉴权，未带 token 返回 401，由 api.js 拦截器统一弹登录框。
// 请求与响应字段结构历次变更均不变，只改 URL。
// 腾讯云分支已移除：原走 /bandwidth-special 打另一台内部服务器，新后端无对应接口。
const bandwidthApi = {
  // 带宽排行查询
  getBandwidthList: (data) => request({
    url: '/cloud-monitor/bandwidth-rank',
    method: 'post',
    data
  }),
  fetchAccounts: () => request({
    url: '/cloud-accounts',
    method: 'get',
    params: { page: 1, per_page: 100 }
  }),
  fetchRegions: () => request({
    url: '/cloud-tools/aliyun/regions',
    method: 'get'
  }),
  fetchVolcengineRegions: () => request({
    url: '/cloud-tools/volcengine/regions',
    method: 'get'
  }),
  // 获取共享带宽包列表（阿里云/火山云需带 region_id，华为云无需地域）
  fetchPackages: (data) => request({
    url: '/cloud-monitor/packages',
    method: 'post',
    data
  })
}

export default bandwidthApi
