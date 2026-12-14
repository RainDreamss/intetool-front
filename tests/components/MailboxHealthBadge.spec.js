// 邮箱健康度徽标组件测试（第 2 层，mock service 响应）
// 覆盖「停滞」等无法在运行时安全强制的状态：停滞要求引擎启用却漏轮询（引擎异常场景），
// 真机验证会干扰真实轮询，故按 tests/README.md 第 2 层方案用 mock 数据覆盖判定链。
// 判定优先级（MailboxManagement.vue）：失败摘要 > 未启用 > 全局暂停 > 尚未轮询 > 停滞 > 正常
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import emailApi from '@/services/emailApi'
import schedulerApi from '@/services/schedulerApi'
import MailboxManagement from '@/components/email/MailboxManagement.vue'

vi.mock('@/services/emailApi', () => ({
  default: { getMailboxes: vi.fn() }
}))
vi.mock('@/services/schedulerApi', () => ({
  default: { getSettings: vi.fn() }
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

const minutesAgo = (min) => new Date(Date.now() - min * 60 * 1000).toISOString()

const mailbox = (overrides = {}) => ({
  id: 1,
  email_address: 'test@example.com',
  description: '测试邮箱',
  imap_server: 'imap.example.com',
  imap_username: 'test@example.com',
  is_active: true,
  last_check_at: minutesAgo(1),
  last_error: null,
  created_at: '2026-12-01T00:00:00Z',
  ...overrides
})

const mockApis = ({ mailboxes, pollEnabled = true, intervalSeconds = 120 }) => {
  emailApi.getMailboxes.mockResolvedValue({
    code: 'success',
    message: 'Success',
    data: {
      items: mailboxes,
      pagination: { page: 1, per_page: 20, total: mailboxes.length, total_pages: 1 }
    }
  })
  schedulerApi.getSettings.mockResolvedValue({
    code: 'success',
    message: 'Success',
    data: {
      email_poll_enabled: pollEnabled,
      email_poll_interval_seconds: intervalSeconds,
      error_notify_bot_id: null
    }
  })
}

const mountPage = async () => {
  const wrapper = mount(MailboxManagement, {
    global: { plugins: [ElementPlus] }
  })
  await flushPromises()
  return wrapper
}

// 健康度列的徽标（第一列状态 tag「启用/禁用」除外）
const healthTags = (wrapper) =>
  wrapper
    .findAll('.el-table__body tr .el-tag')
    .map((t) => ({ text: t.text(), classes: t.classes().join(' ') }))
    .filter((t) => !['启用', '禁用'].includes(t.text))

describe('MailboxManagement 健康度徽标', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('停滞：启用中 + 全局轮询开启 + last_check_at 超过 3 倍间隔', async () => {
    // 间隔 120s，阈值 3×120s=6min；上次检查 10min 前 → 停滞
    mockApis({ mailboxes: [mailbox({ last_check_at: minutesAgo(10) })] })
    const wrapper = await mountPage()
    const tags = healthTags(wrapper)
    expect(tags).toHaveLength(1)
    expect(tags[0].text).toBe('停滞')
    expect(tags[0].classes).toContain('el-tag--warning')
  })

  it('正常：last_check_at 在阈值内', async () => {
    mockApis({ mailboxes: [mailbox({ last_check_at: minutesAgo(1) })] })
    const wrapper = await mountPage()
    const tags = healthTags(wrapper)
    expect(tags).toHaveLength(1)
    expect(tags[0].text).toBe('正常')
    expect(tags[0].classes).toContain('el-tag--success')
  })

  it('轮询已暂停：全局暂停优先于停滞判定（即便 last_check_at 已陈旧）', async () => {
    mockApis({
      mailboxes: [mailbox({ last_check_at: minutesAgo(60) })],
      pollEnabled: false
    })
    const wrapper = await mountPage()
    const tags = healthTags(wrapper)
    expect(tags).toHaveLength(1)
    expect(tags[0].text).toBe('轮询已暂停')
    expect(tags[0].classes).toContain('el-tag--info')
  })

  it('轮询失败：last_error 红标优先级最高（盖过停滞/暂停）', async () => {
    mockApis({
      mailboxes: [
        mailbox({ last_error: 'IMAP 连接失败: timeout', last_check_at: minutesAgo(60) })
      ],
      pollEnabled: false
    })
    const wrapper = await mountPage()
    const tags = healthTags(wrapper)
    expect(tags).toHaveLength(1)
    expect(tags[0].text).toBe('轮询失败')
    expect(tags[0].classes).toContain('el-tag--danger')
  })

  it('尚未轮询：启用中 + 轮询开启 + 从未检查过', async () => {
    mockApis({ mailboxes: [mailbox({ last_check_at: null })] })
    const wrapper = await mountPage()
    const tags = healthTags(wrapper)
    expect(tags).toHaveLength(1)
    expect(tags[0].text).toBe('尚未轮询')
    expect(tags[0].classes).toContain('el-tag--info')
  })

  it('未启用：健康度显示「-」，不做任何判定', async () => {
    mockApis({ mailboxes: [mailbox({ is_active: false, last_check_at: minutesAgo(60) })] })
    const wrapper = await mountPage()
    expect(healthTags(wrapper)).toHaveLength(0)
    expect(wrapper.find('.el-table__body tr').text()).toContain('-')
  })

  it('调度器配置读取失败（普通角色 403）：降级为不判定停滞/暂停，正常徽标照出', async () => {
    emailApi.getMailboxes.mockResolvedValue({
      code: 'success',
      message: 'Success',
      data: { items: [mailbox({ last_check_at: minutesAgo(60) })], pagination: { page: 1, per_page: 20, total: 1, total_pages: 1 } }
    })
    schedulerApi.getSettings.mockRejectedValue({ httpStatus: 403, code: 'Forbidden' })
    const wrapper = await mountPage()
    const tags = healthTags(wrapper)
    // pollConfig=null → isStalled 恒 false、暂停分支不进 → 落到「正常」
    expect(tags).toHaveLength(1)
    expect(tags[0].text).toBe('正常')
  })
})
