// 图表配色的唯一定义处：与 src/styles/theme.css 的品牌/功能色保持一致。
// echarts 的 option 拿不到 CSS 变量，故在此以字面量集中维护；改色时两处同步。
export const CHART_PALETTE = [
  '#409eff',
  '#67c23a',
  '#e6a23c',
  '#f56c6c',
  '#909399',
  '#b37feb',
  '#36cfc9'
]

// 暗色下用提亮一档的同色系，保证深底上的对比度
export const CHART_PALETTE_DARK = [
  '#79bbff',
  '#95d475',
  '#eebe77',
  '#f89898',
  '#a6a9ad',
  '#c6a2f0',
  '#66d4e0'
]

// 图表随主题取色：echarts option 读不了 CSS 变量，由组件按 themeState.mode 调用
export const chartThemeColors = (mode) => (mode === 'dark'
  ? { palette: CHART_PALETTE_DARK, pieBorder: '#1d1e1f', textColor: '#cfd3dc', axisLine: '#414243' }
  : { palette: CHART_PALETTE, pieBorder: '#ffffff', textColor: '#606266', axisLine: '#dcdfe6' })
