import request from './api'

// 调度器全局配置（后端 docs/scheduler_api.md，对应后端 afbb4d7 / 790ff30）。
// 平台内置进程内调度器，承载邮件轮询与定时扫描 tick 两类常驻任务；
// 本 service 只覆盖全局配置接口，定时扫描计划见 alarmScanApi.js 的 scan-schedules 组。
const schedulerApi = {
  // GET data: { email_poll_enabled, email_poll_interval_seconds, error_notify_bot_id, updated_at }
  // updated_at=null 表示从未修改过，其余字段为出厂默认（true / 60 / null），GET 不落库。
  // 读写均需 admin/oper；普通角色 403。顺带取轮询间隔做展示的场景（如邮箱健康度）
  // 传 silent:true，403 不弹错、由调用方降级
  getSettings(options = {}) {
    return request({
      url: '/scheduler/settings',
      method: 'get',
      silent: options.silent === true
    })
  },

  // 三字段均可选但至少提供一个有效字段（否则 400 Validation_Error）；
  // email_poll_interval_seconds 范围 5-3600；error_notify_bot_id 必须指向存在的机器人，
  // 显式传 null=清除（恢复为仅记日志）。修改即时生效，无需重启后端
  updateSettings(data) {
    return request({
      url: '/scheduler/settings',
      method: 'put',
      data
    })
  }
}

export default schedulerApi
