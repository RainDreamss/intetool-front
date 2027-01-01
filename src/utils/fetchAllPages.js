// 逐页拉全共享工具（2027-01-02 方案 A，后端分页契约全量盘点后用户拍板）。
// 用途：下拉候选 / ID→名字映射 / 行定位等「预取全量」场景，替换只拉第一页 100 条
// 的写法——实体数超 100 时旧写法静默缺漏。管理页自身的分页列表（el-pagination
// 用户翻页）不适用本工具。
//
// 契约：
// - fetcher 为 src/services/* 的方法，返回拦截器解包后的外壳 {code, data:{items, pagination}}
//   （不要再 .data 一次）；本工具循环 page=1 起调用 fetcher({...params, page, per_page: pageSize})。
// - 终止条件取首页响应的 data.pagination.total_pages；total=0 / 空 items 返回 []。
// - 安全阀（本方案灵魂，吸取 hosts 导出漏行事故教训）：total_pages > maxPages 时 throw，
//   message 含实体规模信息，绝不静默截断。50 页 × 100 条 = 5000 条，属 should-never-happen
//   防御；调用方 catch 按现有约定处理（console.error + 状态清理），不加用户弹窗
//   （API 错误提示唯一出口仍是 api.js 拦截器，本工具的 throw 是本地防御不是接口错误）。
// - fetcher reject 原样上抛，交调用方既有 catch。
// - pagination 缺失（非标准外壳）按单页处理，只取首页 items。
export async function fetchAllPages(fetcher, params = {}, { pageSize = 100, maxPages = 50 } = {}) {
  const first = await fetcher({ ...params, page: 1, per_page: pageSize })
  const items = [...(first.data?.items || [])]
  if (items.length === 0) return []

  const pagination = first.data?.pagination || {}
  const totalPages = Number(pagination.total_pages) || 1
  if (totalPages > maxPages) {
    const total = pagination.total ?? '未知'
    throw new Error(
      `预取规模超出安全阀：共 ${total} 条 / ${totalPages} 页（每页 ${pageSize} 条），上限 ${maxPages} 页。` +
      '请改用后端精确过滤或分页加载，禁止静默截断'
    )
  }

  for (let page = 2; page <= totalPages; page++) {
    const res = await fetcher({ ...params, page, per_page: pageSize })
    items.push(...(res.data?.items || []))
  }
  return items
}

export default fetchAllPages