<template>
  <div class="it-page">
    <header class="it-page-header">
      <h2 class="it-page-title">仪表盘</h2>
      <p class="it-page-subtitle">欢迎回来，{{ userName }}。云资源、邮件、主机等运维入口集中在此。</p>
    </header>

    <section v-loading="loading" class="it-stat-row">
      <!-- 带 path 的卡片可点击跳转（云资源两张卡跳对应 Tab） -->
      <div
        v-for="stat in stats"
        :key="stat.label"
        class="it-stat-card"
        :class="{ 'stat-clickable': !!stat.path }"
        @click="stat.path && router.push(stat.path)"
      >
        <div
          class="it-stat-icon"
          :style="{ color: stat.color, backgroundColor: `color-mix(in srgb, ${stat.color} 16%, var(--it-bg-card))` }"
        >
          <el-icon><component :is="stat.icon" /></el-icon>
        </div>
        <div>
          <span class="it-stat-value">{{ stat.value === null ? '—' : stat.value }}</span>
          <span class="it-stat-label">{{ stat.label }}</span>
        </div>
      </div>
    </section>

    <section class="it-panel-row">
      <el-card>
        <template #header>
          <span class="it-card-title">云账号厂商分布</span>
        </template>
        <v-chart v-if="providerData.length" class="dashboard-chart" :option="pieOption" autoresize />
        <el-empty v-else description="暂无云账号" :image-size="80" />
      </el-card>

      <el-card>
        <template #header>
          <span class="it-card-title">功能模块</span>
        </template>
        <div class="quick-grid">
          <button
            v-for="mod in modules"
            :key="mod.path"
            type="button"
            class="quick-item"
            @click="router.push(mod.path)"
          >
            <el-icon :style="{ color: mod.color }"><component :is="mod.icon" /></el-icon>
            <span>{{ mod.label }}</span>
          </button>
        </div>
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
import { PieChart } from 'echarts/charts'
import { TooltipComponent, LegendComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import {
  CreditCard,
  Monitor,
  User,
  Message,
  Connection,
  Search,
  EditPen,
  Iphone,
  Lock,
  Box,
  Bell
} from '@element-plus/icons-vue'

import { useUserStore } from '../stores/userStore'
import cloudAccountApi from '../services/cloudAccountApi'
import cloudResourceApi from '../services/cloudResourceApi'
import alarmScanApi from '../services/alarmScanApi'
import hostsApi from '../services/hostsApi'
import groupApi from '../services/groupApi'
import emailApi from '../services/emailApi'
import { chartThemeColors } from '../utils/chartTheme'
import { themeState } from '../utils/theme'

use([CanvasRenderer, PieChart, TooltipComponent, LegendComponent])

const router = useRouter()
const userStore = useUserStore()
const userName = computed(() => userStore.userInfo?.name || userStore.userName || '—')

const loading = ref(true)
const accountTotal = ref(null)
const hostTotal = ref(null)
const groupTotal = ref(null)
const mailboxTotal = ref(null)
const providerData = ref([])
// 云资源两张首排卡：全账号活跃资产汇总、最近一次扫描的未配规则数
const cloudAssetTotal = ref(null)
const lastScanUncovered = ref(null)

// 厂商代码到展示名的映射；未收录的厂商原样展示代码
const PROVIDER_NAMES = {
  aliyun: '阿里云',
  huaweicloud: '华为云',
  volcengine: '火山引擎',
  tencentcloud: '腾讯云'
}

// 云资源两张卡置首排最前（2026-12-07 用户议定：仪表盘首排优先展示云资源）；
// path 存在时卡片可点击，未配规则卡直达扫描检查 Tab
const stats = computed(() => [
  { label: '云活跃资产', value: cloudAssetTotal.value, icon: Box, color: 'var(--it-color-primary)', path: '/cloud-resources' },
  { label: '最近扫描未配规则', value: lastScanUncovered.value, icon: Bell, color: 'var(--it-color-danger)', path: '/cloud-resources?tab=scan' },
  { label: '云账号', value: accountTotal.value, icon: CreditCard, color: 'var(--it-color-primary)' },
  { label: '远程主机', value: hostTotal.value, icon: Monitor, color: 'var(--it-color-success)' },
  { label: '运维组', value: groupTotal.value, icon: User, color: 'var(--it-color-warning)' },
  { label: '邮箱', value: mailboxTotal.value, icon: Message, color: 'var(--it-color-danger)' }
])

const modules = [
  { label: '云资源管理', path: '/cloud-resources', icon: Box, color: 'var(--it-color-primary)' },
  { label: '共享带宽', path: '/shared-bandwidth', icon: Connection, color: 'var(--it-color-primary)' },
  { label: '邮件监控', path: '/email-monitor', icon: Message, color: 'var(--it-color-danger)' },
  { label: 'OP查询', path: '/op-query', icon: Search, color: 'var(--it-color-info)' },
  { label: 'Hosts管理', path: '/hosts-management', icon: EditPen, color: 'var(--it-color-warning)' },
  { label: '公网IP查询', path: '/public-ip', icon: Iphone, color: 'var(--it-color-success)' },
  { label: '密码生成器', path: '/password-generator', icon: Lock, color: 'var(--it-color-info)' }
]

const pieOption = computed(() => {
  const tc = chartThemeColors(themeState.mode)
  return {
    color: tc.palette,
    tooltip: { trigger: 'item' },
    legend: { bottom: 0, icon: 'circle', textStyle: { color: tc.textColor } },
    series: [
      {
        type: 'pie',
        radius: ['42%', '68%'],
        center: ['50%', '44%'],
        itemStyle: { borderRadius: 6, borderColor: tc.pieBorder, borderWidth: 2 },
        label: { show: false },
        data: providerData.value
      }
    ]
  }
})

// 拦截器交给组件的是 {code, message, data, trace_id} 外壳，载荷在 res.data。
// 三个列表接口现已统一为 data.items + data.pagination{page, per_page, total, total_pages}
// （oper-groups 旧外壳 oper_groups/total 已由后端 2026-12-06 破坏性变更统一）
const loadHostCount = async () => {
  const res = await hostsApi.getRemoteHosts({ page: 1, per_page: 1 })
  hostTotal.value = res?.data?.pagination?.total ?? 0
}

const loadGroupCount = async () => {
  const res = await groupApi.getGroups({ page: 1, page_size: 1 })
  groupTotal.value = res?.data?.pagination?.total ?? 0
}

const loadMailboxCount = async () => {
  const res = await emailApi.getMailboxes({ page: 1, per_page: 1 })
  mailboxTotal.value = res?.data?.pagination?.total ?? 0
}

const loadAccounts = async () => {
  const res = await cloudAccountApi.getCloudAccounts()
  const payload = res?.data
  const list = Array.isArray(payload) ? payload : payload?.items ?? []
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

// 活跃资产是 per 账号的 summary 聚合：账号数少，逐账号并行拉取，单账号失败计 0 不影响其他格
const loadCloudAssetCount = async (accounts) => {
  const summaries = await Promise.allSettled(
    accounts.map(item => cloudResourceApi.getSummary({ account: item.en_name }))
  )
  cloudAssetTotal.value = summaries.reduce(
    (sum, r) => sum + (r.status === 'fulfilled' ? (r.value?.data?.active_count ?? 0) : 0),
    0
  )
}

// 全局最近一次扫描（不限账号，历史按时间倒序）；无扫描记录时保持 null 显示「—」
const loadLastScan = async () => {
  const res = await alarmScanApi.getScans({ page: 1, per_page: 1 })
  const latest = res?.data?.items?.[0]
  lastScanUncovered.value = latest?.stats?.uncovered ?? null
}

onMounted(async () => {
  // 各统计互相独立，任一失败只影响自己那格（错误提示由拦截器统一出口）
  const results = await Promise.allSettled([
    (async () => {
      const accounts = await loadAccounts()
      await loadCloudAssetCount(accounts)
    })(),
    loadLastScan(),
    loadHostCount(),
    loadGroupCount(),
    loadMailboxCount()
  ])
  for (const r of results) {
    if (r.status === 'rejected') console.error('仪表盘统计加载失败:', r.reason)
  }
  loading.value = false
})
</script>

<style scoped>
.stat-clickable {
  cursor: pointer;
  transition: box-shadow 0.2s;
}

.stat-clickable:hover {
  box-shadow: var(--it-shadow-card-hover);
}

.dashboard-chart {
  width: 100%;
  height: 260px;
}

.quick-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--it-space-md);
}

.quick-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--it-space-sm);
  padding: var(--it-space-lg) var(--it-space-sm);
  border: 1px solid var(--it-border-lighter);
  border-radius: var(--it-radius-base);
  background: var(--it-bg-card);
  font-size: var(--it-font-body);
  color: var(--it-text-regular);
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s, color 0.2s;
}

.quick-item:hover {
  border-color: var(--it-color-primary);
  color: var(--it-color-primary);
  box-shadow: var(--it-shadow-card-hover);
}

.quick-item .el-icon {
  font-size: 22px;
}
</style>
