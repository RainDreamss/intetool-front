// 共享带宽页组件测试（第 2 层，mock service 响应）
// TODO.md「共享带宽页迁移回归」的数据渲染部分被真实数据阻塞（四云账号均无带宽包，
// 真实回归需付费资源，用户 2026-12-16 拍板往后排），按 tests/README.md 第 2 层方案
// 用 mock 覆盖：表格/图表/汇总渲染与字段映射、华为云无地域分支、前端筛选、导出映射。
// 图表不渲染 canvas：vue-echarts mock 成透传 option 的桩组件，直接断言 option 数据映射。
// 导出断言 xlsx mock 收到的行数据（中文表头 + toFixed 字符串 + '-' 兜底），不真写文件。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ElementPlus, { ElMessage } from 'element-plus'
import { createPinia } from 'pinia'
import bandwidthApi from '@/services/bandwidthApi'
import SharedBandwidth from '@/components/SharedBandwidth.vue'

vi.mock('@/services/bandwidthApi', () => ({
  default: {
    getBandwidthList: vi.fn(),
    fetchAccounts: vi.fn(),
    fetchRegions: vi.fn(),
    fetchVolcengineRegions: vi.fn(),
    fetchPackages: vi.fn()
  }
}))
vi.mock('vue-echarts', () => ({
  default: {
    name: 'VChart',
    props: ['option', 'autoresize'],
    template: '<div class="vchart-stub"></div>'
  }
}))
vi.mock('xlsx', () => ({
  utils: {
    json_to_sheet: vi.fn(() => ({})),
    book_new: vi.fn(() => ({ SheetNames: [], Sheets: {} })),
    book_append_sheet: vi.fn()
  },
  writeFile: vi.fn()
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

const shell = (data) => ({ code: 'success', message: '成功', data, trace_id: 'trace-fake' })
const accountItem = (enName, provider, cnName) => ({ en_name: enName, cn_name: cnName || enName, cloud_provider: provider })

// 统一响应字段（后端 cloud_monitor 归一化契约，占位数据符合脱敏规范）
const rankItem = (i, overrides = {}) => ({
  eip_id: `eip-fake${String(i).padStart(3, '0')}`,
  eip_address: `192.0.2.${i}`,
  eip_name: `eip-name-${i}`,
  target_instance_id: `i-fake${String(i).padStart(3, '0')}`,
  target_instance_name: `host${String(i).padStart(3, '0')}`,
  instance_type: 'ECS',
  query_bandwidth: i * 1.5,
  previous_day_bandwidth: i * 1.2,
  bandwidth_delta: i * 0.3,
  proportion: i * 4,
  ...overrides
})
const packageAttrs = { bandwidth_spec: 100, name: '测试带宽包', queried_bandwidth_sum: 33.5, queried_bandwidth_proportion: 33.5 }

const mockBase = ({ accounts, regions, packages, rank } = {}) => {
  bandwidthApi.fetchAccounts.mockResolvedValue(shell({
    items: accounts || [accountItem('acc-aliyun', 'aliyun', '测试阿里云账号')]
  }))
  bandwidthApi.fetchRegions.mockResolvedValue(shell(regions || [
    { RegionId: 'cn-hangzhou', LocalName: '华东1（杭州）' },
    { RegionId: 'cn-beijing', LocalName: '华北2（北京）' }
  ]))
  bandwidthApi.fetchVolcengineRegions.mockResolvedValue(shell([{ region_id: 'cn-beijing' }]))
  bandwidthApi.fetchPackages.mockResolvedValue(shell({
    items: packages || [{ id: 'cbwp-fake001', name: '测试带宽包', bandwidth_spec: 100, isp: 'BGP' }]
  }))
  bandwidthApi.getBandwidthList.mockResolvedValue(shell(rank || { items: [rankItem(1), rankItem(2)], bandwidth_package_attrs: packageAttrs }))
}

const mountPage = async () => {
  const wrapper = mount(SharedBandwidth, {
    global: { plugins: [ElementPlus, createPinia()] }
  })
  await flushPromises()
  return wrapper
}

const clickButton = async (wrapper, text) => {
  const btn = wrapper.findAll('button').find(b => b.text().includes(text))
  expect(btn, `按钮「${text}」应存在`).toBeTruthy()
  await btn.trigger('click')
  await flushPromises()
}

const formItemByLabel = (wrapper, label) =>
  wrapper.findAll('.el-form-item').find(fi => fi.find('label').exists() && fi.find('label').text() === label)

const tableRows = (wrapper) => wrapper.findAll('.el-table__body-wrapper tbody tr')

let messageSpies = []

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  // ElMessage 只断言调用，不渲染真实消息 DOM
  messageSpies = ['success', 'warning', 'error'].map(method =>
    vi.spyOn(ElMessage, method).mockImplementation(() => {})
  )
})

afterEach(() => {
  messageSpies.forEach(spy => spy.mockRestore())
})

describe('账号过滤与厂商分支', () => {
  it('账号下拉只保留 cloud_monitor 支持的三厂商，自动选中首个支持账号', async () => {
    mockBase({
      accounts: [
        accountItem('acc-tencent', 'tencentcloud', '测试腾讯账号'),
        accountItem('acc-aliyun', 'aliyun', '测试阿里云账号'),
        accountItem('acc-huawei', 'huaweicloud', '测试华为账号')
      ]
    })
    const wrapper = await mountPage()
    expect(wrapper.vm.accounts.map(a => a.value)).toEqual(['acc-aliyun', 'acc-huawei'])
    expect(wrapper.vm.account).toBe('acc-aliyun')
    // 阿里云首账号 → 走原地域接口并渲染地域选择
    expect(bandwidthApi.fetchRegions).toHaveBeenCalled()
    expect(formItemByLabel(wrapper, '地域')).toBeTruthy()
    wrapper.unmount()
  })

  it('华为云账号：地域字段隐藏，选完账号即拉带宽包且只带 account（不带 region_id）', async () => {
    mockBase({ accounts: [accountItem('acc-huawei', 'huaweicloud', '测试华为账号')] })
    const wrapper = await mountPage()
    expect(wrapper.vm.isHuaweiAccount).toBe(true)
    expect(formItemByLabel(wrapper, '地域')).toBeFalsy()
    expect(bandwidthApi.fetchPackages).toHaveBeenCalledWith({ account: 'acc-huawei' })
    // 华为云查询契约：不发送 region_id
    wrapper.vm.cbwp_id = 'cbwp-fake001'
    await clickButton(wrapper, '查询')
    const payload = bandwidthApi.getBandwidthList.mock.calls[0][0]
    expect(payload.account).toBe('acc-huawei')
    expect(payload.id).toBe('cbwp-fake001')
    expect(payload).not.toHaveProperty('region_id')
    wrapper.unmount()
  })

  it('火山云账号：地域走新接口（无参数），region_id 同时作值与标签', async () => {
    mockBase({ accounts: [accountItem('acc-volc', 'volcengine', '测试火山账号')] })
    const wrapper = await mountPage()
    expect(bandwidthApi.fetchVolcengineRegions).toHaveBeenCalledWith()
    expect(bandwidthApi.fetchRegions).not.toHaveBeenCalled()
    expect(wrapper.vm.regions).toEqual([{ value: 'cn-beijing', label: 'cn-beijing' }])
    wrapper.unmount()
  })

  it('阿里云/火山云未选地域时不拉带宽包；选地域后带 region_id 拉取', async () => {
    mockBase()
    const wrapper = await mountPage()
    expect(bandwidthApi.fetchPackages).not.toHaveBeenCalled()
    wrapper.vm.region_id = 'cn-hangzhou'
    await wrapper.vm.fetchPackages()
    expect(bandwidthApi.fetchPackages).toHaveBeenCalledWith({ account: 'acc-aliyun', region_id: 'cn-hangzhou' })
    expect(wrapper.vm.packages[0].id).toBe('cbwp-fake001')
    wrapper.unmount()
  })
})

describe('查询校验守卫', () => {
  it('无账号：提示请选择账号，不发查询请求', async () => {
    mockBase({ accounts: [] })
    const wrapper = await mountPage()
    await clickButton(wrapper, '查询')
    expect(ElMessage.warning).toHaveBeenCalledWith('请选择账号')
    expect(bandwidthApi.getBandwidthList).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('阿里云未选地域 / 未选带宽包：逐级提示，不发查询请求', async () => {
    mockBase()
    const wrapper = await mountPage()
    await clickButton(wrapper, '查询')
    expect(ElMessage.warning).toHaveBeenCalledWith('请选择地域')

    wrapper.vm.region_id = 'cn-hangzhou'
    await clickButton(wrapper, '查询')
    expect(ElMessage.warning).toHaveBeenCalledWith('请选择共享带宽包')
    expect(bandwidthApi.getBandwidthList).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

describe('查询成功：表格 / 汇总 / 字段映射', () => {
  const queryWithDefaults = async (wrapper) => {
    wrapper.vm.region_id = 'cn-hangzhou'
    wrapper.vm.cbwp_id = 'cbwp-fake001'
    await clickButton(wrapper, '查询')
  }

  it('查询参数完整（display_size 转数值），表格渲染统一字段与两位小数', async () => {
    mockBase()
    const wrapper = await mountPage()
    await queryWithDefaults(wrapper)

    const payload = bandwidthApi.getBandwidthList.mock.calls[0][0]
    expect(payload).toMatchObject({
      account: 'acc-aliyun',
      id: 'cbwp-fake001',
      region_id: 'cn-hangzhou',
      direction: 'out',
      display_size: 20,
      statistics_approach: 'max'
    })
    expect(typeof payload.display_size).toBe('number')
    expect(payload.datetime).toBeTruthy()

    const rows = tableRows(wrapper)
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('192.0.2.1')
    expect(rows[0].text()).toContain('host001')
    expect(rows[0].text()).toContain('1.50')   // query_bandwidth toFixed(2)
    expect(rows[0].text()).toContain('4.00')   // proportion toFixed(2)
    expect(ElMessage.success).toHaveBeenCalledWith('查询成功')
    // 查询成功后出现筛选方式字段
    expect(formItemByLabel(wrapper, '筛选方式')).toBeTruthy()
    wrapper.unmount()
  })

  it('汇总卡片：bandwidth_package_attrs 映射到名称/规格/总和/占比，占比>80 标红', async () => {
    mockBase({
      rank: { items: [rankItem(1)], bandwidth_package_attrs: { ...packageAttrs, queried_bandwidth_proportion: 85 } }
    })
    const wrapper = await mountPage()
    await queryWithDefaults(wrapper)

    const summary = wrapper.find('.summary-section')
    expect(summary.exists()).toBe(true)
    expect(summary.text()).toContain('测试带宽包 汇总信息')
    expect(summary.text()).toContain('33.5')  // queried_bandwidth_sum
    expect(summary.text()).toContain('100')   // bandwidth_spec
    expect(summary.find('.summary-value.high-usage').exists()).toBe(true)
    wrapper.unmount()
  })

  it('无汇总信息（attrs=null）：汇总区清零不残留上次查询值', async () => {
    mockBase()
    const wrapper = await mountPage()
    await queryWithDefaults(wrapper)
    expect(wrapper.find('.summary-section').text()).toContain('33.5')

    bandwidthApi.getBandwidthList.mockResolvedValue(shell({ items: [rankItem(1)], bandwidth_package_attrs: null }))
    await clickButton(wrapper, '查询')
    const summary = wrapper.find('.summary-section')
    expect(summary.text()).not.toContain('33.5')
    expect(wrapper.vm.summaryData.total_current_mbps).toBe(0)
    expect(wrapper.vm.summaryData.cbwp_name).toBe('')
    wrapper.unmount()
  })

  it('空结果（items=[]）：不渲染表格与汇总，hasData=false', async () => {
    mockBase({ rank: { items: [], bandwidth_package_attrs: null } })
    const wrapper = await mountPage()
    await queryWithDefaults(wrapper)
    expect(wrapper.vm.hasData).toBe(false)
    expect(wrapper.find('.table-section').exists()).toBe(false)
    expect(wrapper.find('.summary-section').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe('前端筛选与空态', () => {
  const queryThree = async (wrapper) => {
    bandwidthApi.getBandwidthList.mockResolvedValue(shell({
      items: [
        rankItem(1, { target_instance_name: 'web-server-01' }),
        rankItem(2, { target_instance_name: 'db-server-01' }),
        rankItem(3, { target_instance_name: 'web-cache-01' })
      ],
      bandwidth_package_attrs: packageAttrs
    }))
    wrapper.vm.region_id = 'cn-hangzhou'
    wrapper.vm.cbwp_id = 'cbwp-fake001'
    await clickButton(wrapper, '查询')
  }

  it('contain 筛选匹配实例名，结果重算序号；切回不筛选恢复全量', async () => {
    mockBase()
    const wrapper = await mountPage()
    await queryThree(wrapper)
    expect(tableRows(wrapper)).toHaveLength(3)

    wrapper.vm.match_type = 'contain'
    wrapper.vm.keyword = 'web'
    await wrapper.vm.applyFilter()
    await flushPromises()
    expect(tableRows(wrapper)).toHaveLength(2)
    expect(wrapper.vm.tableData.map(r => r.序号)).toEqual([1, 2])
    expect(ElMessage.success).toHaveBeenCalledWith('筛选成功，共找到 2 条记录')

    wrapper.vm.match_type = 'nomatch'
    await wrapper.vm.applyFilter()
    await flushPromises()
    expect(tableRows(wrapper)).toHaveLength(3)
    wrapper.unmount()
  })

  it('prefix / not_contain 分支按实例名前缀与排除匹配', async () => {
    mockBase()
    const wrapper = await mountPage()
    await queryThree(wrapper)

    wrapper.vm.match_type = 'prefix'
    wrapper.vm.keyword = 'db'
    await wrapper.vm.applyFilter()
    expect(wrapper.vm.tableData.map(r => r.target_instance_name)).toEqual(['db-server-01'])

    wrapper.vm.match_type = 'not_contain'
    wrapper.vm.keyword = 'web'
    await wrapper.vm.applyFilter()
    expect(wrapper.vm.tableData.map(r => r.target_instance_name)).toEqual(['db-server-01'])
    wrapper.unmount()
  })

  it('筛选结果为空：表格区隐藏、展示暂无数据空态并提示', async () => {
    mockBase()
    const wrapper = await mountPage()
    await queryThree(wrapper)

    wrapper.vm.match_type = 'contain'
    wrapper.vm.keyword = '不存在的关键词'
    await wrapper.vm.applyFilter()
    await flushPromises()
    expect(wrapper.find('.table-section').exists()).toBe(false)
    expect(wrapper.find('.empty-section').exists()).toBe(true)
    expect(wrapper.find('.empty-section').text()).toContain('暂无数据')
    expect(ElMessage.warning).toHaveBeenCalledWith('没有找到匹配的记录')
    wrapper.unmount()
  })
})

describe('图表视图数据映射', () => {
  it('饼图取前 10 条（name=IP、value=占比），柱状图倒序且数值两位小数', async () => {
    const items = Array.from({ length: 12 }, (_, i) => rankItem(i + 1))
    mockBase({ rank: { items, bandwidth_package_attrs: packageAttrs } })
    const wrapper = await mountPage()
    wrapper.vm.region_id = 'cn-hangzhou'
    wrapper.vm.cbwp_id = 'cbwp-fake001'
    await clickButton(wrapper, '查询')

    await clickButton(wrapper, '图表视图')
    const charts = wrapper.findAllComponents({ name: 'VChart' })
    expect(charts).toHaveLength(2)

    const pie = charts[0].props('option')
    expect(pie.series[0].data).toHaveLength(10)
    expect(pie.series[0].data[0]).toMatchObject({ name: '192.0.2.1', instanceName: 'host001', value: 4 })

    const bar = charts[1].props('option')
    // yAxis 类目与 series 数据都按 Top10 倒序（最大在顶部）
    expect(bar.yAxis.data[0]).toBe('192.0.2.10')
    expect(bar.series[0].data[0]).toBe(15) // rankItem(10).query_bandwidth = 15
    expect(bar.series[0].data).toHaveLength(10)
    wrapper.unmount()
  })

  it('柱状图数据类型切换：同比/差值字段映射随之切换', async () => {
    mockBase({ rank: { items: [rankItem(1), rankItem(2)], bandwidth_package_attrs: packageAttrs } })
    const wrapper = await mountPage()
    wrapper.vm.region_id = 'cn-hangzhou'
    wrapper.vm.cbwp_id = 'cbwp-fake001'
    await clickButton(wrapper, '查询')
    await clickButton(wrapper, '图表视图')

    wrapper.vm.barDataType = 'bandwidth_delta'
    await flushPromises()
    const bar = wrapper.findAllComponents({ name: 'VChart' })[1].props('option')
    expect(bar.title.text).toContain('差值(Mbps)')
    expect(bar.series[0].data).toEqual([0.6, 0.3]) // 倒序：item2.delta=0.6, item1.delta=0.3
    wrapper.unmount()
  })
})

describe('导出 Excel 字段映射', () => {
  it('明细行中文表头 + toFixed 字符串 + 缺失字段兜底「-」，汇总 sheet 四行，文件名带 cbwp id', async () => {
    const XLSX = await import('xlsx')
    mockBase({
      rank: {
        items: [rankItem(1), rankItem(2, { eip_name: null, target_instance_id: null, query_bandwidth: null })],
        bandwidth_package_attrs: packageAttrs
      }
    })
    const wrapper = await mountPage()
    wrapper.vm.region_id = 'cn-hangzhou'
    wrapper.vm.cbwp_id = 'cbwp-fake001'
    await clickButton(wrapper, '查询')
    await clickButton(wrapper, '导出Excel')

    expect(XLSX.utils.json_to_sheet).toHaveBeenCalledTimes(2)
    const detailRows = XLSX.utils.json_to_sheet.mock.calls[0][0]
    expect(detailRows).toHaveLength(2)
    expect(detailRows[0]).toMatchObject({
      '序号': 1,
      'IP地址': '192.0.2.1',
      'EIP名称': 'eip-name-1',
      '实例名称': 'host001',
      '当前(Mbps)': '1.50',
      '占比(%)': '4.00'
    })
    // 缺失字段兜底：null → '-'（字符串字段）/ '0.00'（数值字段）
    expect(detailRows[1]['EIP名称']).toBe('-')
    expect(detailRows[1]['实例ID']).toBe('-')
    expect(detailRows[1]['当前(Mbps)']).toBe('0.00')

    const summaryRows = XLSX.utils.json_to_sheet.mock.calls[1][0]
    expect(summaryRows).toEqual([
      { '项目': '带宽包名称', '数值': '测试带宽包' },
      { '项目': '带宽规格(Mbps)', '数值': 100 },
      { '项目': '查询返回IP的带宽总和', '数值': 33.5 },
      { '项目': '查询返回IP的带宽占共享带宽的比例', '数值': 33.5 }
    ])
    expect(XLSX.utils.book_append_sheet).toHaveBeenCalledTimes(2)
    const filename = XLSX.writeFile.mock.calls[0][1]
    expect(filename).toMatch(/^cbwp-fake001_\d{12}\.xlsx$/)
    expect(ElMessage.success).toHaveBeenCalledWith('数据导出成功！')
    wrapper.unmount()
  })
})