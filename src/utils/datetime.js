// 时间展示统一工具。2027-01-01 从 cloud-resource 六个面板的重复实现抽出
//（4 份 fmtTime + 2 份 formatDate，语义完全等价，无需参数化）。
// 语义：falsy → '-'；否则 zh-CN 本地时间串（如 2027/1/1 19:19:50）。
// 注意：调用方若在模板里自带 falsy 守卫（如 ScanSchedules 的 last_run_at 三目），
// 守卫优先，本函数的 '-' 兜底只在无守卫处生效。
export const fmtTime = (v) => (v ? new Date(v).toLocaleString('zh-CN') : '-')
