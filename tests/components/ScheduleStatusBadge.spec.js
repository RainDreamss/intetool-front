// 定时计划 last_status 徽标组件测试（第 2 层，mock service 响应）
// triggered / skipped_in_flight / error 已分别于 2026-12-12 / 2026-12-15 / 2027-01-01 真机验证
//（error 态用临时无前置假账号 err_badge_smoke + enabled 5 分钟计划自然触发，验毕即删）；
// 四态仍用 mock 覆盖，锁定徽标文案与颜色不回退。
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import alarmScanApi from '@/services/alarmScanApi'
import ScanSchedules from '@/components/cloud-resource/ScanSchedules.vue'

vi.mock('@/services/alarmScanApi', () => ({
  default: {
    getScanSchedules: vi.fn(),
    getProfiles: vi.fn(),
    createScanSchedule: vi.fn(),
    updateScanSchedule: vi.fn(),
    deleteScanSchedule: vi.fn()
  }
}))

// jsdom 缺少 ResizeObserver / matchMedia，element-plus 表格与主题探测依赖它们
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false
  })
}

const schedule = (overrides = {}) => ({
  id: 1,
  account_en_name: 'acct-a',
  enabled: true,
  interval_minutes: 60,
  profile_id: null,
  scope: null,
  last_run_at: '2026-12-14T19:34:00Z',
  last_status: 'triggered',
  last_error: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-14T19:34:00Z',
  ...overrides
})

const mountPage = async (rows) => {
  alarmScanApi.getScanSchedules.mockResolvedValue({
    code: 'success',
    message: 'Success',
    data: { items: rows, pagination: { page: 1, per_page: 20, total: rows.length, total_pages: 1 } }
  })
  alarmScanApi.getProfiles.mockResolvedValue({
    code: 'success',
    message: 'Success',
    data: { items: [], pagination: { page: 1, per_page: 100, total: 0, total_pages: 0 } }
  })
  const wrapper = mount(ScanSchedules, {
    props: {
      accounts: [{ value: 'acct-a', label: '账号A', cloud_provider: 'aliyun' }],
      defaultAccount: 'acct-a',
      active: true
    },
    global: { plugins: [createPinia(), ElementPlus] }
  })
  await flushPromises()
  return wrapper
}

// 每行「最近触发」列的状态徽标/文案
const rowStatusTexts = (wrapper) =>
  wrapper.findAll('.el-table__body tr').map((tr) => tr.find('.last-trigger').text())

describe('ScanSchedules last_status 徽标', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('四态渲染：triggered=已触发 / skipped_in_flight=跳过 / error=失败 / null=尚未触发', async () => {
    const wrapper = await mountPage([
      schedule({ id: 1, last_status: 'triggered' }),
      schedule({ id: 2, last_status: 'skipped_in_flight' }),
      schedule({ id: 3, last_status: 'error', last_error: '前置校验失败：缺可用资产同步' }),
      schedule({ id: 4, last_status: null, last_run_at: null })
    ])
    const texts = rowStatusTexts(wrapper)
    expect(texts).toHaveLength(4)
    expect(texts[0]).toContain('已触发')
    expect(texts[1]).toContain('跳过 · 扫描运行中')
    expect(texts[2]).toContain('失败')
    expect(texts[3]).toContain('尚未触发')
  })

  it('error 徽标为 danger 色（区别于 skipped_in_flight 的 info 色：一个是故障，一个是正常互斥）', async () => {
    const wrapper = await mountPage([
      schedule({ id: 3, last_status: 'error', last_error: '前置校验失败：缺可用资产同步' })
    ])
    const tag = wrapper.find('.el-table__body tr .last-trigger .el-tag')
    expect(tag.text()).toBe('失败')
    expect(tag.classes()).toContain('el-tag--danger')
  })

  it('triggered 为 success 色、skipped_in_flight 为 info 色', async () => {
    const wrapper = await mountPage([
      schedule({ id: 1, last_status: 'triggered' }),
      schedule({ id: 2, last_status: 'skipped_in_flight' })
    ])
    const tags = wrapper.findAll('.el-table__body tr .last-trigger .el-tag')
    expect(tags[0].classes()).toContain('el-tag--success')
    expect(tags[1].classes()).toContain('el-tag--info')
  })
})
