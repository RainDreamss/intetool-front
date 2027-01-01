// 时间展示统一工具。2027-01-01 从 cloud-resource 六面板抽出，同日全站收敛：
// 邮件面板（除通知机器人）、SMTP、Dashboard、RamUserQuery 表格的重复实现一并迁入。
//
// fmtTime(v)：falsy 返回 '-'，否则 zh-CN 本地时间串（如 2027/1/1 19:19:50）。
//   locale 钉死 zh-CN。调用方若在模板自带 falsy 守卫（如 ScanSchedules 的 last_run_at 三目），守卫优先。
//   例外：通知机器人页有意用动态浏览器 locale（toLocaleString() 不传语言，英文环境英文格式、
//   中文环境中文格式），保留其本地 formatDate，不并入本函数（用户拍板保留动态）。
// fmtDateTime(v)：falsy 或非法日期返回 '-'，否则补零 YYYY-MM-DD HH:mm:ss（可排序）。
//   RamUserQuery Excel 导出专用（补零格式在 Excel 里按文本排序正确）；其表格展示已统一用 fmtTime。
//   非法日期兜底 '-' 修复原实现 try/catch 兜不住 Invalid Date 而渲染 NaN 串的问题。
export const fmtTime = (v) => (v ? new Date(v).toLocaleString('zh-CN') : '-')

export const fmtDateTime = (v) => {
  if (!v) return '-'
  const d = new Date(v)
  if (isNaN(d.getTime())) return '-'
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}