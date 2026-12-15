<template>
  <div class="rules-panel">
    <!-- 操作栏：同步规则（任务态显示进度） + 同步历史。结构与 ResourceInventory 对齐 -->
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
              {{ polling ? '同步中…' : '同步规则' }}
            </el-button>
          </span>
        </el-tooltip>

        <template v-if="currentTask && polling">
          <TaskStatusTag :status="currentTask.status" />
          <el-progress
            :percentage="currentTask.progress || 0"
            :stroke-width="10"
            class="sync-progress"
          />
          <span class="phase-text">{{ phaseLabel(currentTask.phase) }}</span>
          <!-- 协作式取消：请求成功后任务在最近检查点收尾，轮询继续到 failed（error=cancelled by user） -->
          <el-button v-if="canWrite" size="small" text type="danger" @click="handleCancel(currentTask.id)">
            取消
          </el-button>
        </template>
        <span v-else-if="latestSync" class="latest-sync">
          上次同步
          <TaskStatusTag :status="latestSync.status" />
          {{ fmtTime(latestSync.finished_at) }}
        </span>
        <span v-else class="latest-sync">尚未成功同步过规则</span>
      </div>
      <el-button :icon="Clock" @click="openHistory">同步历史</el-button>
    </div>

    <!-- 终态警示（契约见后端 docs/alarm_rule_api.md 第 2/3 节）：
         failed 绝不能渲染成「0 条规则」空态；warning 在 success 时也可能有值（0 规则权限提示 / PARSE_ERROR），必须展示 -->
    <el-alert
      v-if="failedTask"
      type="error"
      :closable="false"
      show-icon
      title="规则同步失败，以下规则清单可能为空或过期"
    >
      <template v-if="failedTask.error" #default>{{ failedTask.error }}</template>
    </el-alert>
    <el-alert
      v-if="warningText"
      type="warning"
      :closable="false"
      show-icon
      title="规则同步完成，但有警示"
    >
      <template #default>{{ warningText }}</template>
    </el-alert>

    <!-- 筛选栏：namespace 精确匹配 / keyword 模糊匹配 / enabled 启停 -->
    <div class="filter-bar">
      <!-- namespace 候选来自列表响应累积（后端无聚合接口），开 allow-create 保留手输精确匹配 -->
      <el-select
        v-model="filters.namespace"
        placeholder="命名空间（可选现存值或输入）"
        filterable
        allow-create
        clearable
        class="filter-namespace"
      >
        <el-option v-for="ns in namespaceOptions" :key="ns" :label="ns" :value="ns" />
      </el-select>
      <el-input
        v-model="filters.keyword"
        placeholder="规则 ID / 名称关键字"
        clearable
        class="filter-keyword"
        @keyup.enter="handleSearch"
      />
      <!-- 空串是「全部」哨兵：el-select 对空串不认 option 的 label，需显式 placeholder 才显示「全部」 -->
      <el-select v-model="filters.enabled" placeholder="全部" class="filter-enabled">
        <el-option label="全部" value="" />
        <el-option label="启用" :value="true" />
        <el-option label="停用" :value="false" />
      </el-select>
      <el-button type="primary" @click="handleSearch">查询</el-button>
      <el-button @click="handleReset">重置</el-button>
    </div>

    <el-table v-loading="listLoading" :data="rules">
      <el-table-column prop="alarm_id" label="规则 ID" min-width="180" show-overflow-tooltip />
      <el-table-column label="规则名称" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">{{ row.alarm_name || '-' }}</template>
      </el-table-column>
      <el-table-column label="命名空间" min-width="160" show-overflow-tooltip>
        <template #default="{ row }">{{ row.namespace || '-' }}</template>
      </el-table-column>
      <el-table-column label="产品分类" width="110">
        <template #default="{ row }">{{ row.product_category || '-' }}</template>
      </el-table-column>
      <el-table-column label="启停" width="90">
        <template #default="{ row }">
          <!-- null = 云侧无启停概念或无法识别，不能当成「停用」展示 -->
          <el-tag v-if="row.enabled === true" type="success" size="small">启用</el-tag>
          <el-tag v-else-if="row.enabled === false" type="info" size="small">停用</el-tag>
          <el-tag v-else type="warning" size="small">未知</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="规则类型" width="120">
        <template #default="{ row }">{{ row.rule_type_raw || '-' }}</template>
      </el-table-column>
      <el-table-column label="覆盖地域" min-width="120">
        <template #default="{ row }">
          <template v-if="row.regions && row.regions.length">{{ row.regions.join('、') }}</template>
          <span v-else>-</span>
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
        @current-change="loadRules"
      />
    </div>

    <!-- 同步历史抽屉 -->
    <el-drawer v-model="historyVisible" title="规则同步历史" size="760px">
      <el-table v-loading="historyLoading" :data="history">
        <el-table-column label="任务" width="70">
          <template #default="{ row }">#{{ row.id }}</template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <TaskStatusTag :status="row.status" />
            <div v-if="row.status === 'running'" class="history-progress">{{ row.progress || 0 }}%</div>
          </template>
        </el-table-column>
        <el-table-column label="规则数" width="80">
          <template #default="{ row }">{{ row.rule_count ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="关联数" width="80">
          <template #default="{ row }">{{ row.assoc_count ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="scope 分布" min-width="180">
          <template #default="{ row }">
            <template v-if="scopeCountEntries(row.scope_counts).length">
              <el-tag
                v-for="[scope, count] in scopeCountEntries(row.scope_counts)"
                :key="scope"
                :type="scope === 'PARSE_ERROR' ? 'warning' : 'info'"
                size="small"
                class="scope-tag"
              >
                {{ scope }} {{ count }}
              </el-tag>
            </template>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="发起时间" width="165">
          <template #default="{ row }">{{ fmtTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="说明" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ row.error || row.warning || '-' }}</template>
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
import alarmRuleApi from '../../services/alarmRuleApi'
import cloudResourceApi from '../../services/cloudResourceApi'
import { createTaskPoller } from '../../utils/taskPoll'
import { useUserStore } from '../../stores/userStore'
import TaskStatusTag from './TaskStatusTag.vue'

// 告警规则面板：与 ResourceInventory 并列在同名 Tab 壳内。
// 契约唯一来源：后端 docs/alarm_rule_api.md（任务行字段、warning 语义、scope_counts、规则行字段）
const props = defineProps({
  account: { type: String, default: '' },
  provider: { type: String, default: '' },
  canOperateProvider: { type: Boolean, default: false },
  active: { type: Boolean, default: false } // 所在 Tab 是否激活：激活时重查华为资产前置
})

const userStore = useUserStore()

// 华为特有顺序依赖（后端 588621f）：告警规则按地域管理，地域清单来自该账号
// 已同步的资产——必须先资产同步成功再同步规则，否则 400（中文引导文案）。
// 这里做前置预检置灰按钮，避免必失败请求；阿里/火山/腾讯无此依赖，恒 true。
// 预检失败（接口异常）时放行，由后端 400 中文提示兜底，不因预检故障卡死入口
const huaweiAssetReady = ref(true)
const checkHuaweiAssetPrereq = async () => {
  if (props.provider !== 'huaweicloud' || !props.account) {
    huaweiAssetReady.value = true
    return
  }
  try {
    const res = await cloudResourceApi.getSyncs({ account: props.account, per_page: 1 })
    const latest = res.data.items?.[0]
    // 资产可用口径与扫描前置一致：success/partial 均算有效快照
    huaweiAssetReady.value = !!latest && ['success', 'partial'].includes(latest.status)
  } catch (error) {
    console.error('检查华为资产同步前置失败:', error)
    huaweiAssetReady.value = true
  }
}

// 写操作 = 角色（admin/oper）且厂商受支持且（华为）资产前置就绪；真实校验在后端，这里只做 UI 显隐/禁用
const canWrite = computed(() =>
  (userStore.isAdmin || userStore.isOperator) && props.canOperateProvider && huaweiAssetReady.value
)
const writeDisabledReason = computed(() => {
  if (!props.canOperateProvider) return '该云厂商即将支持'
  if (!huaweiAssetReady.value) return '华为云告警规则按地域管理，地域清单来自已同步资产：请先在「资产清单」完成刷新资产，再同步规则'
  return '需要管理员或运营角色'
})

// 时间一律 new Date 解析 +00:00 ISO 后转本地时区（仓库约定，无格式 shim）
const fmtTime = (v) => (v ? new Date(v).toLocaleString('zh-CN') : '-')

// 任务阶段文案（后端 docs/alarm_rule_api.md「后台任务模型」：fetch/persist）
const PHASE_LABELS = { fetch: '云端拉取规则', persist: '关联展开落库' }
const phaseLabel = (phase) => PHASE_LABELS[phase] || phase || ''

// ---- 最近一次成功同步（操作栏「上次同步」与警示条的数据源）----
const latestSync = ref(null)

const loadLatestSync = async () => {
  if (!props.account) return
  try {
    // 历史里有失败记录不等于「从未成功过」，取最近一条 success；
    // 后端 1583314 起支持 status 过滤（旧「单页 100 条内找」的缓解措施已移除）
    const res = await alarmRuleApi.getSyncs({ account: props.account, status: 'success', per_page: 1 })
    latestSync.value = res.data.items?.[0] || null
  } catch (error) {
    console.error('加载最近同步记录失败:', error)
    latestSync.value = null
  }
}

// ---- 规则列表（服务端分页，payload 在 res.data）----
const rules = ref([])
const listLoading = ref(false)
const page = ref(1)
const perPage = ref(20)
const total = ref(0)
const filters = reactive({
  namespace: '',
  keyword: '',
  enabled: ''
})

// namespace 筛选候选：后端无聚合接口，改为从每次列表响应累积去重（不额外发请求）。
// 带 namespace 过滤的响应只含该值，故用 Set 跨请求累积；换账号时清空（namespace 属账号维度）
const seenNamespaces = new Set()
const namespaceOptions = ref([])
const collectNamespaceOptions = () => {
  for (const r of rules.value) if (r.namespace) seenNamespaces.add(r.namespace)
  namespaceOptions.value = Array.from(seenNamespaces).sort((a, b) => a.localeCompare(b))
}

const loadRules = async () => {
  if (!props.account) return
  listLoading.value = true
  try {
    const res = await alarmRuleApi.getRules({
      account: props.account,
      namespace: filters.namespace.trim() || undefined,
      keyword: filters.keyword.trim() || undefined,
      // '' 是「全部」的 UI 哨兵，不能把空串传给后端（后端按 bool 校验）
      enabled: filters.enabled === '' ? undefined : filters.enabled,
      page: page.value,
      per_page: perPage.value
    })
    rules.value = res.data.items || []
    total.value = res.data.pagination?.total ?? 0
    collectNamespaceOptions()
  } catch (error) {
    // 用户提示已由 api.js 拦截器统一弹出，这里只做状态清理
    console.error('加载告警规则失败:', error)
    rules.value = []
    total.value = 0
  } finally {
    listLoading.value = false
  }
}

const handleSearch = () => {
  page.value = 1
  loadRules()
}

const handleReset = () => {
  filters.namespace = ''
  filters.keyword = ''
  filters.enabled = ''
  page.value = 1
  loadRules()
}

const handleSizeChange = () => {
  page.value = 1
  loadRules()
}

// 空表文案分三种：从未成功同步过→引导首同步；无筛选但 0 规则→如实说账号无规则
// （典型为 0 规则权限静默场景，警示条会另行给出排查提示）；有筛选→筛选无结果
const emptyText = computed(() => {
  if (!latestSync.value && total.value === 0) {
    return '尚未同步过告警规则，点击「同步规则」发起首次同步'
  }
  const noFilter = !filters.namespace && !filters.keyword && filters.enabled === ''
  if (total.value === 0 && noFilter) return '该账号当前没有告警规则'
  return '没有符合筛选条件的规则'
})

// ---- 同步任务（202 + 轮询，utils/taskPoll.js）----
const lastTerminal = ref(null)

const handleTerminal = (row) => {
  lastTerminal.value = row
  if (row.status === 'success') ElMessage.success('规则同步完成')
  // 终态后数据可能整替更新，规则清单与「上次同步」都要重拉
  loadRules()
  loadLatestSync()
}

const poller = createTaskPoller({
  fetchTask: (id) => alarmRuleApi.getSync(id),
  intervalMs: 3000,
  onTerminal: handleTerminal
})
const currentTask = computed(() => poller.task.value)
const polling = computed(() => poller.polling.value)

// failed 终态：必须展示错误，绝不能把失败渲染成「0 条规则」的空态
const failedTask = computed(() =>
  lastTerminal.value?.status === 'failed' ? lastTerminal.value : null
)

// warning 在 success 时也可能有值（0 规则权限静默失败 / PARSE_ERROR），不得静默
const warningText = computed(() =>
  lastTerminal.value?.warning || latestSync.value?.warning || ''
)

const handleSync = async () => {
  try {
    const res = await alarmRuleApi.startSync({ account: props.account })
    lastTerminal.value = null
    poller.start(res.data) // 202 返回的任务行
  } catch (error) {
    // 提示已由拦截器弹出；409 = 该账号已有进行中任务（如另一标签页发起），接管继续轮询
    console.error('发起规则同步失败:', error)
    if (error.httpStatus === 409) resumeRunningTask()
  }
}

const handleCancel = async (syncId) => {
  try {
    await alarmRuleApi.cancelSync(syncId)
    // 协作式取消：任务在下一检查点收尾，轮询会继续到 failed（error=cancelled by user），属预期
    ElMessage.info('已请求取消，任务将在最近检查点结束')
  } catch (error) {
    console.error('取消规则同步失败:', error)
  }
}

// 进入页面/切账号时，若该账号已有进行中任务（如用户刷新过页面），自动接管继续轮询
const resumeRunningTask = async () => {
  if (!props.account) return
  try {
    const res = await alarmRuleApi.getSyncs({ account: props.account, per_page: 1 })
    const latest = res?.data?.items?.[0]
    if (latest && !poller.isTerminal(latest)) poller.start(latest)
  } catch (error) {
    console.error('检查进行中的规则同步失败:', error)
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
  if (!props.account) return
  historyLoading.value = true
  try {
    const res = await alarmRuleApi.getSyncs({
      account: props.account,
      page: historyPage.value,
      per_page: historyPerPage.value
    })
    history.value = res.data.items || []
    historyTotal.value = res.data.pagination?.total ?? 0
  } catch (error) {
    console.error('加载规则同步历史失败:', error)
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

// scope_counts 为对象（键是 scope 枚举）或 null；模板里遍历成小标签
const scopeCountEntries = (counts) => (counts ? Object.entries(counts) : [])

// ---- 生命周期与账号切换 ----
const loadAll = () => {
  if (!props.account) return
  checkHuaweiAssetPrereq()
  loadLatestSync()
  loadRules()
  resumeRunningTask()
}

// 回到本 Tab 时重查华为资产前置（用户可能刚在「资产清单」完成刷新资产）
watch(() => props.active, (val) => {
  if (val) checkHuaweiAssetPrereq()
})

watch(() => props.account, (val, old) => {
  if (val === old) return
  poller.stop()
  lastTerminal.value = null
  latestSync.value = null
  rules.value = []
  total.value = 0
  page.value = 1
  filters.namespace = ''
  filters.keyword = ''
  filters.enabled = ''
  seenNamespaces.clear()
  namespaceOptions.value = []
  loadAll()
})

onMounted(loadAll)
// 组件卸载必须停表，否则轮询泄漏
onUnmounted(() => poller.stop())
</script>

<style scoped>
.rules-panel {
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

.filter-namespace {
  width: 220px;
}

.filter-keyword {
  width: 220px;
}

.filter-enabled {
  width: 120px;
}

.pagination-bar {
  display: flex;
  justify-content: flex-end;
}

.history-progress {
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
  margin-top: var(--it-space-xs);
}

.scope-tag {
  margin: 0 var(--it-space-xs) var(--it-space-xs) 0;
}
</style>