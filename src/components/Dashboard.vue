<template>
  <div class="it-page">
    <header class="it-page-header">
      <h2 class="it-page-title">仪表盘</h2>
      <p class="it-page-subtitle">欢迎回来，{{ userName }}。云资产与扫描态势集中在此，功能入口见侧边栏。</p>
    </header>

    <section v-loading="loading" class="dash-row">
      <!-- 云资产总览：指标条 + 类型/地域双图，数据源为各账号 summary 的跨账号聚合 -->
      <el-card class="dash-main">
        <template #header>
          <div class="card-head">
            <span class="it-card-title">云资产总览</span>
            <el-button link type="primary" @click="router.push('/cloud-resources')">
              进入云资源管理
            </el-button>
          </div>
        </template>

        <template v-if="overview.hasData">
          <div class="metric-strip">
            <div class="metric">
              <span class="metric-value">{{ overview.active }}</span>
              <span class="metric-label">活跃资产</span>
            </div>
            <el-divider direction="vertical" />
            <div class="metric">
              <span class="metric-value">{{ overview.gone }}</span>
              <span class="metric-label">已消失</span>
            </div>
            <el-divider direction="vertical" />
            <div class="metric">
              <span class="metric-value">{{ typeNames.length }}</span>
              <span class="metric-label">资源类型</span>
            </div>
            <el-divider direction="vertical" />
            <div class="metric">
              <span class="metric-value">{{ regionNames.length }}</span>
              <span class="metric-label">覆盖地域</span>
            </div>
            <el-divider direction="vertical" />
            <div class="metric">
              <span class="metric-value metric-value-sm">{{ fmtTime(overview.latestSyncAt) }}</span>
              <span class="metric-label">最近资产同步</span>
            </div>
          </div>

          <div class="dash-charts">
            <div class="chart-cell">
              <div class="chart-subtitle">类型分布</div>
              <v-chart :option="typeDonutOption" autoresize class="chart" />
            </div>
            <div class="chart-cell">
              <div class="chart-subtitle">地域分布</div>
              <v-chart :option="regionBarOption" autoresize class="chart" />
            </div>
          </div>
        </template>
        <el-empty v-else description="暂无云资产数据，请进入云资源管理刷新资产" :image-size="80" />
      </el-card>

      <!-- 云账号厂商分布 + 最近一次扫描摘要 -->
      <el-card class="dash-side">
        <template #header>
          <div class="card-head">
            <span class="it-card-title">云账号与最近扫描</span>
          </div>
        </template>

        <div class="chart-subtitle">厂商分布（{{ accountTotal ?? 0 }} 个账号）</div>
        <v-chart v-if="providerData.length" :option="providerPieOption" autoresize class="chart" />
        <el-empty v-else description="暂无云账号" :image-size="60" />

        <el-divider />

        <div class="chart-subtitle">最近扫描</div>
        <div v-if="lastScan" class="scan-summary">
          <div class="scan-line">
            <span class="scan-title">#{{ lastScan.id }} · {{ lastScan.account_en_name }}</span>
            <TaskStatusTag :status="lastScan.status" />
            <span class="scan-time">{{ fmtTime(lastScan.created_at) }}</span>
          </div>
          <div class="scan-line scan-numbers">
            <span>未配规则 <b class="num-danger">{{ lastScan.stats?.uncovered ?? '-' }}</b></span>
            <span>疑似已覆盖 <b class="num-warning">{{ lastScan.stats?.suspected_covered ?? '-' }}</b></span>
            <span>参与判定 <b>{{ lastScan.stats?.total_filtered ?? '-' }}</b></span>
            <el-button link type="primary" @click="router.push('/cloud-resources?tab=scan')">
              查看结果
            </el-button>
          </div>
        </div>
        <el-empty v-else description="暂无扫描记录" :image-size="60">
          <el-button link type="primary" @click="router.push('/cloud-resources?tab=scan')">
            去发起扫描
          </el-button>
        </el-empty>
      </el-card>
    </section>
  </div>
</template>

<!-- 仅承载组件名：单单词文件名过 vue/multi-word-component-names。
     不用 defineOptions 是因为 eslint-plugin-vue 8.x 不识该宏（no-undef），升级插件前沿用此写法 -->
<script>
export default {
  name: 'MonitorDashboard'
}
</script>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { PieChart, BarChart } from 'echarts/charts'
import { TooltipComponent, LegendComponent, GridComponent } from 'echarts/components'
import VChart from 'vue-echarts'

import { useUserStore } from '../stores/userStore'
import cloudAccountApi from '../services/cloudAccountApi'
import cloudResourceApi from '../services/cloudResourceApi'
import alarmScanApi from '../services/alarmScanApi'
import { chartThemeColors } from '../utils/chartTheme'
import { themeState } from '../utils/theme'
import TaskStatusTag from './cloud-resource/TaskStatusTag.vue'

use([CanvasRenderer, PieChart, BarChart, TooltipComponent, LegendComponent, GridComponent])

const router = useRouter()
const userStore = useUserStore()
const userName = computed(() => userStore.userInfo?.name || userStore.userName || '—')

const loading = ref(true)
const accountTotal = ref(null)
const providerData = ref([])
const lastScan = ref(null)

// 跨账号聚合的云资产概览（summary 是 per 账号接口，账号数少，逐账号并行拉取后按类型/地域名累加）
const overview = ref({
  hasData: false,
  active: 0,
  gone: 0,
  byType: {},
  byRegion: {},
  latestSyncAt: null
})

const fmtTime = (v) => (v ? new Date(v).toLocaleString('zh-CN') : '—')

// 厂商代码到展示名的映射；未收录的厂商原样展示代码
const PROVIDER_NAMES = {
  aliyun: '阿里云',
  huaweicloud: '华为云',
  volcengine: '火山引擎',
  tencentcloud: '腾讯云'
}

const typeNames = computed(() => Object.keys(overview.value.byType))
const regionNames = computed(() => Object.keys(overview.value.byRegion))

const tc = computed(() => chartThemeColors(themeState.mode))

// 类型环图：Top 8 + 其他，完整名称靠 tooltip 与图例滚动
const typeDonutOption = computed(() => {
  const entries = Object.entries(overview.value.byType).sort((a, b) => b[1] - a[1])
  const top = entries.slice(0, 8).map(([name, value]) => ({ name, value }))
  const rest = entries.slice(8)
  if (rest.length) {
    top.push({ name: `其他 ${rest.length} 类`, value: rest.reduce((s, [, v]) => s + v, 0) })
  }
  return {
    color: tc.value.palette,
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    // 双图并排时单元格窄，右侧竖图例会压到环上：图例改底部横排滚动
    legend: {
      type: 'scroll',
      orient: 'horizontal',
      bottom: 0,
      textStyle: { color: tc.value.textColor, fontSize: 12 }
    },
    series: [{
      type: 'pie',
      radius: ['40%', '64%'],
      center: ['50%', '42%'],
      itemStyle: { borderRadius: 4, borderColor: tc.value.pieBorder, borderWidth: 2 },
      label: { show: false },
      data: top
    }]
  }
})

// 地域横向柱图：升序排列让资源最多的地域在顶部
const regionBarOption = computed(() => {
  const rows = Object.entries(overview.value.byRegion).sort((a, b) => a[1] - b[1])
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
      data: rows.map(([name]) => name),
      axisLine: { lineStyle: { color: tc.value.axisLine } },
      axisLabel: { color: tc.value.textColor }
    },
    series: [{
      type: 'bar',
      data: rows.map(([, value]) => value),
      barMaxWidth: 18,
      itemStyle: { borderRadius: [0, 4, 4, 0] }
    }]
  }
})

const providerPieOption = computed(() => ({
  color: tc.value.palette,
  tooltip: { trigger: 'item' },
  legend: { bottom: 0, icon: 'circle', textStyle: { color: tc.value.textColor } },
  series: [{
    type: 'pie',
    radius: ['42%', '68%'],
    center: ['50%', '44%'],
    itemStyle: { borderRadius: 6, borderColor: tc.value.pieBorder, borderWidth: 2 },
    label: { show: false },
    data: providerData.value
  }]
}))

// 拦截器交给组件的是 {code, message, data, trace_id} 外壳，载荷在 res.data
const loadAccounts = async () => {
  const res = await cloudAccountApi.getCloudAccounts({ page: 1, per_page: 100 })
  const list = res?.data?.items || []
  accountTotal.value = list.length
  const counter = {}
  for (const item of list) {
    const code = item.cloud_provider || '未知'
    counter[code] = (counter[code] || 0) + 1
  }
  providerData.value = Object.entries(counter).map(([code, value]) => ({
    name: PROVIDER_NAMES[code] || code,
    value
  }))
  return list
}

const loadOverview = async (accounts) => {
  const summaries = await Promise.allSettled(
    accounts.map(item => cloudResourceApi.getSummary({ account: item.en_name }))
  )
  const byType = {}
  const byRegion = {}
  let active = 0
  let gone = 0
  let latestSyncAt = null
  for (const r of summaries) {
    const d = r.status === 'fulfilled' ? r.value?.data : null
    if (!d) continue
    active += d.active_count || 0
    gone += d.gone_count || 0
    for (const g of d.by_type || []) byType[g.group_name] = (byType[g.group_name] || 0) + g.count
    for (const g of d.by_region || []) byRegion[g.group_name] = (byRegion[g.group_name] || 0) + g.count
    const at = d.latest_sync?.finished_at
    if (at && (!latestSyncAt || at > latestSyncAt)) latestSyncAt = at
  }
  overview.value = {
    // 这里用局部 byType 而非 computed typeNames：computed 在 setup 函数体内必须 .value 读（vue/no-ref-as-operand）
    hasData: active + gone > 0 || Object.keys(byType).length > 0,
    active,
    gone,
    byType,
    byRegion,
    latestSyncAt
  }
}

// 全局最近一次扫描（不限账号，历史按时间倒序）；无记录时保持 null
const loadLastScan = async () => {
  const res = await alarmScanApi.getScans({ page: 1, per_page: 1 })
  lastScan.value = res?.data?.items?.[0] || null
}

onMounted(async () => {
  // 三路统计互相独立，任一失败只影响自己那块（错误提示由拦截器统一出口）
  const results = await Promise.allSettled([
    (async () => {
      const accounts = await loadAccounts()
      await loadOverview(accounts)
    })(),
    loadLastScan()
  ])
  for (const r of results) {
    if (r.status === 'rejected') console.error('仪表盘加载失败:', r.reason)
  }
  loading.value = false
})
</script>

<style scoped>
/* 主面板 3 : 侧栏 2；窄屏退化为单列 */
.dash-row {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  gap: var(--it-space-lg);
  align-items: stretch;
}

@media (max-width: 1100px) {
  .dash-row {
    grid-template-columns: minmax(0, 1fr);
  }
}

.card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--it-space-md);
}

/* 指标条：纯文字数字 + 分隔线，不再用卡片盒子（用户 2026-12-07 反馈卡片网格有空位且丑） */
.metric-strip {
  display: flex;
  align-items: center;
  gap: var(--it-space-lg);
  flex-wrap: wrap;
  padding-bottom: var(--it-space-lg);
  border-bottom: 1px solid var(--it-border-lighter);
  margin-bottom: var(--it-space-lg);
}

.metric {
  display: flex;
  flex-direction: column;
  gap: var(--it-space-xs);
}

.metric-value {
  font-size: var(--it-font-page-title);
  font-weight: 600;
  line-height: 1.2;
  color: var(--it-text-primary);
}

.metric-value-sm {
  font-size: var(--it-font-body);
  line-height: 1.6;
}

.metric-label {
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
}

.dash-charts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--it-space-lg);
}

@media (max-width: 760px) {
  .dash-charts {
    grid-template-columns: minmax(0, 1fr);
  }
}

.chart-subtitle {
  font-size: var(--it-font-body);
  font-weight: 600;
  color: var(--it-text-regular);
  margin-bottom: var(--it-space-sm);
}

.chart {
  width: 100%;
  height: 240px;
}

.scan-summary {
  display: flex;
  flex-direction: column;
  gap: var(--it-space-md);
}

.scan-line {
  display: flex;
  align-items: center;
  gap: var(--it-space-sm);
  flex-wrap: wrap;
}

.scan-title {
  font-weight: 600;
  color: var(--it-text-primary);
}

.scan-time {
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
}

.scan-numbers {
  gap: var(--it-space-lg);
  font-size: var(--it-font-body);
  color: var(--it-text-regular);
}

.num-danger {
  color: var(--it-color-danger);
}

.num-warning {
  color: var(--it-color-warning);
}
</style>
