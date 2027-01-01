// fetchAllPages 逐页拉全工具测试（第 1 层，零网络，fetcher 用 vi.fn 模拟外壳响应）
// 安全阀是方案灵魂（hosts 导出漏行事故教训）：超 maxPages 必须 throw，绝不静默截断。
import { describe, it, expect, vi } from 'vitest'
import { fetchAllPages } from '@/utils/fetchAllPages'

const shell = (items, pagination) => ({
  code: 'success',
  message: '成功',
  data: { items, pagination },
  trace_id: 'trace-fake'
})
const pag = (total, totalPages) => ({ page: 1, per_page: 100, total, total_pages: totalPages })

describe('fetchAllPages', () => {
  it('多页累积：按首页 total_pages 逐页拉全，params 透传且 page/per_page 逐页递增', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(shell([{ id: 1 }, { id: 2 }], pag(5, 3)))
      .mockResolvedValueOnce(shell([{ id: 3 }, { id: 4 }], pag(5, 3)))
      .mockResolvedValueOnce(shell([{ id: 5 }], pag(5, 3)))
    const items = await fetchAllPages(fetcher, { provider: 'aliyun' })
    expect(items.map(i => i.id)).toEqual([1, 2, 3, 4, 5])
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(fetcher.mock.calls[0][0]).toEqual({ provider: 'aliyun', page: 1, per_page: 100 })
    expect(fetcher.mock.calls[1][0]).toEqual({ provider: 'aliyun', page: 2, per_page: 100 })
    expect(fetcher.mock.calls[2][0]).toEqual({ provider: 'aliyun', page: 3, per_page: 100 })
  })

  it('单页：total_pages=1 只调一次', async () => {
    const fetcher = vi.fn().mockResolvedValue(shell([{ id: 1 }], pag(1, 1)))
    expect(await fetchAllPages(fetcher)).toEqual([{ id: 1 }])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('空结果：total=0 / 空 items 返回 []，只调一次', async () => {
    const fetcher = vi.fn().mockResolvedValue(shell([], pag(0, 0)))
    expect(await fetchAllPages(fetcher)).toEqual([])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('安全阀：total_pages 超 maxPages 抛错（含实体规模信息），不再拉后续页', async () => {
    const fetcher = vi.fn().mockResolvedValue(shell([{ id: 1 }], pag(5100, 51)))
    await expect(fetchAllPages(fetcher)).rejects.toThrow(/5100.*51.*50/)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('安全阀：maxPages 可定制，恰等于上限不抛', async () => {
    const overFetcher = vi.fn().mockResolvedValue(shell([{ id: 1 }], pag(3, 3)))
    await expect(fetchAllPages(overFetcher, {}, { maxPages: 2 })).rejects.toThrow(/安全阀/)

    const exactFetcher = vi.fn()
      .mockResolvedValueOnce(shell([{ id: 1 }], pag(3, 3)))
      .mockResolvedValueOnce(shell([{ id: 2 }], pag(3, 3)))
      .mockResolvedValueOnce(shell([{ id: 3 }], pag(3, 3)))
    const items = await fetchAllPages(exactFetcher, {}, { maxPages: 3 })
    expect(items).toHaveLength(3)
    expect(exactFetcher).toHaveBeenCalledTimes(3)
  })

  it('pageSize 定制透传为 per_page', async () => {
    const fetcher = vi.fn().mockResolvedValue(shell([{ id: 1 }], pag(1, 1)))
    await fetchAllPages(fetcher, {}, { pageSize: 20 })
    expect(fetcher.mock.calls[0][0].per_page).toBe(20)
  })

  it('fetcher reject 原样上抛（同一错误对象，不包装不吞）', async () => {
    const apiError = Object.assign(new Error('登录已过期'), { name: 'ApiError', httpStatus: 401 })
    const fetcher = vi.fn().mockRejectedValue(apiError)
    await expect(fetchAllPages(fetcher)).rejects.toBe(apiError)
  })

  it('中途页 reject 原样上抛，已拉部分不返回', async () => {
    const apiError = new Error('网络异常')
    const fetcher = vi.fn()
      .mockResolvedValueOnce(shell([{ id: 1 }], pag(2, 2)))
      .mockRejectedValueOnce(apiError)
    await expect(fetchAllPages(fetcher)).rejects.toBe(apiError)
  })

  it('pagination 缺失（非标准外壳）按单页处理，只取首页 items', async () => {
    const fetcher = vi.fn().mockResolvedValue({ code: 'success', data: { items: [{ id: 1 }] } })
    expect(await fetchAllPages(fetcher)).toEqual([{ id: 1 }])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('首页 items 为空即返回 []，不触发安全阀也不拉后续页', async () => {
    const fetcher = vi.fn().mockResolvedValue(shell([], pag(0, 99)))
    expect(await fetchAllPages(fetcher)).toEqual([])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})