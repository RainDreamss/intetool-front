<template>
  <el-empty v-if="!account" description="请先在上方选择云账号" :image-size="80" />
  <div v-else class="scan-panel">
    <!-- 前置状态：扫描要求账号已有可用资产同步（success/partial）+ 成功规则同步，
         否则后端 400。这里做前置指示并支持一键跳到对应 Tab，见 alarm_scan_api.md「扫描前置条件」 -->
    <div class="panel-box">
      <div class="panel-box-title">扫描前置状态</div>
      <div class="prereq-bar">
        <div class="prereq-item">
          <span class="prereq-label">资产同步</span>
          <TaskStatusTag v-if="summary?.latest_sync" :status="summary.latest_sync.status" />
          <el-tag v-else type="danger" size="small" effect="light">未同步</el-tag>
          <span v-if="summary?.latest_sync" class="prereq-time">
            {{ fmtTime(summary.latest_sync.finished_at) }}
          </span>
          <el-button link type="primary" size="small" @click="goTab('inventory')">
            {{ summary?.latest_sync ? '重新刷新' : '去刷新资产' }}
          </el-button>
        </div>
        <el-divider direction="vertical" />
        <div class="prereq-item">
          <span class="prereq-label">规则同步</span>
          <TaskStatusTag v-if="rulePrereq" :status="rulePrereq.status" />
          <el-tag v-else type="danger" size="small" effect="light">无成功记录</el-tag>
          <span v-if="rulePrereq" class="prereq-time">{{ fmtTime(rulePrereq.finished_at) }}</span>
          <el-button link type="primary" size="small" @click="goTab('rules')">
            {{ rulePrereq ? '重新同步' : '去同步规则' }}
          </el-button>
        </div>
      </div>
      <el-alert
        v-if="prereqLoaded && !prereqOk"
        type="info"
        :closable="false"
        show-icon
        class="prereq-alert"
        title="前置条件未满足：需要该账号已有可用的资产同步（成功/部分成功）与成功的规则同步，否则无法发起扫描"
      />
    </div>

    <!-- 发起扫描 -->
    <div class="panel-box">
      <div class="panel-box-title">发起扫描</div>
      <el-form label-width="100px" class="scan-form">
        <el-form-item label="过滤配置" :error="fieldErrors.profile_id">
          <el-select
            v-model="profileId"
            clearable
            placeholder="自动匹配过滤配置"
            class="profile-select"
          >
            <el-option
              v-for="p in profiles"
              :key="p.id"
              :value="p.id"
              :label="p.name"
              :disabled="!!p.account_en_name && p.account_en_name !== account"
            >
              <span class="option-name">{{ p.name }}</span>
              <el-tag size="small" effect="plain" :type="p.account_en_name ? 'info' : 'warning'">
                {{ p.account_en_name ? `账号专用 · ${p.account_en_name}` : '全云默认' }}
              </el-tag>
              <el-tag v-if="!p.is_active" size="small" type="danger" effect="plain">已停用</el-tag>
            </el-option>
          </el-select>
          <span class="form-hint">不选则按「本账号配置 → 本云默认 → 不过滤」自动匹配；其他账号的专用配置不可选</span>
        </el-form-item>

        <el-form-item label="扫描范围" :error="fieldErrors['scope.mode'] || fieldErrors.scope">
          <el-radio-group v-model="scopeMode">
            <el-radio value="all">全量扫描</el-radio>
            <el-radio value="filtered">按条件筛选</el-radio>
            <el-radio value="selected">按勾选资源（{{ selectedResourceIds.length }}）</el-radio>
          </el-radio-group>
        </el-form-item>

        <el-form-item v-if="scopeMode === 'filtered'" label="筛选条件" :error="fieldErrors['scope.resource_types'] || fieldErrors['scope.regions'] || fieldErrors['scope.keyword'] || fieldErrors['scope.excluded_resource_ids']">
          <div class="filtered-form">
            <el-select
              v-model="filteredForm.resource_types"
              multiple
              collapse-tags
              collapse-tags-tooltip
              clearable
              placeholder="资源类型（空 = 全部）"
              class="ff-types"
            >
              <el-option v-for="t in typeOptions" :key="t" :label="t" :value="t" />
            </el-select>
            <el-select
              v-model="filteredForm.regions"
              multiple
              collapse-tags
              collapse-tags-tooltip
              clearable
              placeholder="地域（空 = 全部）"
              class="ff-regions"
            >
              <el-option v-for="r in regionOptions" :key="r" :label="r" :value="r" />
            </el-select>
            <el-input
              v-model="filteredForm.keyword"
              placeholder="资源 ID / 名称关键字"
              clearable
              class="ff-keyword"
            />
          </div>
          <!-- 勾选列只表示「指向这些行」；这里决定它是「只要这些」还是「除这些外全扫」 -->
          <div
            v-if="selectedResourceIds.length"
            class="filtered-excluded-row"
            :class="{ 'is-on': useSelectionAsExcluded }"
          >
            <span>资产清单已勾选 {{ selectedResourceIds.length }} 台</span>
            <el-switch v-model="useSelectionAsExcluded" active-text="作为排除例外（除这些外全扫）" />
          </div>
          <div class="form-hint">万级资源建议用条件筛选代替跨页勾选；条件会随扫描任务存档</div>
        </el-form-item>

        <el-form-item v-if="scopeMode === 'selected'" label="勾选资源" :error="fieldErrors['scope.resource_ids']">
          <span v-if="!selectedResourceIds.length" class="form-hint">
            尚未勾选资源，请到「资产清单」Tab 勾选（跨页保留）
          </span>
          <span v-else-if="selectedResourceIds.length > 1000" class="form-hint hint-error">
            已勾选 {{ selectedResourceIds.length }} 个，超出 1000 上限，请改用「按条件筛选」
          </span>
          <span v-else class="form-hint">已勾选 {{ selectedResourceIds.length }} 个资源</span>
        </el-form-item>

        <el-form-item>
          <!-- 禁用按钮不触发鼠标事件，tooltip 需包一层 span -->
          <el-tooltip :disabled="canSubmit" :content="submitDisabledReason" placement="top">
            <span>
              <el-button
                type="primary"
                :icon="VideoPlay"
                :loading="polling"
                :disabled="!canSubmit"
                @click="handleCreateScan"
              >
                {{ polling ? '扫描中…' : '发起扫描' }}
              </el-button>
            </span>
          </el-tooltip>
          <el-button :icon="Clock" class="history-btn" @click="openHistory">扫描历史</el-button>
        </el-form-item>
      </el-form>

      <!-- 扫描任务进行中：进度 + 取消（扫描是库内计算，通常秒级） -->
      <div v-if="polling" class="running-bar">
        <TaskStatusTag :status="activeScan?.status || 'pending'" />
        <el-progress :percentage="activeScan?.progress || 0" :stroke-width="10" class="scan-progress" />
        <span class="phase-text">{{ phaseLabel(activeScan?.phase) }}</span>
        <el-button v-if="canWrite" size="small" text type="danger" @click="handleCancel(activeScan.id)">
          取消
        </el-button>
      </div>
    </div>

    <!-- 扫描结果 -->
    <div class="panel-box">
      <div class="result-header">
        <div class="panel-box-title result-title">
          <template v-if="activeScan">扫描结果 #{{ activeScan.id }}</template>
          <template v-else>扫描结果</template>
          <TaskStatusTag v-if="activeScan" :status="activeScan.status" />
          <span v-if="activeScan" class="prereq-time">{{ fmtTime(activeScan.created_at) }}</span>
          <span v-if="activeScan" class="scope-note">范围：{{ scopeLabel(activeScan.scope) }}</span>
        </div>
        <el-tooltip :disabled="canExport" content="扫描成功结束后才可导出" placement="top">
          <span>
            <el-dropdown :disabled="!canExport || exporting" @command="handleExport">
              <el-button type="primary" plain :icon="Download" :loading="exporting" :disabled="!canExport">
                导出 Excel
              </el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="">全部（双工作表）</el-dropdown-item>
                  <el-dropdown-item command="UNCOVERED">仅未配规则</el-dropdown-item>
                  <el-dropdown-item command="SUSPECTED_COVERED">仅疑似已覆盖</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </span>
        </el-tooltip>
      </div>

      <el-empty
        v-if="!activeScan"
        description="暂无扫描结果；配置范围后发起扫描，或从「扫描历史」查看既往结果"
        :image-size="80"
      />

      <template v-else>
        <!-- failed 绝不能渲染成「0 个未覆盖」：展示错误与引导 -->
        <el-alert
          v-if="activeScan.status === 'failed'"
          type="error"
          :closable="false"
          show-icon
          class="result-alert"
        >
          <template #title>扫描失败，无有效结果</template>
          <template #default>{{ activeScan.error || '未知原因，请重试或联系管理员' }}</template>
        </el-alert>
        <!-- warning 非空展示警示条（如 PARSE_ERROR 行提示），非阻断。
             文案后端原样下发：其中「CID」是后端二方 SDK 名（用户 2026-12-09 确认，非 CMS 笔误），前端不做二次翻译或「修正」 -->
        <el-alert
          v-if="activeScan.warning"
          type="warning"
          :closable="false"
          show-icon
          class="result-alert"
        >
          <template #title>扫描完成，但有警示</template>
          <template #default>{{ activeScan.warning }}</template>
        </el-alert>

        <template v-if="stats">
          <!-- 统计卡：口径守恒 total_filtered = 后五项之和（alarm_scan_api.md 第 2 节） -->
          <div class="stats-grid">
            <div class="it-stat-card">
              <div>
                <div class="it-stat-value">{{ stats.total_filtered ?? '-' }}</div>
                <div class="it-stat-label">参与判定</div>
              </div>
            </div>
            <div class="it-stat-card">
              <div>
                <div class="it-stat-value stat-danger">{{ stats.uncovered ?? '-' }}</div>
                <div class="it-stat-label">未配规则</div>
              </div>
            </div>
            <div class="it-stat-card">
              <div>
                <div class="it-stat-value stat-warning">{{ stats.suspected_covered ?? '-' }}</div>
                <div class="it-stat-label">疑似已覆盖</div>
              </div>
            </div>
            <div class="it-stat-card">
              <div>
                <div class="it-stat-value">{{ stats.covered_instance ?? '-' }}</div>
                <div class="it-stat-label">INSTANCE 覆盖</div>
              </div>
            </div>
            <div class="it-stat-card">
              <div>
                <div class="it-stat-value">{{ stats.covered_all ?? '-' }}</div>
                <div class="it-stat-label">ALL 覆盖</div>
              </div>
            </div>
            <div class="it-stat-card">
              <div>
                <div class="it-stat-value">{{ stats.whitelisted ?? '-' }}</div>
                <div class="it-stat-label">白名单</div>
              </div>
            </div>
          </div>
          <div class="stats-note">
            口径守恒：参与判定 = INSTANCE 覆盖 + ALL 覆盖 + 白名单 + 未配规则 + 疑似已覆盖（均为去重后的资源数）
            <template v-if="stats.parse_error_rows"> ·
              <span class="stat-warning">PARSE_ERROR 关联行 {{ stats.parse_error_rows }} 条未参与判定，需人工核查规则</span>
            </template>
          </div>

          <!-- 处置状态三桶（alarm_scan_api.md §2 additive）：按当前屏蔽实时派生，
               覆盖全部 findings（不区分未配/疑似两类），不写回扫描时点 stats -->
          <div v-if="dispositionSummary" class="disposition-section">
            <div class="disposition-title">处置状态</div>
            <div class="stats-grid disposition-grid">
              <div class="it-stat-card">
                <div>
                  <div class="it-stat-value">{{ dispositionSummary.new ?? '-' }}</div>
                  <div class="it-stat-label">待处置</div>
                </div>
              </div>
              <div class="it-stat-card">
                <div>
                  <div class="it-stat-value">{{ dispositionSummary.shielded ?? '-' }}</div>
                  <div class="it-stat-label">已屏蔽</div>
                </div>
              </div>
              <div class="it-stat-card" :class="{ 'disposition-alert': (dispositionSummary.expired ?? 0) > 0 }">
                <div>
                  <div class="it-stat-value" :class="{ 'stat-warning': (dispositionSummary.expired ?? 0) > 0 }">
                    {{ dispositionSummary.expired ?? '-' }}
                  </div>
                  <div class="it-stat-label">到期复核</div>
                </div>
              </div>
            </div>
            <div class="stats-note">
              处置状态按当前屏蔽实时派生（屏蔽作用在读取侧，历史扫描同样重新派生），不改写扫描时点统计
              <template v-if="(dispositionSummary.expired ?? 0) > 0"> ·
                <span class="stat-warning">有 {{ dispositionSummary.expired }} 个资源的屏蔽已到期，请复核是否继续豁免</span>
              </template>
            </div>
          </div>

          <div v-if="uncoveredTypeRows.length" class="chart-box">
            <div class="chart-title">未配规则资源类型分布</div>
            <v-chart :option="uncoveredChartOption" autoresize class="chart" />
          </div>
        </template>

        <!-- findings 双 Tab -->
        <template v-if="canExport">
          <el-tabs v-model="findingTab" class="finding-tabs">
            <el-tab-pane name="UNCOVERED">
              <template #label>未配规则（{{ stats?.uncovered ?? 0 }}）</template>
            </el-tab-pane>
            <el-tab-pane name="SUSPECTED_COVERED">
              <template #label>疑似已覆盖（{{ stats?.suspected_covered ?? 0 }}）</template>
            </el-tab-pane>
          </el-tabs>

          <div class="filter-bar">
            <!-- 处置视图筛选：缺省与后端默认一致（new,expired，隐藏已屏蔽）；导出携带同一筛选态 -->
            <el-select v-model="fDisposition" class="filter-disposition" @change="handleFindingSearch">
              <el-option label="待处置 + 到期（默认）" value="new,expired" />
              <el-option label="全部" value="new,shielded,expired" />
              <el-option label="仅看已屏蔽" value="shielded" />
              <el-option label="仅看到期复核" value="expired" />
            </el-select>
            <el-select
              v-model="fFilters.resource_type"
              placeholder="资源类型"
              clearable
              class="filter-type"
            >
              <el-option v-for="t in findingTypeOptions" :key="t" :label="t" :value="t" />
            </el-select>
            <el-select v-model="fFilters.region" placeholder="地域" clearable class="filter-region">
              <el-option v-for="r in regionOptions" :key="r" :label="r" :value="r" />
            </el-select>
            <el-input
              v-model="fFilters.keyword"
              placeholder="资源 ID / 名称关键字"
              clearable
              class="filter-keyword"
              @keyup.enter="handleFindingSearch"
            />
            <el-button type="primary" @click="handleFindingSearch">查询</el-button>
            <el-button @click="handleFindingReset">重置</el-button>
          </div>

          <el-table v-loading="findingsLoading" :data="findings" class="finding-table">
            <el-table-column v-if="findingTab === 'SUSPECTED_COVERED'" type="expand">
              <template #default="{ row }">
                <div class="suspect-detail">
                  <div v-for="(reason, idx) in row.suspect_reason || []" :key="idx" class="suspect-line">
                    <el-tag size="small" :type="reason.scope === 'TAG' ? 'warning' : 'info'" effect="plain">
                      {{ reason.scope }}
                    </el-tag>
                    <span>规则 {{ reason.alarm_id }}</span>
                    <span v-if="reason.tag_key">标签 {{ reason.tag_key }}={{ reason.tag_value }}</span>
                    <span v-if="reason.instance_group_id">实例分组 {{ reason.instance_group_id }}</span>
                  </div>
                  <span v-if="!row.suspect_reason || !row.suspect_reason.length" class="form-hint">
                    无命中详情
                  </span>
                  <div class="suspect-note">疑似已覆盖 = 仅被 TAG/GROUP 规则命中，需人工确认是否真实覆盖</div>
                </div>
              </template>
            </el-table-column>
            <el-table-column prop="resource_id" label="资源 ID" min-width="190" show-overflow-tooltip />
            <el-table-column label="资源名称" min-width="150" show-overflow-tooltip>
              <template #default="{ row }">{{ row.resource_name || '-' }}</template>
            </el-table-column>
            <el-table-column prop="resource_type" label="类型" min-width="170" show-overflow-tooltip>
              <template #default="{ row }">{{ row.resource_type || '-' }}</template>
            </el-table-column>
            <el-table-column label="地域" width="130">
              <template #default="{ row }">{{ row.region || '-' }}</template>
            </el-table-column>
            <el-table-column label="处置" width="110">
              <template #default="{ row }">
                <el-tooltip
                  v-if="row.disposition === 'expired'"
                  content="该资源的屏蔽已到期，重新浮出待复核：可续期恢复屏蔽，或解除屏蔽回到待处置"
                  placement="top"
                >
                  <el-tag size="small" type="warning" effect="light">到期待复核</el-tag>
                </el-tooltip>
                <el-tag v-else-if="row.disposition === 'shielded'" size="small" type="info" effect="plain">
                  已屏蔽
                </el-tag>
                <span v-else class="disposition-none">-</span>
              </template>
            </el-table-column>
            <el-table-column v-if="canShield" label="操作" width="130" fixed="right">
              <template #default="{ row }">
                <el-button
                  v-if="row.disposition === 'new'"
                  size="small"
                  text
                  type="primary"
                  @click="openShieldCreate(row)"
                >
                  屏蔽
                </el-button>
                <template v-else>
                  <el-button size="small" text type="primary" @click="openShieldEdit(row)">
                    {{ row.disposition === 'expired' ? '续期' : '编辑' }}
                  </el-button>
                  <el-button size="small" text type="danger" @click="handleUnshield(row)">解除</el-button>
                </template>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="72" description="没有符合筛选条件的发现项" />
            </template>
          </el-table>

          <div class="pagination-bar">
            <el-pagination
              v-model:current-page="fPage"
              v-model:page-size="fPerPage"
              :total="fTotal"
              :page-sizes="[20, 50, 100]"
              layout="total, sizes, prev, pager, next, jumper"
              @size-change="handleFindingSizeChange"
              @current-change="loadFindings"
            />
          </div>
        </template>
      </template>
    </div>

    <!-- 扫描历史抽屉 -->
    <el-drawer v-model="historyVisible" title="扫描历史" size="820px">
      <el-table v-loading="historyLoading" :data="scans">
        <el-table-column label="任务" width="70">
          <template #default="{ row }">#{{ row.id }}</template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <TaskStatusTag :status="row.status" />
            <div v-if="row.status === 'running'" class="history-progress">{{ row.progress || 0 }}%</div>
          </template>
        </el-table-column>
        <el-table-column label="范围" width="110">
          <template #default="{ row }">{{ scopeLabel(row.scope) }}</template>
        </el-table-column>
        <el-table-column label="未配/疑似" width="100">
          <template #default="{ row }">
            {{ row.stats?.uncovered ?? '-' }} / {{ row.stats?.suspected_covered ?? '-' }}
          </template>
        </el-table-column>
        <el-table-column label="发起时间" width="165">
          <template #default="{ row }">{{ fmtTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="说明" min-width="130" show-overflow-tooltip>
          <template #default="{ row }">{{ row.error || row.warning || '-' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="110" fixed="right">
          <template #default="{ row }">
            <el-button size="small" text type="primary" @click="viewScan(row.id)">查看</el-button>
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

    <!-- 行内屏蔽对话框：new 行 create 走 POST（upsert）；expired/shielded 行先查屏蔽行再 edit 走 PUT -->
    <ShieldDialog
      v-model="shieldDialogVisible"
      :mode="shieldDialogMode"
      :prefill="shieldPrefill"
      :shield-row="shieldRow"
      @success="handleShieldSuccess"
    />
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { VideoPlay, Clock, Download } from '@element-plus/icons-vue'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart } from 'echarts/charts'
import { TooltipComponent, GridComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import alarmScanApi from '../../services/alarmScanApi'
import alarmRuleApi from '../../services/alarmRuleApi'
import cloudResourceApi from '../../services/cloudResourceApi'
import { createTaskPoller } from '../../utils/taskPoll'
import { fmtTime } from '../../utils/datetime'
import { fetchAllPages } from '../../utils/fetchAllPages'
import { useFieldErrors } from '../../utils/formErrors'

// Phase 3：发起扫描的 scope 矩阵校验（后端 720634a）字段级标红。
// scope 为嵌套对象，后端字段名形如 scope.mode / scope.resource_ids；筛选条件多个子字段共用一个 form-item，取首个命中
const { fieldErrors, applyApiError, clearFieldErrors } = useFieldErrors()
import { themeState } from '../../utils/theme'
import { chartThemeColors } from '../../utils/chartTheme'
import { useUserStore } from '../../stores/userStore'
import TaskStatusTag from './TaskStatusTag.vue'
import ShieldDialog from './ShieldDialog.vue'

use([CanvasRenderer, BarChart, TooltipComponent, GridComponent])

const props = defineProps({
  account: { type: String, default: '' },
  provider: { type: String, default: '' },
  canOperateProvider: { type: Boolean, default: false },
  // 资产清单 Tab 的跨 Tab 勾选（父组件持有，切账号时由父组件清空）
  selectedResourceIds: { type: Array, default: () => [] },
  // 资产清单「按当前筛选扫描」带入的 filtered 范围草稿（父组件持有，消费后清空）
  scopeDraft: { type: Object, default: null },
  // 本 Tab 是否处于激活态：Tab 面板常驻（lazy 挂载后不销毁），
  // 激活时轻量重载前置状态与 profile 列表，避免在别处新建/同步后这里显示陈旧数据
  active: { type: Boolean, default: false }
})
const emit = defineEmits(['goto-tab', 'draft-consumed'])

const userStore = useUserStore()
const canWrite = computed(() =>
  (userStore.isAdmin || userStore.isOperator) && props.canOperateProvider
)
// 屏蔽是平台内部数据操作（不调云 API），不受厂商限制，仅要求 admin/oper（后端同口径校验）
const canShield = computed(() => userStore.isAdmin || userStore.isOperator)

const PHASE_LABELS = { compute: '覆盖判定计算', persist: '结果落库' }
const phaseLabel = (phase) => PHASE_LABELS[phase] || phase || ''

const SCOPE_LABELS = { all: '全量', filtered: '条件筛选', selected: '勾选' }
const scopeLabel = (scope) => {
  if (!scope) return '-'
  const base = SCOPE_LABELS[scope.mode] || scope.mode
  if (scope.mode === 'selected' && Array.isArray(scope.resource_ids)) {
    return `${base}(${scope.resource_ids.length})`
  }
  return base
}

const goTab = (name) => emit('goto-tab', name)

// ---- 前置状态（资产 summary 兼作类型/地域筛选数据源）----
const summary = ref(null)
const rulePrereq = ref(null)
const prereqLoaded = ref(false)
const typeOptions = computed(() => (summary.value?.by_type || []).map(g => g.group_name))
const regionOptions = computed(() => (summary.value?.by_region || []).map(g => g.group_name))
const prereqOk = computed(() => !!summary.value?.latest_sync && !!rulePrereq.value)

const loadSummary = async () => {
  try {
    const res = await cloudResourceApi.getSummary({ account: props.account })
    summary.value = res.data
  } catch (error) {
    console.error('加载资产概览失败:', error)
    summary.value = null
  }
}

// 规则前置 = 最近一次 status=success 的同步（规则数据整替更新，failed 不清空旧数据）
const loadRulePrereq = async () => {
  try {
    // 后端 1583314 起支持 status 过滤，直接取最近一条 success（旧「单页 100 条内找」的缓解措施已移除）
    const res = await alarmRuleApi.getSyncs({ account: props.account, status: 'success', per_page: 1 })
    rulePrereq.value = res.data.items?.[0] || null
  } catch (error) {
    console.error('加载规则同步记录失败:', error)
    rulePrereq.value = null
  }
}

// ---- 发起扫描 ----
const profiles = ref([])
const profileId = ref(null)
const scopeMode = ref('all')
const filteredForm = reactive({ resource_types: [], regions: [], keyword: '' })

// 消费资产清单带入的筛选草稿：切到 filtered 模式并填表。
// immediate 必须开——scan 是 lazy pane，草稿往往在本组件挂载前就已就位。
// 扫描候选恒为活跃资产（dao 硬条件），清单 status 筛选无对应 scope 条件，丢弃时提示
// filtered 模式的扫描例外开关：把资产清单的当前勾选整体反读为「排除这些」。
// 勾选列本身只表示「指向这些行」，含义在提交处二选一：
// 「按勾选资源」= 只要这些；filtered + 本开关 = 除这些外全扫（excluded_resource_ids，后端 720634a）
const useSelectionAsExcluded = ref(false)

watch(() => props.scopeDraft, (draft) => {
  if (!draft) return
  scopeMode.value = 'filtered'
  filteredForm.resource_types = [...(draft.resource_types || [])]
  filteredForm.regions = [...(draft.regions || [])]
  filteredForm.keyword = draft.keyword || ''
  if (draft.droppedStatus) ElMessage.warning('扫描范围恒为活跃资产，清单当前的状态筛选不带入')
  emit('draft-consumed')
}, { immediate: true })

const loadProfiles = async () => {
  if (!props.provider) {
    profiles.value = []
    return
  }
  try {
    // 只按 provider 过滤（不带 account 参数），账号级与云级默认都要展示；
    // 他账号的账号级 profile 在下拉里禁用，后端另有「profile 与账号不匹配」400 兜底
    profiles.value = await fetchAllPages(alarmScanApi.getProfiles, { provider: props.provider })
  } catch (error) {
    console.error('加载扫描 Profile 失败:', error)
    profiles.value = []
  }
}

const SELECTED_LIMIT = 1000

const submitDisabledReason = computed(() => {
  if (!props.canOperateProvider) return '该云厂商即将支持'
  if (!canWrite.value) return '需要管理员或运营角色'
  if (scopeMode.value === 'selected' && !props.selectedResourceIds.length) {
    return '请先在「资产清单」Tab 勾选资源'
  }
  if (scopeMode.value === 'filtered' && useSelectionAsExcluded.value && props.selectedResourceIds.length > SELECTED_LIMIT) {
    return `排除例外 ${props.selectedResourceIds.length} 个，超出 1000 上限，请到资产清单减少勾选或关闭例外开关`
  }
  if (scopeMode.value === 'selected' && props.selectedResourceIds.length > SELECTED_LIMIT) {
    return `勾选数超出 ${SELECTED_LIMIT} 上限，请改用条件筛选`
  }
  return ''
})
const canSubmit = computed(() => !!props.account && !submitDisabledReason.value && !polling.value)

// scope 三模式（alarm_scan_api.md 第 1 节）：filtered 只传非空条件
const buildScope = () => {
  if (scopeMode.value === 'filtered') {
    const scope = { mode: 'filtered' }
    if (filteredForm.resource_types.length) scope.resource_types = [...filteredForm.resource_types]
    if (filteredForm.regions.length) scope.regions = [...filteredForm.regions]
    if (filteredForm.keyword.trim()) scope.keyword = filteredForm.keyword.trim()
    // 开关打开时把清单勾选整体作为例外（后端 720634a 起 filtered 真实扣减）
    if (useSelectionAsExcluded.value && props.selectedResourceIds.length) {
      scope.excluded_resource_ids = [...props.selectedResourceIds]
    }
    return scope
  }
  if (scopeMode.value === 'selected') {
    return { mode: 'selected', resource_ids: [...props.selectedResourceIds] }
  }
  return { mode: 'all' }
}

// ---- 扫描任务（202 + 轮询；扫描是库内计算，通常秒级，间隔取 2s）----
const activeScan = ref(null) // 当前展示的扫描任务行（含终态 stats）
const findings = ref([])
const findingsLoading = ref(false)

// 扫描 status 枚举仅 pending/running/success/failed（alarm_scan_api.md §2，partial 只有资产同步任务有）
const handleTerminal = (row) => {
  activeScan.value = row
  if (row.status === 'success') {
    ElMessage.success('扫描完成')
    fPage.value = 1
    loadFindings()
  }
}

const poller = createTaskPoller({
  fetchTask: (id) => alarmScanApi.getScan(id),
  intervalMs: 2000,
  onUpdate: (row) => {
    activeScan.value = row
  },
  onTerminal: handleTerminal
})
const polling = computed(() => poller.polling.value)

const handleCreateScan = async () => {
  clearFieldErrors()
  try {
    const res = await alarmScanApi.createScan({
      account: props.account,
      profile_id: profileId.value || undefined,
      scope: buildScope()
    })
    activeScan.value = res.data
    findings.value = []
    fTotal.value = 0
    poller.start(res.data)
  } catch (error) {
    // 提示已由拦截器弹出；400=前置未满足（message 含指引）、409=已有扫描在跑（接管轮询）
    applyApiError(error)
    console.error('发起扫描失败:', error)
    if (error.httpStatus === 409) resumeRunningScan()
  }
}

const handleCancel = async (scanId) => {
  try {
    await alarmScanApi.cancelScan(scanId)
    ElMessage.info('已请求取消，任务将在最近检查点结束')
  } catch (error) {
    console.error('取消扫描失败:', error)
  }
}

// 进入页面/切账号时接管进行中的扫描（如用户刷新过页面）
const resumeRunningScan = async () => {
  try {
    const res = await alarmScanApi.getScans({ account: props.account, per_page: 1 })
    const latest = res?.data?.items?.[0]
    if (latest && !poller.isTerminal(latest)) poller.start(latest)
  } catch (error) {
    console.error('检查进行中的扫描失败:', error)
  }
}

// 默认展示最近一次扫描（终态直接渲染结果，进行中则接管轮询）
const initViewScan = async () => {
  try {
    const res = await alarmScanApi.getScans({ account: props.account, per_page: 1 })
    const latest = res?.data?.items?.[0]
    if (!latest) return
    if (!poller.isTerminal(latest)) {
      poller.start(latest)
      return
    }
    activeScan.value = latest
    if (latest.status === 'success') {
      loadFindings()
      refreshScanDetail()
    }
  } catch (error) {
    console.error('加载最近扫描失败:', error)
  }
}

// 列表行不含 disposition_summary（仅扫描详情有）：进页面渲染最近扫描后补拉一次详情；
// 轮询路径（poller fetchTask=getScan）拿到的本就是详情行，无需补
const refreshScanDetail = async () => {
  if (!activeScan.value?.id) return
  try {
    const res = await alarmScanApi.getScan(activeScan.value.id)
    activeScan.value = res.data
  } catch (error) {
    console.error('刷新扫描详情失败:', error)
  }
}

// ---- 结果统计与图表 ----
const stats = computed(() => activeScan.value?.stats || null)
// 三桶处置摘要仅在扫描详情响应中（列表行不含），由 refreshScanDetail 补拉
const dispositionSummary = computed(() => activeScan.value?.disposition_summary || null)
// 导出口径与后端一致：仅 success 可导，其余 409（alarm_scan_api.md §2）
const canExport = computed(() => activeScan.value?.status === 'success')

const tc = computed(() => chartThemeColors(themeState.mode))
const uncoveredTypeRows = computed(() => {
  const byType = stats.value?.uncovered_by_type || {}
  // 横向柱图 y 轴自下而上，升序让数量最多的类型在顶部
  return Object.entries(byType).sort((a, b) => a[1] - b[1])
})
const uncoveredChartOption = computed(() => ({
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
    data: uncoveredTypeRows.value.map(([name]) => name),
    axisLine: { lineStyle: { color: tc.value.axisLine } },
    axisLabel: { color: tc.value.textColor }
  },
  series: [{
    type: 'bar',
    data: uncoveredTypeRows.value.map(([, count]) => count),
    barMaxWidth: 18,
    itemStyle: { borderRadius: [0, 4, 4, 0] }
  }]
}))

// ---- findings ----
const findingTab = ref('UNCOVERED')
const fPage = ref(1)
const fPerPage = ref(20)
const fTotal = ref(0)
const fFilters = reactive({ resource_type: '', region: '', keyword: '' })
// 处置视图筛选（逗号分隔多值）；缺省与后端默认一致：new,expired（隐藏已屏蔽）
const fDisposition = ref('new,expired')

const findingTypeOptions = computed(() => {
  const byType = findingTab.value === 'UNCOVERED'
    ? stats.value?.uncovered_by_type
    : stats.value?.suspected_by_type
  return Object.keys(byType || {})
})

const loadFindings = async () => {
  if (!canExport.value || !activeScan.value) return
  findingsLoading.value = true
  try {
    const res = await alarmScanApi.getFindings(activeScan.value.id, {
      finding_type: findingTab.value,
      resource_type: fFilters.resource_type || undefined,
      region: fFilters.region || undefined,
      keyword: fFilters.keyword.trim() || undefined,
      // 显式传 disposition（值与后端缺省一致），保证列表与导出的筛选态可见、可复现
      disposition: fDisposition.value,
      page: fPage.value,
      per_page: fPerPage.value
    })
    findings.value = res.data.items || []
    fTotal.value = res.data.pagination?.total ?? 0
  } catch (error) {
    console.error('加载扫描结果明细失败:', error)
    findings.value = []
    fTotal.value = 0
  } finally {
    findingsLoading.value = false
  }
}

const handleFindingSearch = () => {
  fPage.value = 1
  loadFindings()
}

const handleFindingReset = () => {
  fFilters.resource_type = ''
  fFilters.region = ''
  fFilters.keyword = ''
  fPage.value = 1
  loadFindings()
}

const handleFindingSizeChange = () => {
  fPage.value = 1
  loadFindings()
}

// ---- 行内屏蔽操作（alarm_scan_api.md §9 处置闭环）----
// findings 行不带 shield id：编辑/解除需先按账号查屏蔽列表定位行。
// 「已到期」不落库（expired 行库内 status 仍 active），所以 status=active 过滤能同时查到 shielded 与 expired 行
const shieldDialogVisible = ref(false)
const shieldDialogMode = ref('create')
const shieldPrefill = ref({})
const shieldRow = ref(null)
const shieldLocating = ref(false)

const findShieldRow = async (resourceId) => {
  // 按键精确查询（后端 05441e9：resource_id 精确过滤，与 account_en_name/status AND 叠加，
  // 无匹配返回空列表 200 非 404），替换旧「拉第一页 100 条页内找」的 >100 静默漏行写法。
  // 必须查 status=all：列表过滤按派生状态，「到期待复核」行（库内仍 active）会被 active 过滤排除，
  // 而行内「续期/解除」恰恰主要服务到期行；后端按键查询对到期派生行同样命中
  const res = await alarmScanApi.getScanShields({
    account_en_name: props.account,
    status: 'all',
    resource_id: resourceId,
    per_page: 1
  })
  const row = res.data.items?.[0] || null
  // 已释放/已撤销（他处刚操作过的竞态）视为未找到，走调用方的刷新兜底
  return row && ['active', 'expired'].includes(row.effective_status || row.status) ? row : null
}

const openShieldCreate = (row) => {
  shieldDialogMode.value = 'create'
  shieldPrefill.value = {
    account_en_name: props.account,
    resource_id: row.resource_id,
    resource_name: row.resource_name || ''
  }
  shieldRow.value = null
  shieldDialogVisible.value = true
}

const openShieldEdit = async (row) => {
  if (shieldLocating.value) return
  shieldLocating.value = true
  try {
    const shield = await findShieldRow(row.resource_id)
    if (shield) {
      shieldDialogMode.value = 'edit'
      shieldRow.value = shield
      shieldPrefill.value = {}
      shieldDialogVisible.value = true
    } else {
      ElMessage.info('该资源的屏蔽记录已变化，已刷新列表')
      handleShieldSuccess()
    }
  } catch (error) {
    console.error('查询屏蔽记录失败:', error)
  } finally {
    shieldLocating.value = false
  }
}

const handleUnshield = async (row) => {
  if (shieldLocating.value) return
  shieldLocating.value = true
  try {
    const shield = await findShieldRow(row.resource_id)
    if (!shield) {
      ElMessage.info('该资源的屏蔽记录已变化，已刷新列表')
      handleShieldSuccess()
      return
    }
    await ElMessageBox.confirm(
      `确定解除资源 "${row.resource_id}" 的屏蔽吗？解除后该资源立即回到待处置列表。`,
      '确认解除',
      { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' }
    )
    await alarmScanApi.deleteScanShield(shield.id)
    ElMessage.success('已解除')
    handleShieldSuccess()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('解除屏蔽失败:', error)
    }
  } finally {
    shieldLocating.value = false
  }
}

// 屏蔽增删改后：findings 的 disposition 与详情三桶摘要都是读取侧派生，两处都要刷新
const handleShieldSuccess = () => {
  loadFindings()
  refreshScanDetail()
}

// 两个 Tab 的类型分布不同，切换时清掉筛选避免带着失效条件查询
watch(findingTab, () => {
  fFilters.resource_type = ''
  fFilters.region = ''
  fFilters.keyword = ''
  fPage.value = 1
  loadFindings()
})

// ---- 导出（文件流走 api.js 的 download 通道，文件名从 Content-Disposition 解析）----
const exporting = ref(false)

const handleExport = async (findingType) => {
  if (!activeScan.value) return
  exporting.value = true
  try {
    // 导出携带列表当前 disposition 筛选态（所见即所得；后端同名参数、缺省一致）
    const params = { disposition: fDisposition.value }
    if (findingType) params.finding_type = findingType
    const filename = await alarmScanApi.exportFindings(activeScan.value.id, params)
    ElMessage.success(`已导出：${filename}`)
  } catch (error) {
    // 409（扫描未成功）等提示已由拦截器弹出
    console.error('导出扫描结果失败:', error)
  } finally {
    exporting.value = false
  }
}

// ---- 扫描历史抽屉 ----
const historyVisible = ref(false)
const scans = ref([])
const historyLoading = ref(false)
const historyPage = ref(1)
const historyPerPage = ref(10)
const historyTotal = ref(0)

const loadHistory = async () => {
  historyLoading.value = true
  try {
    const res = await alarmScanApi.getScans({
      account: props.account,
      page: historyPage.value,
      per_page: historyPerPage.value
    })
    scans.value = res.data.items || []
    historyTotal.value = res.data.pagination?.total ?? 0
  } catch (error) {
    console.error('加载扫描历史失败:', error)
    scans.value = []
  } finally {
    historyLoading.value = false
  }
}

const openHistory = () => {
  historyVisible.value = true
  historyPage.value = 1
  loadHistory()
}

const viewScan = async (scanId) => {
  try {
    const res = await alarmScanApi.getScan(scanId)
    activeScan.value = res.data
    historyVisible.value = false
    fFilters.resource_type = ''
    fFilters.region = ''
    fFilters.keyword = ''
    fPage.value = 1
    findingTab.value = 'UNCOVERED'
    if (res.data?.status === 'success') loadFindings()
    else findings.value = []
  } catch (error) {
    console.error('加载扫描详情失败:', error)
  }
}

// ---- 生命周期与账号切换 ----
const loadAll = async () => {
  if (!props.account) return
  prereqLoaded.value = false
  await Promise.all([loadSummary(), loadRulePrereq()])
  prereqLoaded.value = true
  loadProfiles()
  initViewScan()
}

watch(() => props.active, (val) => {
  if (val && props.account) {
    loadSummary()
    loadRulePrereq()
    loadProfiles()
    // 屏蔽可能在「屏蔽管理」Tab 被增删改：切回时同步刷新 findings 与三桶摘要
    if (canExport.value && activeScan.value) {
      loadFindings()
      refreshScanDetail()
    }
  }
})

watch(() => props.account, (val, old) => {
  if (val === old) return
  poller.stop()
  activeScan.value = null
  findings.value = []
  fTotal.value = 0
  profileId.value = null
  scopeMode.value = 'all'
  clearFieldErrors()
  filteredForm.resource_types = []
  filteredForm.regions = []
  filteredForm.keyword = ''
  fFilters.resource_type = ''
  fFilters.region = ''
  fFilters.keyword = ''
  fDisposition.value = 'new,expired'
  fPage.value = 1
  findingTab.value = 'UNCOVERED'
  summary.value = null
  rulePrereq.value = null
  loadAll()
})

onMounted(loadAll)
// 组件卸载必须停表，否则轮询泄漏
onUnmounted(() => poller.stop())
</script>

<style scoped>
.scan-panel {
  display: flex;
  flex-direction: column;
  gap: var(--it-space-lg);
}

.panel-box {
  border: 1px solid var(--it-border-lighter);
  border-radius: var(--it-radius-base);
  padding: var(--it-space-lg);
}

.panel-box-title {
  font-size: var(--it-font-body);
  font-weight: 600;
  color: var(--it-text-primary);
  margin-bottom: var(--it-space-md);
}

.prereq-bar {
  display: flex;
  align-items: center;
  gap: var(--it-space-md);
  flex-wrap: wrap;
}

.prereq-item {
  display: flex;
  align-items: center;
  gap: var(--it-space-sm);
}

.prereq-label {
  font-size: var(--it-font-body);
  color: var(--it-text-regular);
  font-weight: 500;
}

.prereq-time {
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
}

.prereq-alert {
  margin-top: var(--it-space-md);
}

.scan-form {
  max-width: 860px;
}

.profile-select {
  width: 320px;
}

.option-name {
  margin-right: var(--it-space-sm);
}

.form-hint {
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
  margin-left: var(--it-space-md);
}

.hint-error {
  color: var(--it-color-danger);
}

/* 例外开关行：开启后整行转警示色，让「勾的含义已反读」在提交前一直可见 */
.filtered-excluded-row {
  display: flex;
  align-items: center;
  gap: var(--it-space-md);
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
}

.filtered-excluded-row.is-on {
  color: var(--it-color-warning);
}

.filtered-form {
  display: flex;
  gap: var(--it-space-md);
  flex-wrap: wrap;
  width: 100%;
}

.ff-types {
  width: 260px;
}

.ff-regions {
  width: 200px;
}

.ff-keyword {
  width: 220px;
}

.history-btn {
  margin-left: var(--it-space-md);
}

.running-bar {
  display: flex;
  align-items: center;
  gap: var(--it-space-md);
  border-top: 1px solid var(--it-border-lighter);
  padding-top: var(--it-space-md);
}

.scan-progress {
  width: 200px;
}

.phase-text {
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
}

.result-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--it-space-md);
  flex-wrap: wrap;
  margin-bottom: var(--it-space-md);
}

.result-title {
  display: flex;
  align-items: center;
  gap: var(--it-space-md);
  margin-bottom: 0;
  flex-wrap: wrap;
}

.scope-note {
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
  font-weight: 400;
}

.result-alert {
  margin-bottom: var(--it-space-md);
}

/* 六张统计卡：比全局 .it-stat-row 的 220px 下限更窄，保证常见宽度下单行放下 */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: var(--it-space-md);
  margin-bottom: var(--it-space-sm);
}

.stats-grid .it-stat-card {
  padding: var(--it-space-md) var(--it-space-lg);
}

.stat-danger {
  color: var(--it-color-danger);
}

.stat-warning {
  color: var(--it-color-warning);
}

.stats-note {
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
  margin-bottom: var(--it-space-lg);
}

.disposition-section {
  margin-top: var(--it-space-lg);
}

.disposition-title {
  font-size: var(--it-font-body);
  font-weight: 600;
  color: var(--it-text-primary);
  margin-bottom: var(--it-space-md);
}

/* 三桶卡不需要六卡的满宽铺开，限宽避免大屏幕上被拉得过长 */
.disposition-grid {
  grid-template-columns: repeat(auto-fill, minmax(150px, 220px));
}

.disposition-alert {
  border-color: var(--it-color-warning);
}

.disposition-none {
  color: var(--it-text-secondary);
}

.chart-box {
  border: 1px solid var(--it-border-lighter);
  border-radius: var(--it-radius-base);
  padding: var(--it-space-lg);
  margin-bottom: var(--it-space-lg);
}

.chart-title {
  font-size: var(--it-font-body);
  font-weight: 600;
  color: var(--it-text-primary);
  margin-bottom: var(--it-space-md);
}

.chart {
  height: 240px;
}

.finding-tabs {
  margin-bottom: var(--it-space-md);
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: var(--it-space-md);
  flex-wrap: wrap;
  margin-bottom: var(--it-space-md);
}

.filter-type {
  width: 220px;
}

.filter-region {
  width: 150px;
}

.filter-keyword {
  width: 220px;
}

.pagination-bar {
  display: flex;
  justify-content: flex-end;
  margin-top: var(--it-space-md);
}

.suspect-detail {
  padding: var(--it-space-sm) var(--it-space-xl);
}

.suspect-line {
  display: flex;
  align-items: center;
  gap: var(--it-space-sm);
  font-size: var(--it-font-caption);
  color: var(--it-text-regular);
  line-height: 2;
}

.suspect-note {
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
  margin-top: var(--it-space-xs);
}

.history-progress {
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
  margin-top: 2px;
}
</style>
