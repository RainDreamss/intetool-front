<template>
  <div class="it-page">
    <!-- 账号选择器放页头右侧：全模块共享的上下文，不单独占一张卡（原卡片两行浪费纵向空间） -->
    <div class="it-page-header">
      <div>
        <h2 class="it-page-title">云资源管理</h2>
        <p class="it-page-subtitle">云资产清单 · 告警规则同步 · 云监控覆盖扫描</p>
      </div>
      <div class="header-account">
        <span class="header-account-label">云账号</span>
        <el-select
          v-model="account"
          placeholder="请选择云账号"
          filterable
          :loading="accountsLoading"
          class="account-select"
        >
          <el-option v-for="item in accounts" :key="item.value" :label="item.label" :value="item.value">
            <span class="option-name">{{ item.label }}</span>
            <el-tag
              size="small"
              effect="plain"
              :type="SUPPORTED_PROVIDERS.includes(item.cloud_provider) ? 'success' : 'info'"
            >
              {{ PROVIDER_LABELS[item.cloud_provider] || item.cloud_provider }}
            </el-tag>
          </el-option>
        </el-select>
        <span v-if="account && !canOperateProvider" class="account-hint">
          该云厂商暂不支持刷新 / 同步 / 扫描，即将支持（查询不受影响）
        </span>
        <span v-else-if="!accountsLoading && !accounts.length" class="account-hint">
          暂无云账号；管理员可经右上角头像下拉「云账号管理」添加
        </span>
      </div>
    </div>

    <!-- Tab 懒渲染 + 常驻（element-plus lazy）：任务轮询与资产勾选状态在切换 Tab 后仍需保留 -->
    <el-tabs v-model="activeTab" type="border-card" class="module-tabs">
      <el-tab-pane name="inventory" lazy>
        <template #label>
          <div class="tab-label"><el-icon><Box /></el-icon><span>资产清单</span></div>
        </template>
        <ResourceInventory
          :account="account"
          :provider="provider"
          :can-operate-provider="canOperateProvider"
          @selection-change="handleSelectionChange"
          @scan-with-filters="handleScanWithFilters"
        />
      </el-tab-pane>
      <el-tab-pane name="rules" lazy>
        <template #label>
          <div class="tab-label"><el-icon><Bell /></el-icon><span>告警规则</span></div>
        </template>
        <AlarmRulesPanel
          :account="account"
          :provider="provider"
          :can-operate-provider="canOperateProvider"
          :active="activeTab === 'rules'"
        />
      </el-tab-pane>
      <el-tab-pane name="scan" lazy>
        <template #label>
          <div class="tab-label"><el-icon><Aim /></el-icon><span>扫描检查</span></div>
        </template>
        <ScanCenter
          :account="account"
          :provider="provider"
          :can-operate-provider="canOperateProvider"
          :selected-resource-ids="selectedResourceIds"
          :scope-draft="scanScopeDraft"
          :active="activeTab === 'scan'"
          @goto-tab="(name) => (activeTab = name)"
          @draft-consumed="scanScopeDraft = null"
        />
      </el-tab-pane>
      <!-- 定时计划（后端 cd069e5）：全角色可见，写操作按钮在组件内按 admin/oper 显隐 -->
      <el-tab-pane name="schedule" lazy>
        <template #label>
          <div class="tab-label"><el-icon><Timer /></el-icon><span>定时计划</span></div>
        </template>
        <ScanSchedules
          :accounts="accounts"
          :default-account="account"
          :active="activeTab === 'schedule'"
        />
      </el-tab-pane>
      <!-- 屏蔽管理（后端 591ecff 处置闭环）：全角色可见，写操作按钮在组件内按 admin/oper 显隐 -->
      <el-tab-pane name="shields" lazy>
        <template #label>
          <div class="tab-label"><el-icon><CircleClose /></el-icon><span>屏蔽管理</span></div>
        </template>
        <ScanShields
          :accounts="accounts"
          :default-account="account"
          :active="activeTab === 'shields'"
        />
      </el-tab-pane>
      <!-- 配置管理仅 admin 可见（profile / 映射表写操作后端也仅 admin） -->
      <el-tab-pane v-if="isAdmin" name="config" lazy>
        <template #label>
          <div class="tab-label"><el-icon><Setting /></el-icon><span>配置管理</span></div>
        </template>
        <ScanConfig :accounts="accounts" />
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { Box, Bell, Aim, Setting, Timer, CircleClose } from '@element-plus/icons-vue'
import cloudAccountApi from '../services/cloudAccountApi'
import { useUserStore } from '../stores/userStore'
import { fetchAllPages } from '../utils/fetchAllPages'
import ResourceInventory from './cloud-resource/ResourceInventory.vue'
import AlarmRulesPanel from './cloud-resource/AlarmRulesPanel.vue'
import ScanCenter from './cloud-resource/ScanCenter.vue'
import ScanSchedules from './cloud-resource/ScanSchedules.vue'
import ScanShields from './cloud-resource/ScanShields.vue'
import ScanConfig from './cloud-resource/ScanConfig.vue'

const userStore = useUserStore()
const route = useRoute()
const isAdmin = computed(() => userStore.isAdmin)

// 资源清单 / 告警规则同步 / 扫描的支持矩阵，与后端 cid_data_service.RESOURCE/ALARM_SYNC_SUPPORTED_PROVIDERS
// 保持一致：四云全部交付（Phase 5 c314038/03e1b67 + 华为 588621f）。门控与「即将支持」
// 提示仅对未来新增厂商生效。华为有顺序依赖（先刷资产再同步规则），在 AlarmRulesPanel 内做前置置灰。
// 注意：SharedBandwidth.vue 的同名 SUPPORTED_PROVIDERS 是带宽排行自己的矩阵（不含腾讯），两者不联动。
const SUPPORTED_PROVIDERS = ['aliyun', 'volcengine', 'tencentcloud', 'huaweicloud']
const PROVIDER_LABELS = {
  aliyun: '阿里云',
  huaweicloud: '华为云',
  tencentcloud: '腾讯云',
  volcengine: '火山云'
}

const accounts = ref([]) // { value: en_name, label: cn_name, cloud_provider }
const accountsLoading = ref(false)
const account = ref('')
// 资产清单 Tab 的勾选跨 Tab 共享：扫描检查的「按勾选资源」模式直接消费
const selectedResourceIds = ref([])

// 支持 ?tab= 深链（仪表盘「最近扫描未配规则」卡直达扫描检查 Tab）。
// 必须在 setup 期定值而非 onMounted：lazy pane 会先渲染初始 activeTab 再切换，
// 深链进入其他 Tab 时 inventory 也会被挂载，白发一轮资产接口并触发
// ECharts「容器零尺寸」告警（图表随不可见 pane 初始化）
const ALLOWED_TABS = ['inventory', 'rules', 'scan', 'schedule', 'shields', 'config']
const initialTab = String(route.query.tab || '')
const activeTab = ref(
  ALLOWED_TABS.includes(initialTab) && (initialTab !== 'config' || isAdmin.value)
    ? initialTab
    : 'inventory'
)

const provider = computed(() => accounts.value.find(item => item.value === account.value)?.cloud_provider || '')
const canOperateProvider = computed(() => SUPPORTED_PROVIDERS.includes(provider.value))

const fetchAccounts = async () => {
  accountsLoading.value = true
  try {
    const items = await fetchAllPages(cloudAccountApi.getCloudAccounts)
    accounts.value = items.map(item => ({
      value: item.en_name,
      label: item.cn_name || item.en_name,
      cloud_provider: item.cloud_provider
    }))
    // 默认选中第一个可操作（阿里云）账号；没有则选第一个账号（查询类功能仍可用）
    if (!accounts.value.some(item => item.value === account.value)) {
      const preferred = accounts.value.find(item => SUPPORTED_PROVIDERS.includes(item.cloud_provider))
      account.value = (preferred || accounts.value[0])?.value || ''
    }
  } catch (error) {
    // 401 等错误由 api.js 拦截器统一处理（弹登录框），这里只做状态清理
    console.error('加载云账号列表失败:', error)
    accounts.value = []
  } finally {
    accountsLoading.value = false
  }
}

const handleSelectionChange = (ids) => {
  selectedResourceIds.value = ids
}

// 清单「按当前筛选扫描」的草稿：切到扫描检查 Tab 后由 ScanCenter 消费并回清
const scanScopeDraft = ref(null)
const handleScanWithFilters = (draft) => {
  scanScopeDraft.value = draft
  activeTab.value = 'scan'
}

// 切换账号后旧勾选全部失效（资源归属旧账号），未消费的筛选草稿同理
watch(account, () => {
  selectedResourceIds.value = []
  scanScopeDraft.value = null
})

// 登录成功后重新拉账号（全局事件约定，同 SharedBandwidth）
const handleLoginSuccess = () => {
  fetchAccounts()
}

onMounted(() => {
  window.addEventListener('login-success', handleLoginSuccess)
  fetchAccounts()
})

onBeforeUnmount(() => {
  window.removeEventListener('login-success', handleLoginSuccess)
})
</script>

<style scoped>
/* 页头全局类是「标题 + 说明」左对齐布局，这里覆盖为两端对齐以承载右侧账号选择器 */
.it-page-header {
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
}

.header-account {
  display: flex;
  align-items: center;
  gap: var(--it-space-md);
  flex-wrap: wrap;
}

.header-account-label {
  font-size: var(--it-font-body);
  font-weight: 500;
  color: var(--it-text-regular);
}

.account-select {
  width: 240px;
}

.option-name {
  margin-right: var(--it-space-sm);
}

.account-hint {
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
}

.module-tabs {
  background: var(--it-bg-card);
  border: 1px solid var(--it-border-lighter);
  border-radius: var(--it-radius-base);
  box-shadow: var(--it-shadow-card);
  overflow: hidden;
}

.module-tabs :deep(> .el-tabs__header) {
  background: var(--it-bg-soft);
  border-bottom: 1px solid var(--it-border-lighter);
  margin: 0;
}

.module-tabs :deep(> .el-tabs__header .el-tabs__nav-wrap::after) {
  display: none;
}

.module-tabs :deep(> .el-tabs__header .el-tabs__item) {
  color: var(--it-text-regular);
  font-weight: 500;
  height: 44px;
  line-height: 44px;
  border: none;
  transition: color 0.2s ease;
}

.module-tabs :deep(> .el-tabs__header .el-tabs__item:hover) {
  color: var(--it-color-primary);
}

.module-tabs :deep(> .el-tabs__header .el-tabs__item.is-active) {
  color: var(--it-color-primary);
  background: var(--it-bg-card);
  font-weight: 600;
  border-bottom: 2px solid var(--it-color-primary);
}

.module-tabs :deep(.el-tabs__content) {
  padding: var(--it-space-lg);
  background: var(--it-bg-card);
}

.tab-label {
  display: flex;
  align-items: center;
  gap: var(--it-space-sm);
  font-weight: 500;
}
</style>
