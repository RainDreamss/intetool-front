import request from './api'

// SMTP 发信配置（后端 0d334c1，docs/smtp_api.md）：全部端点仅 admin（oper/user 访问 403，
// 由 api.js 拦截器统一 toast message）。
// 安全契约：password（密码/授权码）只写入、任何响应永不回显（无 password 键）；
// 更新时 password 空串或未提供 = 不修改；from_name 显式 null/空串 = 清空显示名。
// 发信配置选取规则：凭据邮件（创建用户/重置密码 notify_email=true）总是使用
// 第一条 is_active=true 的配置（按 id 升序），多条启用时只有 id 最小的生效。
const smtpApi = {
  // 分页列表（恒 id 升序）；params: { page?, per_page?(1-100), is_active? }
  getSettings(params = {}) {
    return request({
      url: '/smtp-settings',
      method: 'get',
      params
    })
  },

  // 创建（201）；data: { name*, host*, port?(默认465), security_mode?(ssl/starttls/none，默认ssl),
  //                      username*, password*, from_name?, is_active?(默认true) }
  createSetting(data) {
    return request({
      url: '/smtp-settings',
      method: 'post',
      data
    })
  },

  // 部分更新；一个字段都不传（{}）→ 400「至少提供一个要修改的字段」；不存在 → 404
  updateSetting(settingId, data) {
    return request({
      url: `/smtp-settings/${settingId}`,
      method: 'put',
      data
    })
  },

  // 硬删除（不可恢复，调用前必须确认框）；成功 message「已删除」；不存在 → 404
  deleteSetting(settingId) {
    return request({
      url: `/smtp-settings/${settingId}`,
      method: 'delete'
    })
  },

  // 同步测试发信；data: { to*, subject?(≤200，缺省「[InteTool] SMTP 测试邮件」), content?(≤2000) }
  // 成功 data={status:'sent',to}；失败 400 Validation_Error，message 为中文原因
  // （SMTP 认证失败…/收件人地址被拒绝…/连接超时…/无法连接 SMTP 服务器…），拦截器直接 toast
  testSetting(settingId, data) {
    return request({
      url: `/smtp-settings/${settingId}/test`,
      method: 'post',
      data
    })
  }
}

export default smtpApi
