<template>
  <div class="scan-config-panel">
    <!-- 内层页签：扫描 Profile（过滤配置） / Namespace↔资源类型映射。默认线条型，不再套 border-card -->
    <el-tabs v-model="innerTab">
      <!-- ================= 页签一：扫描 Profile ================= -->
      <el-tab-pane label="扫描过滤配置" name="profiles" lazy>
        <div class="tab-body">
          <!-- 面向不看代码的使用者：先讲清这个配置是什么、不选时会怎样 -->
          <el-alert type="info" :closable="false" show-icon>
            <template #title>什么是扫描过滤配置</template>
            <template #default>
              过滤配置决定「哪些资源参与扫描」：可按类型黑/白名单、地域、标签子串、云原生状态、资源 ID、名称前缀等排除干扰项（如弹性伸缩产生的临时资源）。发起扫描时若不手选配置，系统按「本账号的配置 → 本云默认配置 → 不过滤」顺序自动套用。
            </template>
          </el-alert>
          <div class="filter-bar">
            <el-select
              v-model="profileFilters.provider"
              clearable
              placeholder="全部厂商"
              class="filter-provider"
              @change="handleProfileProviderChange"
            >
              <el-option label="全部厂商" value="" />
              <el-option
                v-for="p in PROVIDER_OPTIONS"
                :key="p.value"
                :label="p.label"
                :value="p.value"
              />
            </el-select>
            <el-select
              v-model="profileFilters.account"
              clearable
              filterable
              placeholder="全部账号"
              class="filter-account"
              @change="handleProfileFilterChange"
            >
              <el-option label="全部账号" value="" />
              <el-option
                v-for="acc in profileFilterAccountOptions"
                :key="acc.value"
                :label="acc.label"
                :value="acc.value"
              />
            </el-select>
            <div class="filter-actions">
              <el-button type="primary" :icon="Plus" @click="openCreateProfile">新建过滤配置</el-button>
            </div>
          </div>

          <!-- 当前生效配置（后端 05a294b GET /scan-profiles/resolve，与扫描时自动解析严格同源，
               替代前端拉全列表自行推断）；仅选中具体账号时展示 -->
          <div v-if="profileFilters.account && resolvedInfo" class="resolve-banner">
            <span class="resolve-label">该账号当前生效：</span>
            <template v-if="resolvedInfo.resolved">
              <el-tag size="small" :type="resolvedInfo.source === 'account' ? 'success' : 'warning'" effect="plain">
                {{ resolvedInfo.source === 'account' ? '账号级' : '云级默认' }}
              </el-tag>
              <span class="resolve-name">{{ resolvedInfo.resolved.name }}</span>
            </template>
            <el-tag v-else size="small" type="info" effect="plain">空配置（不过滤）</el-tag>
          </div>

          <el-table v-loading="profileLoading" :data="profiles">
            <el-table-column prop="name" label="名称" min-width="160" show-overflow-tooltip />
            <el-table-column label="厂商" width="110">
              <template #default="{ row }">
                <el-tag size="small" effect="plain">{{ providerLabel(row.provider) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="适用账号" min-width="140">
              <template #default="{ row }">
                <div v-if="row.account_en_name" class="account-cell">
                  <span>{{ row.account_en_name }}</span>
                  <el-tag size="small" effect="plain">账号专用</el-tag>
                </div>
                <el-tag v-else size="small" type="warning" effect="plain">全云默认</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="90">
              <template #default="{ row }">
                <el-tag :type="row.is_active ? 'success' : 'info'" size="small">
                  {{ row.is_active ? '启用' : '停用' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="过滤配置摘要" min-width="180" show-overflow-tooltip>
              <template #default="{ row }">{{ configSummary(row.config) }}</template>
            </el-table-column>
            <el-table-column label="创建人" width="110" show-overflow-tooltip>
              <template #default="{ row }">{{ creatorLabel(row) }}</template>
            </el-table-column>
            <el-table-column label="创建时间" width="160">
              <template #default="{ row }">{{ fmtTime(row.created_at) }}</template>
            </el-table-column>
            <el-table-column label="更新时间" width="160">
              <template #default="{ row }">{{ fmtTime(row.updated_at) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="130">
              <template #default="{ row }">
                <el-button size="small" text type="primary" :icon="Edit" @click="openEditProfile(row)">
                  编辑
                </el-button>
                <el-popconfirm
                  width="220"
                  :title="`确定删除过滤配置「${row.name}」？`"
                  confirm-button-text="删除"
                  cancel-button-text="取消"
                  @confirm="handleDeleteProfile(row)"
                >
                  <template #reference>
                    <el-button size="small" text type="danger">删除</el-button>
                  </template>
                </el-popconfirm>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="72" description="暂无扫描过滤配置" />
            </template>
          </el-table>

          <div class="pagination-bar">
            <el-pagination
              v-model:current-page="profilePage"
              :page-size="PROFILE_PER_PAGE"
              :total="profileTotal"
              layout="total, prev, pager, next"
              @current-change="loadProfiles"
            />
          </div>
        </div>
      </el-tab-pane>

      <!-- ================= 页签二：Namespace 映射 ================= -->
      <el-tab-pane label="监控命名空间映射" name="ns-map" lazy>
        <div class="tab-body">
          <el-alert type="info" :closable="false" show-icon>
            <template #title>什么是监控命名空间映射</template>
            <template #default>
              云监控规则按「产品命名空间」归类（如阿里云 ECS 为 acs_ecs_dashboard）。映射表告诉扫描：每个命名空间的全量/分组规则能覆盖哪些资源类型，是判定「资源已被全局规则覆盖」的依据。缺失只会多报未覆盖（可事后补充重扫），错误映射会导致漏报，宁缺勿错。pattern 为 SQL LIKE 通配：% 匹配任意串、_ 匹配单字符。
            </template>
          </el-alert>

          <div class="filter-bar">
            <el-select
              v-model="nsMapProvider"
              clearable
              placeholder="全部厂商"
              class="filter-provider"
              @change="loadNsMaps"
            >
              <el-option label="全部厂商" value="" />
              <el-option
                v-for="p in PROVIDER_OPTIONS"
                :key="p.value"
                :label="p.label"
                :value="p.value"
              />
            </el-select>
            <div class="filter-actions">
              <el-button type="primary" :icon="Plus" @click="openCreateNsMap">新增映射</el-button>
            </div>
          </div>

          <el-table v-loading="nsLoading" :data="nsMaps">
            <el-table-column label="厂商" width="110">
              <template #default="{ row }">
                <el-tag size="small" effect="plain">{{ providerLabel(row.provider) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="namespace" label="Namespace" min-width="180" show-overflow-tooltip />
            <el-table-column label="类型 pattern" min-width="180">
              <template #default="{ row }">
                <span class="pattern-code">{{ row.resource_type_pattern }}</span>
              </template>
            </el-table-column>
            <el-table-column label="备注" min-width="200" show-overflow-tooltip>
              <template #default="{ row }">{{ row.note || '-' }}</template>
            </el-table-column>
            <el-table-column label="操作" width="130">
              <template #default="{ row }">
                <el-button size="small" text type="primary" :icon="Edit" @click="openEditNsMap(row)">
                  编辑
                </el-button>
                <el-popconfirm
                  width="200"
                  title="确定删除该映射？"
                  confirm-button-text="删除"
                  cancel-button-text="取消"
                  @confirm="handleDeleteNsMap(row)"
                >
                  <template #reference>
                    <el-button size="small" text type="danger">删除</el-button>
                  </template>
                </el-popconfirm>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="72" description="暂无命名空间映射" />
            </template>
          </el-table>
        </div>
      </el-tab-pane>
    </el-tabs>

    <!-- 新建/编辑扫描 Profile -->
    <el-dialog
      v-model="profileDialogVisible"
      :title="profileDialogMode === 'create' ? '新建扫描过滤配置' : '编辑扫描过滤配置'"
      width="680px"
      :close-on-click-modal="false"
    >
      <el-form ref="profileFormRef" :model="profileForm" :rules="profileRules" label-width="150px">
        <el-form-item label="名称" prop="name" :error="profileErrors.name">
          <el-input v-model="profileForm.name" placeholder="如 prod-aliyun-default" />
        </el-form-item>
        <el-form-item label="厂商" prop="provider" :error="profileErrors.provider">
          <el-select
            v-model="profileForm.provider"
            placeholder="请选择厂商"
            :disabled="isProfileProviderLocked"
            @change="handleProfileFormProviderChange"
          >
            <el-option
              v-for="p in PROVIDER_OPTIONS"
              :key="p.value"
              :label="p.label"
              :value="p.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="适用账号" :error="profileErrors.account_en_name">
          <!-- 选中账号后厂商自动锁定为该账号厂商；编辑时账号不可改（后端 PUT 只更新 name/config/is_active） -->
          <el-select
            v-model="profileForm.account_en_name"
            clearable
            filterable
            placeholder="不选 = 云级默认 profile"
            :disabled="profileDialogMode === 'edit'"
            @change="handleProfileFormAccountChange"
          >
            <el-option
              v-for="acc in profileFormAccountOptions"
              :key="acc.value"
              :label="acc.label"
              :value="acc.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="是否启用">
          <el-switch v-model="profileForm.is_active" active-text="启用" />
        </el-form-item>

        <el-divider content-position="left">过滤配置（全部可选，默认即无过滤全量扫）</el-divider>

        <el-form-item label="类型过滤模式" :error="profileErrors['config.resource_type_mode']">
          <el-radio-group v-model="profileForm.config.resource_type_mode">
            <el-radio value="exclude">类型黑名单（新类型自动纳入扫描）</el-radio>
            <el-radio value="include">类型白名单</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-for="field in ARRAY_CONFIG_FIELDS" :key="field.key" :label="field.label" :error="profileErrors['config.' + field.key]">
          <!-- 标签式输入：无预置选项，输入后回车创建 -->
          <el-select
            v-model="profileForm.config[field.key]"
            multiple
            filterable
            allow-create
            default-first-option
            :reserve-keyword="false"
            placeholder="输入后回车创建"
            class="tag-select"
          />
          <div class="field-hint">{{ field.hint }}</div>
        </el-form-item>
        <el-form-item label="仅认启用规则">
          <el-switch v-model="profileForm.config.require_rule_enabled" />
          <div class="field-hint">开启后仅启用状态的规则算覆盖（默认关闭 = 与历史行为一致）</div>
        </el-form-item>
        <el-form-item label="每类型展示上限" :error="profileErrors['config.show_limit_per_type']">
          <el-input-number v-model="profileForm.config.show_limit_per_type" :min="1" />
          <div class="field-hint">每类型展示截断（预留推送/汇总用）</div>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="profileDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="profileSubmitting" @click="handleSubmitProfile">
          保存
        </el-button>
      </template>
    </el-dialog>

    <!-- 新增/编辑 Namespace 映射 -->
    <el-dialog
      v-model="nsDialogVisible"
      :title="nsDialogMode === 'create' ? '新增监控命名空间映射' : '编辑监控命名空间映射'"
      width="560px"
      :close-on-click-modal="false"
    >
      <el-form ref="nsFormRef" :model="nsForm" :rules="nsRules" label-width="110px">
        <el-form-item label="厂商" prop="provider" :error="nsErrors.provider">
          <!-- 三元组 provider/namespace/pattern 是唯一键，编辑时厂商不可改 -->
          <el-select
            v-model="nsForm.provider"
            placeholder="请选择厂商"
            :disabled="nsDialogMode === 'edit'"
          >
            <el-option
              v-for="p in PROVIDER_OPTIONS"
              :key="p.value"
              :label="p.label"
              :value="p.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="Namespace" prop="namespace" :error="nsErrors.namespace">
          <el-input v-model="nsForm.namespace" placeholder="如 acs_ecs_dashboard" />
        </el-form-item>
        <el-form-item label="类型 pattern" prop="resource_type_pattern" :error="nsErrors.resource_type_pattern">
          <el-input v-model="nsForm.resource_type_pattern" placeholder="如 ACS::ECS::%" />
          <div class="field-hint">SQL LIKE 通配：% 任意串、_ 单字符</div>
        </el-form-item>
        <el-form-item label="备注" :error="nsErrors.note">
          <el-input
            v-model="nsForm.note"
            type="textarea"
            :rows="2"
            placeholder="可选，如 ECS 命名空间（含实例/磁盘等）"
          />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="nsDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="nsSubmitting" @click="handleSubmitNsMap">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus, Edit } from '@element-plus/icons-vue'
import alarmScanApi from '../../services/alarmScanApi'
import userApi from '../../services/userApi'
import { fmtTime } from '../../utils/datetime'
import { useFieldErrors } from '../../utils/formErrors'
import { fetchAllPages } from '../../utils/fetchAllPages'

// Phase 3：两个表单各持一份字段错误映射（扫描 Profile / Namespace 映射）
// Profile 的 config 为嵌套对象，后端字段名形如 config.resource_types，按前缀动态绑定
const { fieldErrors: profileErrors, applyApiError: applyProfileError, clearFieldErrors: clearProfileErrors } = useFieldErrors()
const { fieldErrors: nsErrors, applyApiError: applyNsError, clearFieldErrors: clearNsErrors } = useFieldErrors()

// 配置管理面板：扫描 Profile（过滤配置）+ Namespace↔资源类型映射。
// 契约唯一来源：后端 docs/alarm_scan_api.md 第 4/5 节；本面板仅 admin 可见（父组件控制），内部写操作不再判角色。
const props = defineProps({
  accounts: { type: Array, default: () => [] }
})

const PROVIDER_OPTIONS = [
  { value: 'aliyun', label: '阿里云' },
  { value: 'huaweicloud', label: '华为云' },
  { value: 'tencentcloud', label: '腾讯云' },
  { value: 'volcengine', label: '火山云' }
]

// 未知厂商原样显示，避免表格出现空白
const providerLabel = (value) => {
  const found = PROVIDER_OPTIONS.find(p => p.value === value)
  return found ? found.label : (value || '-')
}

const innerTab = ref('profiles')

// ---- 扫描 Profile：筛选 + 列表（服务端分页） ----
const PROFILE_PER_PAGE = 20
const profiles = ref([])
const profileLoading = ref(false)
const profilePage = ref(1)
const profileTotal = ref(0)
const profileFilters = reactive({
  provider: '',
  account: ''
})

const profileFilterAccountOptions = computed(() =>
  props.accounts.filter(
    acc => !profileFilters.provider || acc.cloud_provider === profileFilters.provider
  )
)

const loadProfiles = async () => {
  profileLoading.value = true
  try {
    const res = await alarmScanApi.getProfiles({
      provider: profileFilters.provider || undefined,
      account: profileFilters.account || undefined,
      page: profilePage.value,
      per_page: PROFILE_PER_PAGE
    })
    profiles.value = res.data.items || []
    profileTotal.value = res.data.pagination?.total ?? 0
  } catch (error) {
    // 用户提示已由 api.js 拦截器统一弹出，这里只做状态清理
    console.error('加载扫描 Profile 失败:', error)
    profiles.value = []
    profileTotal.value = 0
  } finally {
    profileLoading.value = false
  }
}

const handleProfileFilterChange = () => {
  profilePage.value = 1
  loadProfiles()
  loadResolved()
}

// 当前生效的过滤配置（后端 05a294b resolve 端点）：选中具体账号才查询；
// 配置增删改（含 is_active 切换）都可能改变解析结果，CRUD 成功后同步刷新
const resolvedInfo = ref(null)
const loadResolved = async () => {
  if (!profileFilters.account) {
    resolvedInfo.value = null
    return
  }
  try {
    const res = await alarmScanApi.resolveProfile(profileFilters.account)
    resolvedInfo.value = res.data
  } catch (error) {
    console.error('加载当前生效过滤配置失败:', error)
    resolvedInfo.value = null
  }
}

const handleProfileProviderChange = (value) => {
  // 厂商变化后，当前账号若不属于该厂商则清空（空厂商 = 全部厂商，保留账号）
  if (profileFilters.account) {
    const acc = props.accounts.find(item => item.value === profileFilters.account)
    if (!acc || (value && acc.cloud_provider !== value)) profileFilters.account = ''
  }
  handleProfileFilterChange()
}

// config 里的数组类字段（用于摘要统计与表单标签输入）
const CONFIG_ARRAY_KEYS = [
  'resource_types',
  'regions_excluded',
  'tag_substrings_excluded',
  'status_excluded',
  'resource_ids_excluded',
  'resource_ids_treated_as_monitored',
  'name_prefixes_excluded',
  'types_covered_by_global_rules'
]

// 表单里各数组字段的标签与提示（提示取自后端 docs 第 4 节 config 表格的「说明」列）
const ARRAY_CONFIG_FIELDS = [
  {
    key: 'resource_types',
    label: '类型黑/白名单',
    hint: '类型黑/白名单，回车创建，如 ACS::ECS::Instance'
  },
  {
    key: 'regions_excluded',
    label: '排除地域',
    hint: '排除地域，如华为 cn-south-4 不支持云监控'
  },
  {
    key: 'tag_substrings_excluded',
    label: '标签子串排除',
    hint: '标签子串排除，大小写不敏感，如容器动态资源 CCE-Dynamic-Provisioning-Node'
  },
  {
    key: 'status_excluded',
    label: '状态排除',
    hint: '云原生状态排除，如华为 Processing'
  },
  {
    key: 'resource_ids_excluded',
    label: '资源 ID 黑名单',
    hint: '人工确认无需告警的资源 ID 黑名单'
  },
  {
    key: 'resource_ids_treated_as_monitored',
    label: '视为已监控白名单',
    hint: '视为已监控白名单，支持 * / ? 通配，如 ark-auto-*'
  },
  {
    key: 'name_prefixes_excluded',
    label: '名称前缀排除',
    hint: '名称前缀排除，如弹性伸缩频繁的 worker- 前缀'
  },
  {
    key: 'types_covered_by_global_rules',
    label: '全局规则覆盖类型',
    hint: '全局规则覆盖的类型，恒排除（火山老脚本「临时黑名单」语义）'
  }
]

const configSummary = (config) => {
  const cfg = config || {}
  const filterCount = CONFIG_ARRAY_KEYS.filter(
    key => Array.isArray(cfg[key]) && cfg[key].length > 0
  ).length
  if (!filterCount && !cfg.require_rule_enabled) return '无过滤（全量扫）'
  return `${filterCount} 项过滤${cfg.require_rule_enabled ? ' · 仅认启用规则' : ''}`
}

// ---- 扫描 Profile：新建/编辑对话框 ----
const profileDialogVisible = ref(false)
const profileDialogMode = ref('create')
const profileFormRef = ref(null)
const profileSubmitting = ref(false)

// config 的 11 个字段缺省值（全部可选，默认即无过滤全量扫）
const defaultConfig = () => ({
  resource_type_mode: 'exclude',
  resource_types: [],
  regions_excluded: [],
  tag_substrings_excluded: [],
  status_excluded: [],
  resource_ids_excluded: [],
  resource_ids_treated_as_monitored: [],
  name_prefixes_excluded: [],
  types_covered_by_global_rules: [],
  require_rule_enabled: false,
  show_limit_per_type: 20
})

const profileForm = reactive({
  id: null,
  name: '',
  provider: '',
  account_en_name: '',
  is_active: true,
  config: defaultConfig()
})

const profileRules = {
  name: [{ required: true, message: '请输入 Profile 名称', trigger: 'blur' }],
  provider: [{ required: true, message: '请选择厂商', trigger: 'change' }]
}

// 编辑时厂商不可改；新建时若选了账号，厂商自动取该账号厂商并锁定
const isProfileProviderLocked = computed(
  () => profileDialogMode.value === 'edit' || !!profileForm.account_en_name
)

const profileFormAccountOptions = computed(() =>
  props.accounts.filter(
    acc => !profileForm.provider || acc.cloud_provider === profileForm.provider
  )
)

const handleProfileFormProviderChange = (value) => {
  if (!profileForm.account_en_name) return
  const acc = props.accounts.find(item => item.value === profileForm.account_en_name)
  if (!acc || acc.cloud_provider !== value) profileForm.account_en_name = ''
}

const handleProfileFormAccountChange = (value) => {
  if (profileDialogMode.value !== 'create' || !value) return
  const acc = props.accounts.find(item => item.value === value)
  if (acc) profileForm.provider = acc.cloud_provider
}

// 按默认值补齐缺失字段，并拷贝数组避免与表格行数据共享引用
const normalizeConfig = (raw) => {
  const base = defaultConfig()
  if (!raw || typeof raw !== 'object') return base
  CONFIG_ARRAY_KEYS.forEach((key) => {
    base[key] = Array.isArray(raw[key]) ? [...raw[key]] : []
  })
  base.resource_type_mode = raw.resource_type_mode === 'include' ? 'include' : 'exclude'
  base.require_rule_enabled = raw.require_rule_enabled === true
  base.show_limit_per_type =
    Number.isInteger(raw.show_limit_per_type) && raw.show_limit_per_type >= 1
      ? raw.show_limit_per_type
      : base.show_limit_per_type
  return base
}

// 提交时始终携带完整的 11 个字段（数组给 []、bool 给 false、mode 给 exclude、上限给 20）
const buildConfigPayload = () => {
  const config = {
    resource_type_mode:
      profileForm.config.resource_type_mode === 'include' ? 'include' : 'exclude',
    require_rule_enabled: !!profileForm.config.require_rule_enabled,
    show_limit_per_type: Number(profileForm.config.show_limit_per_type) || 20
  }
  CONFIG_ARRAY_KEYS.forEach((key) => {
    const value = profileForm.config[key]
    config[key] = Array.isArray(value) ? [...value] : []
  })
  return config
}

const openCreateProfile = () => {
  clearProfileErrors()
  profileDialogMode.value = 'create'
  Object.assign(profileForm, {
    id: null,
    name: '',
    provider: '',
    account_en_name: '',
    is_active: true,
    config: defaultConfig()
  })
  profileDialogVisible.value = true
  nextTick(() => profileFormRef.value?.clearValidate())
}

const openEditProfile = (row) => {
  clearProfileErrors()
  profileDialogMode.value = 'edit'
  Object.assign(profileForm, {
    id: row.id,
    name: row.name || '',
    provider: row.provider || '',
    account_en_name: row.account_en_name || '',
    is_active: row.is_active !== false,
    config: normalizeConfig(row.config)
  })
  profileDialogVisible.value = true
  nextTick(() => profileFormRef.value?.clearValidate())
}

const handleSubmitProfile = async () => {
  const valid = await profileFormRef.value.validate().catch(() => false)
  if (!valid) return
  profileSubmitting.value = true
  try {
    const config = buildConfigPayload()
    if (profileDialogMode.value === 'create') {
      const payload = {
        name: profileForm.name.trim(),
        provider: profileForm.provider,
        is_active: profileForm.is_active,
        config
      }
      // 空值表示云级默认 profile，省略 account_en_name 字段
      if (profileForm.account_en_name) payload.account_en_name = profileForm.account_en_name
      await alarmScanApi.createProfile(payload)
    } else {
      // 后端 PUT 只更新 name/config/is_active，provider 与账号不可改
      await alarmScanApi.updateProfile(profileForm.id, {
        name: profileForm.name.trim(),
        is_active: profileForm.is_active,
        config
      })
    }
    ElMessage.success('已保存')
    profileDialogVisible.value = false
    loadProfiles()
    loadResolved()
  } catch (error) {
    // 409 重名等错误提示已由拦截器弹出，这里只记日志
    applyProfileError(error)
    console.error('保存扫描 Profile 失败:', error)
  } finally {
    profileSubmitting.value = false
  }
}

const handleDeleteProfile = async (row) => {
  try {
    await alarmScanApi.deleteProfile(row.id)
    ElMessage.success('已删除')
    // 当前页删空时回退一页，避免停在空页
    if (profiles.value.length === 1 && profilePage.value > 1) profilePage.value -= 1
    loadProfiles()
    loadResolved()
  } catch (error) {
    console.error('删除扫描 Profile 失败:', error)
  }
}

// ---- Namespace 映射：筛选 + 列表（后端文档写明不分页） ----
const nsMaps = ref([])
const nsLoading = ref(false)
const nsMapProvider = ref('')
const nsMapLoaded = ref(false)

const loadNsMaps = async () => {
  nsMapLoaded.value = true
  nsLoading.value = true
  try {
    const res = await alarmScanApi.getNsTypeMap({
      provider: nsMapProvider.value || undefined
    })
    // 2026-12-06 联调实测：外壳为 data.items（不分页列表，无 pagination 字段）
    nsMaps.value = res.data.items || []
  } catch (error) {
    console.error('加载 Namespace 映射失败:', error)
    nsMaps.value = []
    // 首次加载失败时允许重新切回页签再试一次
    nsMapLoaded.value = false
  } finally {
    nsLoading.value = false
  }
}

// 页签懒加载：首次切到映射页签时才请求
watch(innerTab, (value) => {
  if (value === 'ns-map' && !nsMapLoaded.value) loadNsMaps()
})

// ---- Namespace 映射：新增/编辑对话框 ----
const nsDialogVisible = ref(false)
const nsDialogMode = ref('create')
const nsFormRef = ref(null)
const nsSubmitting = ref(false)

const nsForm = reactive({
  id: null,
  provider: '',
  namespace: '',
  resource_type_pattern: '',
  note: ''
})

const nsRules = {
  provider: [{ required: true, message: '请选择厂商', trigger: 'change' }],
  namespace: [{ required: true, message: '请输入 Namespace', trigger: 'blur' }],
  resource_type_pattern: [{ required: true, message: '请输入资源类型 pattern', trigger: 'blur' }]
}

const openCreateNsMap = () => {
  clearNsErrors()
  nsDialogMode.value = 'create'
  Object.assign(nsForm, {
    id: null,
    provider: '',
    namespace: '',
    resource_type_pattern: '',
    note: ''
  })
  nsDialogVisible.value = true
  nextTick(() => nsFormRef.value?.clearValidate())
}

const openEditNsMap = (row) => {
  clearNsErrors()
  nsDialogMode.value = 'edit'
  Object.assign(nsForm, {
    id: row.id,
    provider: row.provider || '',
    namespace: row.namespace || '',
    resource_type_pattern: row.resource_type_pattern || '',
    note: row.note || ''
  })
  nsDialogVisible.value = true
  nextTick(() => nsFormRef.value?.clearValidate())
}

const handleSubmitNsMap = async () => {
  const valid = await nsFormRef.value.validate().catch(() => false)
  if (!valid) return
  nsSubmitting.value = true
  try {
    const payload = {
      namespace: nsForm.namespace.trim(),
      resource_type_pattern: nsForm.resource_type_pattern.trim(),
      note: nsForm.note.trim()
    }
    if (nsDialogMode.value === 'create') {
      await alarmScanApi.createNsTypeMap({ provider: nsForm.provider, ...payload })
    } else {
      // 编辑时 provider 属于三元组唯一键，不可改，不传
      await alarmScanApi.updateNsTypeMap(nsForm.id, payload)
    }
    ElMessage.success('已保存')
    nsDialogVisible.value = false
    loadNsMaps()
  } catch (error) {
    applyNsError(error)
    console.error('保存 Namespace 映射失败:', error)
  } finally {
    nsSubmitting.value = false
  }
}

const handleDeleteNsMap = async (row) => {
  try {
    await alarmScanApi.deleteNsTypeMap(row.id)
    ElMessage.success('已删除')
    loadNsMaps()
  } catch (error) {
    console.error('删除 Namespace 映射失败:', error)
  }
}

// 创建人 ID → 用户名：契约只给 created_by 用户 ID（alarm_scan_api.md §4），
// 拉一次用户列表建映射；本面板仅 admin 可见，取名单失败时回落显示 #ID
const userNameById = ref({})
const loadUserNames = async () => {
  try {
    // 逐页拉全（fetchAllPages），避免超 100 条时创建人列回落 #ID
    const items = await fetchAllPages(userApi.getUsers)
    const map = {}
    for (const u of items) map[u.id] = u.username
    userNameById.value = map
  } catch (error) {
    console.error('加载用户名单失败，创建人列回落显示 ID:', error)
  }
}
const creatorLabel = (row) => {
  if (row.created_by == null) return '-'
  return userNameById.value[row.created_by] || `#${row.created_by}`
}

// 时间展示口径与 cloud-resource 其余面板一致：本地时区 toLocaleString
onMounted(() => {
  loadProfiles()
  loadUserNames()
})
</script>

<style scoped>
.scan-config-panel {
  display: flex;
  flex-direction: column;
  gap: var(--it-space-lg);
}

.tab-body {
  display: flex;
  flex-direction: column;
  gap: var(--it-space-lg);
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: var(--it-space-md);
  flex-wrap: wrap;
}

.resolve-banner {
  display: flex;
  align-items: center;
  gap: var(--it-space-sm);
  font-size: var(--it-font-body);
  color: var(--it-text-regular);
}

.resolve-label {
  color: var(--it-text-secondary);
}

.resolve-name {
  font-weight: 500;
}

.filter-provider {
  width: 160px;
}

.filter-account {
  width: 220px;
}

.filter-actions {
  margin-left: auto;
}

.pagination-bar {
  display: flex;
  justify-content: flex-end;
}

.account-cell {
  display: inline-flex;
  align-items: center;
  gap: var(--it-space-xs);
}

.tag-select {
  width: 100%;
}

.field-hint {
  flex-basis: 100%;
  margin-top: var(--it-space-xs);
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
  line-height: 1.6;
}

.pattern-code {
  font-family: Menlo, Consolas, monospace;
  font-size: var(--it-font-body);
}
</style>