<template>
  <div class="inventory-panel">
    <!-- 操作栏：刷新资产（任务态显示进度） + 同步历史 -->
    <div class="action-bar">
      <div class="action-left">
        <!-- 禁用按钮不触发鼠标事件，tooltip 需包一层 span 才能弹出 -->
        <el-tooltip :disabled="canWrite" :content="writeDisabledReason" placement="top">
          <span>
            <el-button
              type="primary"
              :icon="Refresh"
              :loading="polling"
              :disabled="!canWrite"
              @click="handleSync"
            >
              {{ polling ? '同步中…' : '刷新资产' }}
            </el-button>
          </span>
        </el-tooltip>

        <template v-if="currentTask">
          <TaskStatusTag :status="currentTask.status" />
          <template v-if="polling">
            <el-progress
              :percentage="currentTask.progress || 0"
              :stroke-width="10"
              class="sync-progress"
            />
            <span class="phase-text">{{ phaseLabel(currentTask.phase) }}</span>
            <el-button v-if="canWrite" size="small" text type="danger" @click="handleCancel(currentTask.id)">
              取消
            </el-button>
          </template>
        </template>
        <span v-else-if="baseSummary?.latest_sync" class="latest-sync">
          上次同步
          <TaskStatusTag :status="baseSummary.latest_sync.status" />
          {{ fmtTime(baseSummary.latest_sync.finished_at) }}
        </span>
      </div>
      <el-button :icon="Clock" @click="openHistory">同步历史</el-button>
    </div>

    <!-- 终态警示：partial 黄 / failed 红。failed 绝不能渲染成「0 个资源」，必须展示错误与引导 -->
    <el-alert
      v-if="taskBanner"
      :type="taskBanner.type"
      :closable="false"
      show-icon
      class="task-banner"
    >
      <template #title>{{ taskBanner.title }}</template>
      <template v-if="taskBanner.desc" #default>{{ taskBanner.desc }}</template>
    </el-alert>

    <!-- 概览：计数卡 + 类型/地域分布图 -->
    <div class="it-stat-row">
      <!-- 统计卡与图表同源：带筛选的 summary（active/gone 不受 status 参数影响，见脚本注释） -->
      <div class="it-stat-card">
        <div>
          <div class="it-stat-value">{{ filteredSummary?.active_count ?? '-' }}</div>
          <div class="it-stat-label">活跃资产</div>
        </div>
      </div>
      <div class="it-stat-card">
        <div>
          <div class="it-stat-value">{{ filteredSummary?.gone_count ?? '-' }}</div>
          <div class="it-stat-label">已消失资产</div>
        </div>
      </div>
      <div class="it-stat-card">
        <div>
          <div class="it-stat-value">{{ chartTypeRows.length || '-' }}</div>
          <div class="it-stat-label">资源类型数</div>
        </div>
      </div>
      <div class="it-stat-card">
        <div>
          <div class="it-stat-value">{{ chartRegionRows.length || '-' }}</div>
          <div class="it-stat-label">涉及地域数</div>
        </div>
      </div>
    </div>

    <div class="it-panel-row">
      <div class="chart-box">
        <div class="chart-title">类型分布</div>
        <v-chart v-if="chartTypeRows.length" :option="typePieOption" autoresize class="chart" />
        <el-empty v-else :image-size="64" description="暂无概览数据" />
      </div>
      <div class="chart-box">
        <div class="chart-title">地域分布</div>
        <v-chart v-if="chartRegionRows.length" :option="regionBarOption" autoresize class="chart" />
        <el-empty v-else :image-size="64" description="暂无概览数据" />
      </div>
    </div>

    <!-- 筛选 + 资产表 -->
    <div class="filter-bar">
      <!-- 多选（后端 7891522 起 IN 语义）；候选项源是无筛选 summary，不会越选越少 -->
      <el-select
        v-model="filters.resource_types"
        multiple
        collapse-tags
        collapse-tags-tooltip
        clearable
        placeholder="资源类型"
        class="filter-type"
      >
        <el-option v-for="t in typeOptions" :key="t" :label="t" :value="t" />
      </el-select>
      <el-select
        v-model="filters.regions"
        multiple
        collapse-tags
        collapse-tags-tooltip
        clearable
        placeholder="地域"
        class="filter-region"
      >
        <el-option v-for="r in regionOptions" :key="r" :label="r" :value="r" />
      </el-select>
      <el-select v-model="filters.status" class="filter-status">
        <el-option label="活跃资产" value="active" />
        <el-option label="已消失资产" value="gone" />
        <el-option label="全部状态" value="all" />
      </el-select>
      <el-input
        v-model="filters.keyword"
        placeholder="资源 ID / 名称关键字"
        clearable
        class="filter-keyword"
        @keyup.enter="handleSearch"
      />
      <el-button type="primary" @click="handleSearch">查询</el-button>
      <el-button @click="handleReset">重置</el-button>
      <el-button type="success" plain @click="handleScanWithFilters">按当前筛选扫描</el-button>
      <span v-if="excludedIds.size" class="excluded-hint">
        扫描排除 {{ excludedIds.size }} 台
        <el-button link type="primary" @click="excludedIds.clear()">清空</el-button>
      </span>
    </div>

    <el-table
      ref="tableRef"
      v-loading="listLoading"
      :data="resources"
      row-key="resource_id"
      class="resource-table"
      @selection-change="onSelectionChange"
    >
      <!-- reserve-selection + row-key：翻页保留勾选（扫描「按勾选资源」跨页攒 id） -->
      <el-table-column type="selection" width="46" reserve-selection />
      <!-- 扫描例外列：与左侧「勾选=扫描这些」语义相反，勾这里是「全选筛选结果时排除这几台」。
           集合自持（不随翻页丢），提交走 scope.excluded_resource_ids（后端 720634a 起 filtered 生效） -->
      <el-table-column label="扫描排除" width="90" align="center">
        <template #default="{ row }">
          <el-checkbox
            :model-value="excludedIds.has(row.resource_id)"
            @change="toggleExcluded(row)"
          />
        </template>
      </el-table-column>
      <el-table-column prop="resource_id" label="资源 ID" min-width="190" show-overflow-tooltip />
      <el-table-column label="资源名称" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">{{ row.resource_name || '-' }}</template>
      </el-table-column>
      <el-table-column prop="resource_type" label="类型" min-width="170" show-overflow-tooltip>
        <template #default="{ row }">{{ row.resource_type || '-' }}</template>
      </el-table-column>
      <el-table-column label="地域" width="120">
        <template #default="{ row }">{{ row.region || '-' }}</template>
      </el-table-column>
      <el-table-column label="可用区" width="130">
        <template #default="{ row }">{{ row.zone || '-' }}</template>
      </el-table-column>
      <el-table-column label="标签" min-width="170">
        <template #default="{ row }">
          <template v-if="row.tags && row.tags.length">
            <el-tag
              v-for="tag in row.tags.slice(0, 2)"
              :key="tag.key"
              size="small"
              effect="plain"
              class="tag-item"
            >
              {{ tag.key }}={{ tag.value }}
            </el-tag>
            <el-tooltip v-if="row.tags.length > 2" placement="top">
              <template #content>
                <div v-for="tag in row.tags.slice(2)" :key="tag.key">{{ tag.key }}={{ tag.value }}</div>
              </template>
              <el-tag size="small" type="info" effect="plain">+{{ row.tags.length - 2 }}</el-tag>
            </el-tooltip>
          </template>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="资源创建时间" width="170">
        <template #default="{ row }">{{ fmtTime(row.created_at_resource) }}</template>
      </el-table-column>
      <el-table-column label="最近确认" width="170">
        <template #default="{ row }">{{ fmtTime(row.last_seen_at) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="90" fixed="right">
        <template #default="{ row }">
          <el-tag :type="row.status === 'active' ? 'success' : 'info'" size="small">
            {{ row.status === 'active' ? '活跃' : '已消失' }}
          </el-tag>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :image-size="72" :description="emptyText" />
      </template>
    </el-table>

    <div class="pagination-bar">
      <el-pagination
        v-model:current-page="page"
        v-model:page-size="perPage"
        :total="total"
        :page-sizes="[20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        @size-change="handleSizeChange"
        @current-change="loadResources"
      />
    </div>

    <!-- 同步历史抽屉 -->
    <el-drawer v-model="historyVisible" title="资产同步历史" size="760px">
      <el-table v-loading="historyLoading" :data="history">
        <el-table-column label="任务" width="70">
          <template #default="{ row }">#{{ row.id }}</template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <TaskStatusTag :status="row.status" />
            <div v-if="row.status === 'running'" class="history-progress">{{ row.phase ? phaseLabel(row.phase) : '' }} {{ row.progress || 0 }}%</div>
          </template>
        </el-table-column>
        <el-table-column label="一致性（概览/明细）" width="150">
          <template #default="{ row }">{{ row.expected_total ?? '-' }} / {{ row.fetched_total ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="落库/消失" width="100">
          <template #default="{ row }">{{ row.upserted_count ?? '-' }} / {{ row.gone_count ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="发起时间" width="165">
          <template #default="{ row }">{{ fmtTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="说明" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ row.error || '-' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="70" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="canWrite && (row.status === 'pending' || row.status === 'running')"
              size="small"
              text
              type="danger"
              @click="handleCancel(row.id)"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-bar">
        <el-pagination
          v-model:current-page="historyPage"
          :page-size="historyPerPage"
          :total="historyTotal"
          layout="total, prev, pager, next"
          @current-change="loadHistory"
        />
      </div>
    </el-drawer>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh, Clock } from '@element-plus/icons-vue'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { PieChart, BarChart } from 'echarts/charts'
import { TooltipComponent, LegendComponent, GridComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import cloudResourceApi from '../../services/cloudResourceApi'
import { createTaskPoller } from '../../utils/taskPoll'
import { themeState } from '../../utils/theme'
import { chartThemeColors } from '../../utils/chartTheme'
import { useUserStore } from '../../stores/userStore'
import TaskStatusTag from './TaskStatusTag.vue'

use([CanvasRenderer, PieChart, BarChart, TooltipComponent, LegendComponent, GridComponent])

const props = defineProps({
  account: { type: String, default: '' },
  provider: { type: String, default: '' },
  canOperateProvider: { type: Boolean, default: false }
})
const emit = defineEmits(['selection-change', 'scan-with-filters'])

const userStore = useUserStore()
// 写操作 = 角色（admin/oper）且厂商受支持；真实校验在后端，这里只做 UI 显隐/禁用
const canWrite = computed(() =>
  (userStore.isAdmin || userStore.isOperator) && props.canOperateProvider
)
const writeDisabledReason = computed(() =>
  props.canOperateProvider ? '需要管理员或运营角色' : '该云厂商即将支持'
)

// 时间一律 new Date 解析 +00:00 ISO 后转本地时区（仓库约定，无格式 shim）
const fmtTime = (v) => (v ? new Date(v).toLocaleString('zh-CN') : '-')

const PHASE_LABELS = { counts: '拉取概览计数', details: '拉取资源明细' }
const phaseLabel = (phase) => PHASE_LABELS[phase] || phase || ''

// ---- 概览（双 summary：候选项源与图表源分离，后端 commit 7891522 起的口径）----
// baseSummary：不带任何筛选。筛选器候选项（类型/地域下拉选项）与 latest_sync 只能用它——
// 带筛选的 by_type/by_region 只含已选中项，拿它当选项源会越选越少（后端文档第 7 节提醒）
// filteredSummary：带当前筛选（含 status）。统计卡与图表的数据源，聚合全在服务端 SQL，
// 万级资源不下明细；active_count/gone_count 不受 status 参数影响（选 gone 不会把活跃卡归零）
const baseSummary = ref(null)
const filteredSummary = ref(null)
const typeOptions = computed(() => (baseSummary.value?.by_type || []).map(g => g.group_name))
const regionOptions = computed(() => (baseSummary.value?.by_region || []).map(g => g.group_name))

// 筛选参数唯一出口：列表与带筛选 summary 共用；多值用逗号分隔（后端等价支持重复同名参数），
// 类型/地域名不含逗号可安全 join；空数组/空串传 undefined = 未筛选
const buildFilterParams = () => ({
  resource_type: filters.resource_types.length ? filters.resource_types.join(',') : undefined,
  region: filters.regions.length ? filters.regions.join(',') : undefined,
  keyword: filters.keyword.trim() || undefined,
  status: filters.status
})

const loadBaseSummary = async () => {
  if (!props.account) return
  try {
    const res = await cloudResourceApi.getSummary({ account: props.account })
    baseSummary.value = res.data
  } catch (error) {
    console.error('加载资产概览失败:', error)
    baseSummary.value = null
  }
}

const loadFilteredSummary = async () => {
  if (!props.account) return
  try {
    const res = await cloudResourceApi.getSummary({
      account: props.account,
      ...buildFilterParams()
    })
    filteredSummary.value = res.data
  } catch (error) {
    console.error('加载筛选后资产概览失败:', error)
    filteredSummary.value = null
  }
}

// ---- 图表（主题联动：themeState.mode 变化时 computed 自动重算）----
const tc = computed(() => chartThemeColors(themeState.mode))

// 图表数据源 = 带筛选的 summary（筛选联动）；候选项源另走 baseSummary
const chartTypeRows = computed(() =>
  (filteredSummary.value?.by_type || []).map(g => ({ name: g.group_name, value: g.count }))
)
const chartRegionRows = computed(() =>
  (filteredSummary.value?.by_region || []).map(g => ({ name: g.group_name, value: g.count }))
)

// 类型可达数十种，饼图取前 9 + 其他，完整名称靠 tooltip
const typePieOption = computed(() => {
  const data = chartTypeRows.value
  const top = data.slice(0, 9)
  const rest = data.slice(9)
  if (rest.length) {
    top.push({ name: `其他 ${rest.length} 类`, value: rest.reduce((sum, d) => sum + d.value, 0) })
  }
  return {
    color: tc.value.palette,
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: {
      type: 'scroll',
      orient: 'vertical',
      right: 0,
      top: 'middle',
      textStyle: { color: tc.value.textColor, fontSize: 12 }
    },
    series: [{
      type: 'pie',
      radius: ['42%', '68%'],
      center: ['36%', '50%'],
      itemStyle: { borderColor: tc.value.pieBorder, borderWidth: 2 },
      label: { show: false },
      data: top
    }]
  }
})

const regionBarOption = computed(() => {
  // 横向柱图 y 轴自下而上，升序排列让数量最多的地域显示在顶部。
  // 注意 chartRegionRows 已映射为 { name, value }（与饼图同源），此处不得再取 group_name/count
  const rows = [...chartRegionRows.value].sort((a, b) => a.value - b.value)
  return {
    color: tc.value.palette,
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: 8, right: 32, top: 8, bottom: 8, containLabel: true },
    xAxis: {
      type: 'value',
      axisLabel: { color: tc.value.textColor },
      splitLine: { lineStyle: { color: tc.value.axisLine, opacity: 0.5 } }
    },
    yAxis: {
      type: 'category',
      data: rows.map(r => r.name),
      axisLine: { lineStyle: { color: tc.value.axisLine } },
      axisLabel: { color: tc.value.textColor }
    },
    series: [{
      type: 'bar',
      data: rows.map(r => r.value),
      barMaxWidth: 18,
      itemStyle: { borderRadius: [0, 4, 4, 0] }
    }]
  }
})

// ---- 资产列表 ----
const tableRef = ref(null)
const resources = ref([])
const listLoading = ref(false)
const page = ref(1)
const perPage = ref(20)
const total = ref(0)
const filters = reactive({
  resource_types: [], // 多选，提交时逗号 join（后端 IN 语义，单字段上限 100 值）
  regions: [],
  keyword: '',
  status: 'active' // gone 是「云上已消失」的软删资产，默认隐藏（后端默认同为 active）
})

const loadResources = async () => {
  if (!props.account) return
  listLoading.value = true
  try {
    const res = await cloudResourceApi.getResources({
      account: props.account,
      ...buildFilterParams(),
      page: page.value,
      per_page: perPage.value
    })
    resources.value = res.data.items || []
    total.value = res.data.pagination?.total ?? 0
  } catch (error) {
    console.error('加载资产列表失败:', error)
    resources.value = []
    total.value = 0
  } finally {
    listLoading.value = false
  }
}

// 筛选变化：列表与带筛选 summary 一起重载（图表跟筛选联动）
const reloadWithFilters = () => {
  page.value = 1
  loadFilteredSummary()
  loadResources()
}

const handleSearch = reloadWithFilters

const handleReset = () => {
  filters.resource_types = []
  filters.regions = []
  filters.keyword = ''
  filters.status = 'active'
  reloadWithFilters()
}

// 「按当前筛选扫描」：把清单当前筛选作为 filtered 范围草稿交给扫描检查 Tab，
// 万级资源不用逐页勾选。status 无对应 scope 条件（扫描候选恒为 active），
// 当前不是「活跃资产」默认值时标记丢弃，由 ScanCenter 提示
const handleScanWithFilters = () => {
  emit('scan-with-filters', {
    resource_types: [...filters.resource_types],
    regions: [...filters.regions],
    keyword: filters.keyword.trim(),
    droppedStatus: filters.status !== 'active',
    excluded: [...excludedIds.value]
  })
}

// 扫描例外集合：「按当前筛选扫描」时进 scope.excluded_resource_ids（语义=除这几台外全要）。
// 自持 Set 不随翻页丢失；例外中落在筛选集合外的 id 后端视为无害（720634a 口径）
const excludedIds = ref(new Set())
const toggleExcluded = (row) => {
  const s = excludedIds.value
  if (s.has(row.resource_id)) s.delete(row.resource_id)
  else s.add(row.resource_id)
}

const handleSizeChange = () => {
  page.value = 1
  loadResources()
}

const emptyText = computed(() => {
  if (!baseSummary.value) return '加载中…'
  if (!baseSummary.value.latest_sync) return '尚未同步过资产，点击左上角「刷新资产」发起首次同步'
  return '没有符合筛选条件的资产'
})

// 勾选变化上报父组件（跨 Tab 供扫描「按勾选资源」模式消费）
const onSelectionChange = (rows) => {
  emit('selection-change', rows.map(row => row.resource_id))
}

// ---- 同步任务（202 + 轮询，utils/taskPoll.js）----
const lastTerminal = ref(null)

const handleTerminal = (row) => {
  lastTerminal.value = row
  if (row.status === 'success') ElMessage.success('资产同步完成')
  loadBaseSummary()
  loadFilteredSummary()
  loadResources()
}

const poller = createTaskPoller({
  fetchTask: (id) => cloudResourceApi.getSync(id),
  intervalMs: 3000,
  onTerminal: handleTerminal
})
const currentTask = computed(() => poller.task.value)
const polling = computed(() => poller.polling.value)

const taskBanner = computed(() => {
  const t = lastTerminal.value
  if (!t) return null
  if (t.status === 'failed') {
    return {
      type: 'error',
      title: '资产同步失败，以下清单可能为空或过期',
      desc: t.error || '请检查云账号凭证与 RAM 授权（建议 AliyunResourceCenterReadOnlyAccess）后重试'
    }
  }
  if (t.status === 'partial') {
    return {
      type: 'warning',
      title: '资产同步部分完成，明细行数少于云端概览，清单可能不全',
      desc: t.error || ''
    }
  }
  return null
})

const handleSync = async () => {
  try {
    const res = await cloudResourceApi.startSync({ account: props.account })
    lastTerminal.value = null
    poller.start(res.data) // 202 返回的任务行
  } catch (error) {
    // 提示已由拦截器弹出；409 = 该账号已有进行中任务（如另一标签页发起），接管继续轮询
    console.error('发起资产同步失败:', error)
    if (error.httpStatus === 409) resumeRunningTask()
  }
}

const handleCancel = async (syncId) => {
  try {
    await cloudResourceApi.cancelSync(syncId)
    ElMessage.info('已请求取消，任务将在最近检查点结束')
  } catch (error) {
    console.error('取消同步失败:', error)
  }
}

// 进入页面/切账号时，若该账号已有进行中任务（如用户刷新过页面），自动接管继续轮询
const resumeRunningTask = async () => {
  if (!props.account) return
  try {
    const res = await cloudResourceApi.getSyncs({ account: props.account, per_page: 1 })
    const latest = res?.data?.items?.[0]
    if (latest && !poller.isTerminal(latest)) poller.start(latest)
  } catch (error) {
    console.error('检查进行中的同步任务失败:', error)
  }
}

// ---- 同步历史抽屉 ----
const historyVisible = ref(false)
const history = ref([])
const historyLoading = ref(false)
const historyPage = ref(1)
const historyPerPage = ref(20)
const historyTotal = ref(0)

const loadHistory = async () => {
  historyLoading.value = true
  try {
    const res = await cloudResourceApi.getSyncs({
      account: props.account,
      page: historyPage.value,
      per_page: historyPerPage.value
    })
    history.value = res.data.items || []
    historyTotal.value = res.data.pagination?.total ?? 0
  } catch (error) {
    console.error('加载同步历史失败:', error)
    history.value = []
  } finally {
    historyLoading.value = false
  }
}

const openHistory = () => {
  historyVisible.value = true
  historyPage.value = 1
  loadHistory()
}

// ---- 生命周期与账号切换 ----
const loadAll = () => {
  if (!props.account) return
  loadBaseSummary()
  loadFilteredSummary()
  loadResources()
  resumeRunningTask()
}

watch(() => props.account, (val, old) => {
  if (val === old) return
  poller.stop()
  lastTerminal.value = null
  baseSummary.value = null
  filteredSummary.value = null
  resources.value = []
  total.value = 0
  page.value = 1
  filters.resource_types = []
  filters.regions = []
  filters.keyword = ''
  filters.status = 'active'
  // 例外 id 归属旧账号，与勾选一同清空
  excludedIds.value.clear()
  // 清勾选会触发 selection-change，父组件的共享勾选随之清空
  tableRef.value?.clearSelection()
  loadAll()
})

onMounted(loadAll)
// 组件卸载必须停表，否则轮询泄漏
onUnmounted(() => poller.stop())
</script>

<style scoped>
.inventory-panel {
  display: flex;
  flex-direction: column;
  gap: var(--it-space-lg);
}

.action-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--it-space-md);
  flex-wrap: wrap;
}

.action-left {
  display: flex;
  align-items: center;
  gap: var(--it-space-md);
  flex-wrap: wrap;
}

.sync-progress {
  width: 160px;
}

.phase-text {
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
}

/* 扫描例外计数：跟在筛选栏按钮后，提示当前有多少台被标记为排除 */
.excluded-hint {
  display: inline-flex;
  align-items: center;
  gap: var(--it-space-xs);
  font-size: var(--it-font-caption);
  color: var(--it-color-warning);
}

.latest-sync {
  display: flex;
  align-items: center;
  gap: var(--it-space-sm);
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: var(--it-space-md);
  flex-wrap: wrap;
}

.filter-type {
  width: 280px;
}

.filter-region {
  width: 220px;
}

.filter-status {
  width: 120px;
}

.filter-keyword {
  width: 220px;
}

.chart-box {
  flex: 1;
  min-width: 0;
  border: 1px solid var(--it-border-lighter);
  border-radius: var(--it-radius-base);
  padding: var(--it-space-lg);
}

.chart-title {
  font-size: var(--it-font-body);
  font-weight: 600;
  color: var(--it-text-primary);
  margin-bottom: var(--it-space-md);
}

.chart {
  height: 260px;
}

.pagination-bar {
  display: flex;
  justify-content: flex-end;
}

.tag-item {
  margin-right: var(--it-space-xs);
}

.history-progress {
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
  margin-top: 2px;
}
</style>
