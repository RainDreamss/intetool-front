<template>
  <div class="scan-shields">
    <div class="toolbar">
      <div class="toolbar-left">
        <el-select
          v-model="filterAccount"
          placeholder="全部账号"
          clearable
          filterable
          class="filter-select"
          @change="handleFilterChange"
        >
          <el-option v-for="item in accounts" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
        <el-select v-model="filterStatus" class="status-select" @change="handleFilterChange">
          <el-option label="全部状态" value="all" />
          <el-option label="屏蔽中" value="active" />
          <el-option label="到期待复核" value="expired" />
          <el-option label="资源已释放" value="released" />
          <el-option label="已解除" value="revoked" />
        </el-select>
        <el-button :icon="Refresh" @click="loadShields">刷新</el-button>
        <el-button v-if="canManage" type="primary" :icon="Plus" :disabled="!accounts.length" @click="openCreate">
          新建屏蔽
        </el-button>
      </div>
      <span class="toolbar-hint">
        屏蔽仅服务真豁免监控的资源；资源释放自动失效，到期自动重新浮出到扫描结果供复核
      </span>
    </div>

    <el-table :data="list" stripe v-loading="loading" style="width: 100%">
      <el-table-column label="云账号" min-width="120">
        <template #default="{ row }">
          {{ accountLabel(row.account_en_name) }}
        </template>
      </el-table-column>
      <el-table-column prop="resource_id" label="资源 ID" min-width="170" show-overflow-tooltip />
      <el-table-column label="资源名称" min-width="130" show-overflow-tooltip>
        <template #default="{ row }">{{ row.resource_name || '-' }}</template>
      </el-table-column>
      <el-table-column prop="reason" label="豁免理由" min-width="180" show-overflow-tooltip />
      <el-table-column label="有效期" width="170">
        <template #default="{ row }">
          <el-tag v-if="!row.expires_at" size="small" effect="plain" type="warning">永久</el-tag>
          <span v-else>{{ formatDate(row.expires_at) }}</span>
          <!-- 永久屏蔽靠可见性防腐：持续展示已屏蔽天数，提醒定期复核 -->
          <div v-if="isActiveLike(row)" class="shield-days">已屏蔽 {{ shieldDays(row) }} 天</div>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="120">
        <template #default="{ row }">
          <!-- 展示一律用 effective_status：「已到期」不落库（status 仍 active），派生态才准确 -->
          <el-tag size="small" effect="light" :type="STATUS_TAG[row.effective_status] || 'info'">
            {{ STATUS_LABEL[row.effective_status] || row.effective_status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="创建时间" width="165">
        <template #default="{ row }">{{ formatDate(row.created_at) }}</template>
      </el-table-column>
      <el-table-column v-if="canManage" label="操作" width="150" fixed="right">
        <template #default="{ row }">
          <template v-if="isActiveLike(row)">
            <el-button size="small" text type="primary" @click="openEdit(row)">
              {{ row.effective_status === 'expired' ? '续期' : '编辑' }}
            </el-button>
            <el-button size="small" text type="danger" @click="handleRevoke(row)">解除</el-button>
          </template>
          <!-- released/revoked 行 PUT 会 400，引导走 POST 复活（upsert 语义） -->
          <el-button v-else size="small" text type="primary" @click="openRevive(row)">重新屏蔽</el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty
          :image-size="72"
          description="暂无屏蔽记录；屏蔽只用于真豁免监控的资源，不是「稍后再说」的消音器"
        />
      </template>
    </el-table>

    <el-pagination
      v-model:current-page="pagination.page"
      v-model:page-size="pagination.per_page"
      :page-sizes="[10, 20, 50, 100]"
      :total="pagination.total"
      layout="total, sizes, prev, pager, next"
      @size-change="handleSizeChange"
      @current-change="loadShields"
      class="pagination"
    />

    <ShieldDialog
      v-model="dialogVisible"
      :mode="dialogMode"
      :allow-pick-account="dialogMode === 'create' && !dialogPrefill.resource_id"
      :accounts="accounts"
      :prefill="dialogPrefill"
      :shield-row="dialogRow"
      @success="handleDialogSuccess"
    />
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { Plus, Refresh } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import alarmScanApi from '@/services/alarmScanApi'
import { useUserStore } from '@/stores/userStore'
import ShieldDialog from './ShieldDialog.vue'

// 扫描屏蔽管理（后端 591ecff，docs/alarm_scan_api.md §9）：
// 屏蔽键 (account_en_name, resource_id)；列表全角色可见，写操作 admin/oper（按钮级显隐只是 UI 门禁，真实校验在后端）
const props = defineProps({
  accounts: { type: Array, default: () => [] }, // { value: en_name, label: cn_name, cloud_provider }
  defaultAccount: { type: String, default: '' }, // 页头当前选中账号，仅用于新建对话框预填
  active: { type: Boolean, default: false }
})

const userStore = useUserStore()
const canManage = computed(() => userStore.isAdmin || userStore.isOperator)

const STATUS_LABEL = {
  active: '屏蔽中',
  expired: '到期待复核',
  released: '资源已释放',
  revoked: '已解除'
}
const STATUS_TAG = { active: 'success', expired: 'warning', released: 'info', revoked: 'info' }

const list = ref([])
const loading = ref(false)
const filterAccount = ref('')
const filterStatus = ref('all')
const pagination = reactive({ page: 1, per_page: 20, total: 0 })

const loadShields = async () => {
  loading.value = true
  try {
    const params = {
      status: filterStatus.value,
      page: pagination.page,
      per_page: pagination.per_page
    }
    if (filterAccount.value) params.account_en_name = filterAccount.value
    const res = await alarmScanApi.getScanShields(params)
    list.value = res.data.items || []
    pagination.total = res.data.pagination?.total || 0
  } catch (error) {
    console.error('加载扫描屏蔽列表失败:', error)
    list.value = []
    pagination.total = 0
  } finally {
    loading.value = false
  }
}

const handleFilterChange = () => {
  pagination.page = 1
  loadShields()
}

const handleSizeChange = () => {
  pagination.page = 1
  loadShields()
}

const accountLabel = (enName) => props.accounts.find(item => item.value === enName)?.label || enName

const formatDate = (dateString) => {
  if (!dateString) return '-'
  return new Date(dateString).toLocaleString('zh-CN')
}

// active 与派生 expired 都是「在管」的屏蔽（库内 status 均 active），可编辑/解除
const isActiveLike = (row) => row.effective_status === 'active' || row.effective_status === 'expired'

const shieldDays = (row) => {
  const since = row.updated_at || row.created_at
  if (!since) return 0
  const days = Math.floor((Date.now() - new Date(since).getTime()) / 86400000)
  return Number.isNaN(days) ? 0 : Math.max(0, days)
}

// ---- 对话框 ----
const dialogVisible = ref(false)
const dialogMode = ref('create')
const dialogPrefill = ref({})
const dialogRow = ref(null)

const openCreate = () => {
  dialogMode.value = 'create'
  dialogPrefill.value = { account_en_name: props.defaultAccount || '' }
  dialogRow.value = null
  dialogVisible.value = true
}

const openEdit = (row) => {
  dialogMode.value = 'edit'
  dialogRow.value = row
  dialogPrefill.value = {}
  dialogVisible.value = true
}

// released/revoked 行走 POST upsert 复活：预填账号/资源/原理由，到期时间不回填（旧值已过期无意义）
const openRevive = (row) => {
  dialogMode.value = 'create'
  dialogPrefill.value = {
    account_en_name: row.account_en_name,
    resource_id: row.resource_id,
    resource_name: row.resource_name || '',
    reason: row.reason || ''
  }
  dialogRow.value = null
  dialogVisible.value = true
}

const handleDialogSuccess = () => {
  loadShields()
}

const handleRevoke = async (row) => {
  try {
    await ElMessageBox.confirm(
      `确定解除资源 "${row.resource_id}" 的屏蔽吗？解除后该资源立即回到扫描结果的待处置列表。`,
      '确认解除',
      { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' }
    )
    await alarmScanApi.deleteScanShield(row.id)
    ElMessage.success('已解除')
    // 当前页删空时回退一页，避免停在空页
    if (list.value.length === 1 && pagination.page > 1) pagination.page -= 1
    loadShields()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('解除扫描屏蔽失败:', error)
    }
  }
}

// 切回本 Tab 时轻量重载：屏蔽可能在扫描检查 Tab 被行内操作增删
watch(() => props.active, (val) => {
  if (val) loadShields()
})

onMounted(loadShields)
</script>

<style scoped>
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.filter-select {
  width: 200px;
}

.status-select {
  width: 140px;
}

.toolbar-hint {
  font-size: 12px;
  color: var(--it-text-secondary);
}

.shield-days {
  font-size: 12px;
  color: var(--it-text-secondary);
  margin-top: 2px;
}

.pagination {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
}
</style>
