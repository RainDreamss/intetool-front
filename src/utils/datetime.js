// 时间展示统一工具。2027-01-01 先从 cloud-resource 六面板抽出（语义等价），
// 同日全站收敛：邮件五面板、SMTP、Dashboard、RamUserQuery 的重复实现一并迁入。
//
// fmtTime(v, empty='-')：falsy 返回 empty，否则 zh-CN 本地时间串（如 2027/1/1 19:19:50）。
//   empty 参数化供 Dashboard 用 '—' 兜底，其余默认 '-'。locale 钉死 zh-CN，不随浏览器语言变化。
//   调用方若在模板自带 falsy 守卫（如 ScanSchedules 的 last_run_at 三目），守卫优先。
// fmtDateTime(v)：falsy 或非法日期返回 '-'，否则补零 YYYY-MM-DD HH:mm:ss（可排序）。
//   RamUserQuery 表格与 Excel 导出共用；非法日期兜底 '-' 修复原实现 try/catch 兜不住
//   Invalid Date 而渲染 NaN 串的问题。
export const fmtTime = (v, empty = '-') => (v ? new Date(v).toLocaleString('zh-CN') : empty)

export const fmtDateTime = (v) => {
  if (!v) return '-'
  const d = new Date(v)
  if (isNaN(d.getTime())) return '-'
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}