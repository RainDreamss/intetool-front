<template>
  <div class="scan-schedules">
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
        <el-button :icon="Refresh" @click="loadSchedules">刷新</el-button>
        <el-button v-if="canManage" type="primary" :icon="Plus" :disabled="!accounts.length" @click="openCreateDialog">
          新建计划
        </el-button>
      </div>
      <span class="toolbar-hint">
        调度器每 60 秒检查到期计划，以创建人身份发起普通扫描（与手动扫描同管线）；每个账号最多一条计划
      </span>
    </div>

    <el-table :data="list" stripe v-loading="loading" style="width: 100%">
      <el-table-column label="云账号" min-width="140">
        <template #default="{ row }">
          {{ accountLabel(row.account_en_name) }}
        </template>
      </el-table-column>
      <el-table-column label="启用" width="80">
        <template #default="{ row }">
          <el-switch
            :model-value="row.enabled"
            :disabled="!canManage"
            :loading="togglingId === row.id"
            @change="(val) => handleToggleEnabled(row, val)"
          />
        </template>
      </el-table-column>
      <el-table-column label="扫描间隔" width="100">
        <template #default="{ row }">
          {{ humanInterval(row.interval_minutes) }}
        </template>
      </el-table-column>
      <el-table-column label="扫描 Profile" min-width="130">
        <template #default="{ row }">
          <span v-if="row.profile_id">{{ profileName(row.profile_id) || `#${row.profile_id}` }}</span>
          <el-tag v-else size="small" effect="plain" type="info">自动解析</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="扫描范围" width="100">
        <template #default="{ row }">
          <el-tag size="small" effect="plain" :type="row.scope ? 'warning' : 'info'">
            {{ row.scope ? '自定义' : '默认全量' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="最近触发" min-width="180">
        <template #default="{ row }">
          <div class="last-trigger">
            <!-- 状态三态（后端 cd069e5）：triggered / skipped_in_flight（正常跳过非错误）/ error -->
            <el-tooltip v-if="row.last_status === 'triggered'" content="已成功创建扫描任务，结果见「扫描检查」页历史" placement="top">
              <el-tag size="small" type="success" effect="light">已触发</el-tag>
            </el-tooltip>
            <el-tooltip v-else-if="row.last_status === 'skipped_in_flight'" content="到期时该账号已有扫描在跑，本轮正常跳过（非错误），下个周期再试" placement="top">
              <el-tag size="small" type="info" effect="light">跳过 · 扫描运行中</el-tag>
            </el-tooltip>
            <el-tooltip v-else-if="row.last_status === 'error'" placement="top" :popper-style="{ maxWidth: '420px' }">
              <template #content>
                {{ row.last_error || '未知错误' }}
                （请先在「资产清单」「告警规则」页完成该账号的资产与规则同步）
              </template>
              <el-tag size="small" type="danger" effect="light">失败</el-tag>
            </el-tooltip>
            <span v-else class="never-run">尚未触发</span>
            <span class="last-run-time">{{ row.last_run_at ? fmtTime(row.last_run_at) : '' }}</span>
          </div>
        </template>
      </el-table-column>
      <el-table-column v-if="canManage" label="操作" width="140" fixed="right">
        <template #default="{ row }">
          <el-button type="primary" size="small" @click="openEditDialog(row)">编辑</el-button>
          <el-button type="danger" size="small" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      v-model:current-page="pagination.page"
      v-model:page-size="pagination.per_page"
      :page-sizes="[10, 20, 50, 100]"
      :total="pagination.total"
      layout="total, sizes, prev, pager, next"
      @size-change="handleSizeChange"
      @current-change="loadSchedules"
      class="pagination"
    />

    <el-dialog
      v-model="dialogVisible"
      :title="dialogMode === 'create' ? '新建定时扫描计划' : '编辑定时扫描计划'"
      width="560px"
      @close="resetForm"
    >
      <el-form :model="form" :rules="rules" ref="formRef" label-width="110px">
        <el-form-item label="云账号" prop="account" :error="fieldErrors.account">
          <!-- 计划与账号一一绑定（每账号最多一条），创建后不可改账号 -->
          <el-select
            v-if="dialogMode === 'create'"
            v-model="form.account"
            placeholder="请选择云账号"
            filterable
            style="width: 100%;"
            @change="handleDialogAccountChange"
          >
            <el-option v-for="item in accounts" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
          <el-input v-else :model-value="accountLabel(form.account)" disabled />
        </el-form-item>
        <el-form-item label="扫描间隔" prop="interval_minutes" :error="fieldErrors.interval_minutes">
          <el-input-number
            v-model="form.interval_minutes"
            :min="5"
            :max="10080"
            :step="60"
            controls-position="right"
          />
          <span class="unit-text">分钟</span>
          <div class="field-hint">范围 5 分钟 - 7 天（10080 分钟）；监控扫描一般建议 1 天（1440 分钟）</div>
        </el-form-item>
        <el-form-item label="扫描 Profile" prop="profile_id" :error="fieldErrors.profile_id">
          <el-select
            v-model="form.profile_id"
            clearable
            :value-on-clear="null"
            placeholder="自动解析（账号级启用 → 云级默认 → 空配置）"
            style="width: 100%;"
          >
            <el-option
              v-for="p in dialogProfileOptions"
              :key="p.id"
              :label="p.name"
              :value="p.id"
              :disabled="!!p.account_en_name && p.account_en_name !== form.account"
            >
              <span class="profile-option-name">{{ p.name }}</span>
              <el-tag size="small" effect="plain" :type="p.account_en_name ? 'info' : 'warning'">
                {{ p.account_en_name ? `账号专用 · ${p.account_en_name}` : '全云默认' }}
              </el-tag>
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="扫描范围">
          <span class="scope-note">默认全量扫描；如需按资源类型 / 地域 / 勾选范围扫描，请到「扫描检查」页手动发起</span>
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="form.enabled" />
          <div v-if="dialogMode === 'create'" class="field-hint">
            注意：新建计划视为立即到期，启用状态下保存后约 1 分钟内就会发起首次扫描
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { Plus, Refresh } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import alarmScanApi from '@/services/alarmScanApi'
import { useFieldErrors } from '@/utils/formErrors'
import { fetchAllPages } from '@/utils/fetchAllPages'

// Phase 3：后端 Validation_Error 字段级标红（:error 绑到 el-form-item）
const { fieldErrors, applyApiError, clearFieldErrors } = useFieldErrors()
import { fmtTime } from '@/utils/datetime'
import { useUserStore } from '@/stores/userStore'

// 定时扫描计划（后端 cd069e5，docs/alarm_scan_api.md 第 8 章）：
// 每账号最多一条；到点由调度器以创建人身份发起普通扫描任务（复用手动扫描全管线）。
// 列表全角色可见，写操作 admin/oper（按钮级显隐只是 UI 门禁，真实校验在后端）
const props = defineProps({
  accounts: { type: Array, default: () => [] }, // { value: en_name, label: cn_name, cloud_provider }
  defaultAccount: { type: String, default: '' }, // 页头当前选中账号，仅用于新建对话框预填
  active: { type: Boolean, default: false }
})

const userStore = useUserStore()
const canManage = computed(() => userStore.isAdmin || userStore.isOperator)

const list = ref([])
const loading = ref(false)
const filterAccount = ref('')
const pagination = reactive({ page: 1, per_page: 20, total: 0 })
const togglingId = ref(null)

// profile 候选与 id→名称映射（查询全角色；用逐页拉全工具拉全量，避免超 100 条静默缺漏）
const profiles = ref([])

const loadProfiles = async () => {
  try {
    profiles.value = await fetchAllPages(alarmScanApi.getProfiles)
  } catch (error) {
    console.error('加载扫描 Profile 失败:', error)
    profiles.value = []
  }
}

const loadSchedules = async () => {
  loading.value = true
  try {
    const params = { page: pagination.page, per_page: pagination.per_page }
    if (filterAccount.value) params.account = filterAccount.value
    const res = await alarmScanApi.getScanSchedules(params)
    list.value = res.data.items || []
    pagination.total = res.data.pagination?.total || 0
  } catch (error) {
    console.error('加载定时扫描计划失败:', error)
    list.value = []
    pagination.total = 0
  } finally {
    loading.value = false
  }
}

const handleFilterChange = () => {
  pagination.page = 1
  loadSchedules()
}

const handleSizeChange = () => {
  pagination.page = 1
  loadSchedules()
}

const accountLabel = (enName) => props.accounts.find(item => item.value === enName)?.label || enName

const profileName = (id) => profiles.value.find(p => p.id === id)?.name || null

const humanInterval = (minutes) => {
  if (!minutes) return '-'
  if (minutes % 1440 === 0) return `${minutes / 1440} 天`
  if (minutes % 60 === 0) return `${minutes / 60} 小时`
  return `${minutes} 分钟`
}

// ---- 启用开关（表格内直接 PUT，单字段更新）----
const handleToggleEnabled = async (row, val) => {
  togglingId.value = row.id
  try {
    await alarmScanApi.updateScanSchedule(row.id, { enabled: val })
    row.enabled = val
    ElMessage.success(val ? '已启用' : '已停用')
  } catch (error) {
    console.error('更新计划启用状态失败:', error)
    // 失败回滚：switch 是非受控绑定（:model-value），重拉列表恢复真实状态
    loadSchedules()
  } finally {
    togglingId.value = null
  }
}

// ---- 新建 / 编辑对话框 ----
const dialogVisible = ref(false)
const dialogMode = ref('create')
const submitting = ref(false)
const formRef = ref(null)
const editingId = ref(null)

const form = reactive({
  account: '',
  interval_minutes: 1440,
  profile_id: null,
  enabled: true
})

const rules = {
  account: [{ required: true, message: '请选择云账号', trigger: 'change' }],
  interval_minutes: [
    { required: true, message: '请输入扫描间隔', trigger: 'blur' },
    { type: 'integer', min: 5, max: 10080, message: '扫描间隔范围为 5-10080 分钟', trigger: 'blur' }
  ]
}

// profile 候选按所选账号的厂商过滤；他账号的账号级 profile 禁用（同 ScanCenter 的规则），
// 后端另有「profile 与账号不匹配」400 兜底
const dialogProfileOptions = computed(() => {
  const provider = props.accounts.find(item => item.value === form.account)?.cloud_provider
  if (!provider) return []
  return profiles.value.filter(p => p.provider === provider)
})

// 切换账号后，已选的账号级 profile 可能不再适用，清空回自动解析
const handleDialogAccountChange = () => {
  form.profile_id = null
}

const openCreateDialog = () => {
  dialogMode.value = 'create'
  editingId.value = null
  Object.assign(form, {
    account: props.defaultAccount || '',
    interval_minutes: 1440,
    profile_id: null,
    enabled: true
  })
  dialogVisible.value = true
}

const openEditDialog = (row) => {
  dialogMode.value = 'edit'
  editingId.value = row.id
  Object.assign(form, {
    account: row.account_en_name,
    interval_minutes: row.interval_minutes,
    profile_id: row.profile_id ?? null,
    enabled: row.enabled
  })
  dialogVisible.value = true
}

const resetForm = () => {
  clearFieldErrors()
  formRef.value?.clearValidate()
}

const handleSubmit = async () => {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    // profile_id 显式 null = 自动解析（创建即默认语义；编辑时 null 表示恢复自动）
    // scope 不提交：v1 不做范围编辑，创建走后端默认全量，编辑保持原值
    if (dialogMode.value === 'create') {
      await alarmScanApi.createScanSchedule({
        account: form.account,
        interval_minutes: form.interval_minutes,
        profile_id: form.profile_id,
        enabled: form.enabled
      })
      ElMessage.success('创建成功')
    } else {
      await alarmScanApi.updateScanSchedule(editingId.value, {
        interval_minutes: form.interval_minutes,
        profile_id: form.profile_id,
        enabled: form.enabled
      })
      ElMessage.success('更新成功')
    }
    dialogVisible.value = false
    loadSchedules()
  } catch (error) {
    applyApiError(error)
    console.error('提交定时扫描计划失败:', error)
  } finally {
    submitting.value = false
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除账号 "${accountLabel(row.account_en_name)}" 的定时扫描计划吗？`,
      '确认删除',
      { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' }
    )
    await alarmScanApi.deleteScanSchedule(row.id)
    ElMessage.success('删除成功')
    // 当前页删空时回退一页，避免停在空页
    if (list.value.length === 1 && pagination.page > 1) pagination.page -= 1
    loadSchedules()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除定时扫描计划失败:', error)
    }
  }
}

// 切回本 Tab 时轻量重载：调度器每 60s 跑一轮 tick，离开期间的触发状态需要刷新
watch(() => props.active, (val) => {
  if (val) loadSchedules()
})

// 页头账号列表是异步加载的，首次到位后如果本页已激活则拉一次数据
watch(() => props.accounts, (val) => {
  if (val.length && props.active && !list.value.length) loadSchedules()
}, { immediate: false })

onMounted(() => {
  loadSchedules()
  loadProfiles()
})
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
  width: 220px;
}

.toolbar-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.last-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.never-run {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.last-run-time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.pagination {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
}

.unit-text {
  margin-left: 8px;
  color: var(--el-text-color-regular);
}

.field-hint {
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.profile-option-name {
  margin-right: 8px;
}

.scope-note {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.6;
}
</style>
