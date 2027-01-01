// 时间展示统一工具测试（第 1 层）。固定 TZ=UTC 让本地时间断言确定。
process.env.TZ = 'UTC'
import { describe, it, expect } from 'vitest'
import { fmtTime, fmtDateTime } from '@/utils/datetime'

describe('fmtTime', () => {
  it('falsy 兜底 -', () => {
    for (const v of [null, undefined, '', 0, false]) {
      expect(fmtTime(v)).toBe('-')
    }
  })

  it('有效时间返回 zh-CN 本地时间串', () => {
    const v = '2027-01-01T19:19:50Z'
    expect(fmtTime(v)).toBe(new Date(v).toLocaleString('zh-CN'))
    expect(fmtTime(v)).toContain('2027')
  })

  it('locale 钉死 zh-CN（斜杠日期格式）', () => {
    expect(fmtTime('2027-01-01T19:19:50Z')).toMatch(/2027\/1\/1/)
  })
})

describe('fmtDateTime', () => {
  it('falsy 兜底 -', () => {
    for (const v of [null, undefined, '', 0, false]) {
      expect(fmtDateTime(v)).toBe('-')
    }
  })

  it('非法日期兜底 -（修复原 RamUserQuery 渲染 NaN 串）', () => {
    expect(fmtDateTime('not-a-date')).toBe('-')
    expect(fmtDateTime('2027-13-45T99:99:99Z')).toBe('-')
  })

  it('有效时间返回补零 YYYY-MM-DD HH:mm:ss（TZ=UTC，RamUserQuery 导出用）', () => {
    expect(fmtDateTime('2027-01-01T19:19:50Z')).toBe('2027-01-01 19:19:50')
    expect(fmtDateTime('2027-06-15T08:05:03Z')).toBe('2027-06-15 08:05:03')
  })

  it('格式恒为补零可排序串', () => {
    expect(fmtDateTime('2027-01-01T19:19:50Z')).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
  })
})