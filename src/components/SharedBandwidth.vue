<template>
  <div class="shared-bandwidth-container">
    <el-card class="box-card">
      <!-- 页面标题已由导航栏承载，注释卡片头部
      <template #header>
        <div class="card-header">
          <span>共享带宽 IP排名</span>
          <span>{{ currentDate }}</span>
        </div>
      </template>
      -->
      <div class="card-content">
        <!-- 查询表单区域 - 采用现代卡片式设计 -->
        <el-card class="search-card" shadow="hover">
          <el-form
            :inline="true"
            :model="searchForm"
            class="modern-search-form"
            label-position="top"
          >
            <el-form-item label="账号" class="form-col">
              <el-select v-model="account" placeholder="请选择账号" filterable @change="fetchRegions">
                <el-option
                  v-for="item in accounts"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            
            <el-form-item label="地域" class="form-col" v-if="account !== 'huawei'">
              <el-select v-model="region_id" filterable placeholder="请选择地域" :filter-method="filterRegions" @change="fetchPackages">
                <el-option
                  v-for="item in filterList"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>

            <el-form-item label="带宽包" class="form-col form-col-lg">
              <!-- 阿里云/华为云/火山云：直接拉取带宽包列表选择 -->
              <el-select
                v-if="isPackageSelectable"
                v-model="cbwp_id"
                filterable
                :filter-method="filterPackages"
                popper-class="package-select-popper"
                :fit-input-width="false"
                placeholder="请选择共享带宽包"
                :loading="packagesLoading"
                :no-data-text="packagesLoading ? '加载中...' : (['aliyun', 'volcengine'].includes(getCurrentCloudProvider()) && !region_id ? '请先选择地域' : '暂无带宽包')"
                @visible-change="onPackageDropdownToggle"
              >
                <el-option
                  v-for="item in filteredPackages"
                  :key="item.id"
                  :label="`${item.name}（${item.id}）`"
                  :value="item.id"
                >
                  <div class="package-option">
                    <div class="package-option-id">{{ item.id }}</div>
                    <div class="package-option-info">{{ item.name }} · {{ item.bandwidth_spec }}Mbps · {{ item.isp }}<template v-if="item.region"> · {{ item.region }}</template></div>
                  </div>
                </el-option>
              </el-select>
              <!-- 未选账号或厂商不支持拉取列表时：手动输入 -->
              <el-input v-else v-model="cbwp_id" placeholder="请输入CBWP ID" />
            </el-form-item>
            
            <el-form-item label="方向" class="form-col">
              <el-select v-model="direction" filterable placeholder="请选择方向">
                <el-option
                  v-for="item in directions"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            
            <el-form-item class="form-col form-col-lg">
              <template #label>
                <span>时间</span>
                <el-tooltip
                  content="勾选「当前时间」后，每次点击查询自动取点击时刻；取消勾选可手动选择任意历史时间"
                  placement="top"
                  effect="dark"
                >
                  <el-icon class="info-icon">
                    <InfoFilled />
                  </el-icon>
                </el-tooltip>
              </template>
              <div class="datetime-row">
                <el-date-picker
                  v-model="datetime"
                  type="datetime"
                  placeholder="请选择时间"
                  format="YYYY/MM/DD HH:mm"
                  value-format="YYYY-MM-DDTHH:mm"
                  :shortcuts="shortcuts"
                  :disabled="useCurrentTime"
                />
                <el-checkbox v-model="useCurrentTime" @change="onUseCurrentTimeChange">当前时间</el-checkbox>
              </div>
            </el-form-item>
            
            <el-form-item label="显示数量" class="form-col">
                <el-select v-model="display_size" filterable placeholder="请选择显示数量">
                  <el-option
                    v-for="item in display_sizes"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </el-form-item>

              <el-form-item label="统计方式" class="form-col">
                <el-select v-model="statistics_approach" placeholder="请选择统计方式">
                  <el-option label="最新值" value="last" />
                  <el-option label="最大值" value="max" />
                  <el-option label="最小值" value="min" />
                  <el-option label="平均值" value="avg" />
                  <el-option label="95分位" value="max_95" />
                  <el-option label="总和" value="sum" />
                </el-select>
              </el-form-item>
              
              <el-form-item class="form-col submit-col">
                <el-button 
                  type="primary" 
                  size="default" 
                  class="submit-button" 
                  @click="query"
                  :loading="loading"
                >
                  <!-- <el-icon v-if="!loading"><Search /></el-icon> -->
                  <!-- <el-icon v-else><Loading /></el-icon> -->
                  {{ loading ? '查询中...' : '查询' }}
                </el-button>
              </el-form-item>
              
              <!-- 筛选方式和关键词字段默认隐藏，查询后显示在查询按钮后面 -->
              <el-form-item v-if="showFilter" label="筛选方式" class="form-col filter-col">
                <el-select v-model="match_type" placeholder="请选择筛选方式" @change="onFilterTypeChange">
                  <el-option
                    v-for="item in match_types"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </el-form-item>
              
              <el-form-item v-if="showFilter && matchFlag" label="关键词" class="form-col form-col-lg filter-col">
                <el-input 
                  v-model="keyword" 
                  placeholder="请输入关键词"
                  clearable
                  @input="handleKeywordInput"
                >
                  <template #append>
                    <el-button @click="applyFilter" size="small">筛选</el-button>
                  </template>
                </el-input>
              </el-form-item>
          </el-form>
        </el-card>
        
        <!-- 视图切换按钮和前端筛选区域 -->
        <div v-if="hasData && tableData.length > 0" class="view-toggle-section">
          <el-button
            type="primary"
            :plain="viewMode !== 'table'"
            @click="toggleViewMode"
          >
            <el-icon><DataAnalysis /></el-icon>
            表格视图
          </el-button>
          <el-button
            type="primary"
            :plain="viewMode !== 'chart'"
            class="chart-view-btn"
            @click="toggleViewMode"
          >
            <el-icon><PieChart /></el-icon>
            图表视图
          </el-button>
          <el-button
            type="success"
            class="export-btn"
            @click="exportToExcel"
          >
            <el-icon><Download /></el-icon>
            导出Excel
          </el-button>
        </div>
        
        <!-- 筛选功能将整合到查询按钮后 -->

        <!-- 表格数据展示区域 -->
        <div v-if="hasData && tableData.length > 0 && viewMode === 'table'" class="table-section">
          <el-table 
            :data="tableData" 
            stripe 
            style="width: 100%" 
            :default-sort="{ prop: '当前(Mbps)', order: 'descending' }"
            resizable
            border
            class="no-border-table"
          >
            <el-table-column type="index" label="序号" width="70" align="center" />
            <el-table-column prop="eip_address" label="EIP地址" min-width="140">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'eip_address'" @mouseleave="hoverColumn = ''">
                  <span>EIP地址</span>
                  <el-icon 
                    v-show="hoverColumn === 'eip_address'" 
                    class="copy-icon" 
                    @click.stop="copyColumn('eip_address')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip
                  placement="top"
                  :show-after="300"
                  effect="dark"
                >
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">EIP地址:</span>
                        <span class="tooltip-value">{{ scope.row.eip_address }}</span>
                        <el-icon
                          class="copy-icon tooltip-copy"
                          @click.stop="copyText(scope.row.eip_address)"
                        >
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="ip-cell">
                    <span>{{ scope.row.eip_address }}</span>
                    <el-icon 
                      class="copy-icon cell-copy" 
                      @click.stop="copyText(scope.row.eip_address)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>
            <el-table-column label="EIP信息" min-width="200">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'eip_id'" @mouseleave="hoverColumn = ''">
                  <span>EIP信息</span>
                  <el-icon
                    v-show="hoverColumn === 'eip_id'"
                    class="copy-icon"
                    @click.stop="copyColumn('eip_id')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip
                  placement="top"
                  :show-after="300"
                  effect="dark"
                >
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">名称:</span>
                        <span class="tooltip-value">{{ scope.row.eip_name }}</span>
                        <el-icon
                          class="copy-icon tooltip-copy"
                          @click.stop="copyText(scope.row.eip_name)"
                        >
                          <DocumentCopy />
                        </el-icon>
                      </div>
                      <div class="tooltip-line">
                        <span class="tooltip-label">ID:</span>
                        <span class="tooltip-value">{{ scope.row.eip_id }}</span>
                        <el-icon
                          class="copy-icon tooltip-copy"
                          @click.stop="copyText(scope.row.eip_id)"
                        >
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="instance-info-cell">
                    <div class="instance-row" @mouseenter="hoverCell = `${scope.$index}-eip_name`" @mouseleave="hoverCell = ''">
                      <span class="instance-name">{{ scope.row.eip_name || '-' }}</span>
                      <el-icon
                        v-show="hoverCell === `${scope.$index}-eip_name`"
                        class="copy-icon cell-copy"
                        @click.stop="copyText(scope.row.eip_name)"
                      >
                        <DocumentCopy />
                      </el-icon>
                    </div>
                    <div class="instance-row" @mouseenter="hoverCell = `${scope.$index}-eip_id`" @mouseleave="hoverCell = ''">
                      <span class="instance-id">{{ scope.row.eip_id || '-' }}</span>
                      <el-icon
                        v-show="hoverCell === `${scope.$index}-eip_id`"
                        class="copy-icon cell-copy"
                        @click.stop="copyText(scope.row.eip_id)"
                      >
                        <DocumentCopy />
                      </el-icon>
                    </div>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>
            <el-table-column label="实例信息" min-width="200">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'target_instance_id'" @mouseleave="hoverColumn = ''">
                  <span>实例信息</span>
                  <el-icon
                    v-show="hoverColumn === 'target_instance_id'"
                    class="copy-icon"
                    @click.stop="copyColumn('target_instance_id')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip
                  placement="top"
                  :show-after="300"
                  effect="dark"
                >
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">名称:</span>
                        <span class="tooltip-value">{{ scope.row.target_instance_name }}</span>
                        <el-icon
                          class="copy-icon tooltip-copy"
                          @click.stop="copyText(scope.row.target_instance_name)"
                        >
                          <DocumentCopy />
                        </el-icon>
                      </div>
                      <div class="tooltip-line">
                        <span class="tooltip-label">ID:</span>
                        <span class="tooltip-value">{{ scope.row.target_instance_id }}</span>
                        <el-icon
                          class="copy-icon tooltip-copy"
                          @click.stop="copyText(scope.row.target_instance_id)"
                        >
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="instance-info-cell">
                    <div class="instance-row" @mouseenter="hoverCell = `${scope.$index}-target_instance_name`" @mouseleave="hoverCell = ''">
                      <span class="instance-name">{{ scope.row.target_instance_name || '-' }}</span>
                      <el-icon
                        v-show="hoverCell === `${scope.$index}-target_instance_name`"
                        class="copy-icon cell-copy"
                        @click.stop="copyText(scope.row.target_instance_name)"
                      >
                        <DocumentCopy />
                      </el-icon>
                    </div>
                    <div class="instance-row" @mouseenter="hoverCell = `${scope.$index}-target_instance_id`" @mouseleave="hoverCell = ''">
                      <span class="instance-id">{{ scope.row.target_instance_id || '-' }}</span>
                      <el-icon
                        v-show="hoverCell === `${scope.$index}-target_instance_id`"
                        class="copy-icon cell-copy"
                        @click.stop="copyText(scope.row.target_instance_id)"
                      >
                        <DocumentCopy />
                      </el-icon>
                    </div>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>
            <el-table-column prop="instance_type" label="实例类型" min-width="100" />
            <el-table-column prop="query_bandwidth" label="当前(Mbps)" min-width="80" align="right" sortable>
              <template #default="scope">
                <span>{{ (scope.row['query_bandwidth'] || 0).toFixed(2) }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="previous_day_bandwidth" label="同比(Mbps)" min-width="80" align="right" sortable>
              <template #default="scope">
                <span>{{ (scope.row['previous_day_bandwidth'] || 0).toFixed(2) }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="bandwidth_delta" label="差值(Mbps)" min-width="80" align="right" sortable>
              <template #default="scope">
                <span :class="{ 'positive': (scope.row['bandwidth_delta'] || 0) < 0, 'negative': (scope.row['bandwidth_delta'] || 0) > 0 }">
                  {{ (scope.row['bandwidth_delta'] || 0).toFixed(2) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column prop="proportion" label="占比(%)" min-width="100" align="right" sortable>
              <template #default="scope">
                <span :class="{ 'high-usage': (scope.row['proportion'] || 0) > 80, 'medium-usage': (scope.row['proportion'] || 0) > 50 && (scope.row['proportion'] || 0) <= 80 }">
                  {{ (scope.row['proportion'] || 0).toFixed(2) }}
                </span>
              </template>
            </el-table-column>
          </el-table>
        </div>
        
        <!-- 图表数据展示区域  -->
        <div v-if="hasData && tableData.length > 0 && viewMode === 'chart'" class="chart-section">
          <div class="chart-container">
            <el-card class="chart-card">
              <template #header>
                <div class="chart-header">
                  <span>带宽占比分布</span>
                </div>
              </template>
              <VChart 
                class="chart" 
                :option="pieOption" 
                autoresize 
              />
            </el-card>
            
            <el-card class="chart-card">
              <template #header>
                <div class="chart-header">
                  <span>带宽使用排行</span>
                  <el-select v-model="barDataType" placeholder="选择数据类型" size="small" style="width: 150px; margin-left: 10px; height: 20px;">
                    <el-option label="当前(Mbps)" value="query_bandwidth" />
                    <el-option label="同比(Mbps)" value="previous_day_bandwidth" />
                    <el-option label="差值(Mbps)" value="bandwidth_delta" />
                  </el-select>
                </div>
              </template>
              <VChart 
                class="chart" 
                :option="barOption" 
                autoresize 
              />
            </el-card>
          </div>
        </div>
        
        <!-- 汇总信息展示区域 -->
        <div v-if="hasData" class="summary-section">
          <el-card>
            <h3>{{ summaryData.cbwp_name }} 汇总信息</h3>
            <div class="summary-grid">
              <div class="summary-item">
                <span class="summary-label">查询返回IP的带宽总和(Mbps):</span>
                <span class="summary-value">{{ summaryData.total_current_mbps }}</span>
              </div>
              <div class="summary-item">
                <span class="summary-label">带宽规格(Mbps):</span>
                <span class="summary-value">{{ summaryData.bandwidth_spec_mbps }}</span>
              </div>
              <div class="summary-item">
                <span class="summary-label">查询返回IP的带宽占共享带宽的比例:</span>
                <span class="summary-value" :class="{ 'high-usage': summaryData.total_ratio_percent > 80, 'medium-usage': summaryData.total_ratio_percent > 50 && summaryData.total_ratio_percent <= 80 }">
                  {{ summaryData.total_ratio_percent }}
                </span>
              </div>
            </div>
          </el-card>
        </div>
        
        <!-- 无数据提示 -->
        <div v-if="hasData && tableData.length === 0" class="empty-section">
          <el-empty description="暂无数据" />
        </div>
        
        <!-- 解释文本区域 -->
        <div v-if="hasData && explanation" class="explanation-section">
          <el-card type="info">
            <h4>数据说明</h4>
            <pre class="explanation-text">{{ explanation }}</pre>
          </el-card>
        </div>
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onBeforeUnmount, computed } from 'vue'
import { pinyin } from 'pinyin-pro'
import bandwidthApi from '../services/bandwidthApi'
import { ElMessage } from 'element-plus'
import { PieChart, DataAnalysis, Download, DocumentCopy, InfoFilled } from '@element-plus/icons-vue'
import * as XLSX from 'xlsx'
import { use } from 'echarts/core'


import { CanvasRenderer } from 'echarts/renderers'
import { PieChart as ECPieChart, BarChart } from 'echarts/charts'
import {
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  GridComponent
} from 'echarts/components'
import VChart from 'vue-echarts'
import { chartThemeColors } from '../utils/chartTheme'
import { themeState } from '../utils/theme'

// 注册 ECharts 组件
use([
  CanvasRenderer,
  ECPieChart,
  BarChart,
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  GridComponent
])

// 账号与地域均不预设固定值：账号在 fetchAccounts 拿到列表后自动选中首项，
// 地域由用户从 fetchRegions 的结果中选择（切换账号时 fetchRegions 会清空）
const account = ref('')
const region_id = ref('')
const cbwp_id = ref('')
const direction = ref('out')

// 时间默认取当前时间（精确到分钟，格式与 date-picker 的 value-format 一致）
const formatNow = () => {
  const d = new Date()
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const datetime = ref(formatNow())
// 默认查询时使用当前时间（点击查询瞬间取值），取消勾选可手动选历史时间
const useCurrentTime = ref(true)
const onUseCurrentTimeChange = (checked) => {
  if (checked) datetime.value = formatNow()
}
const display_size = ref('20')
const statistics_approach = ref('max')
const match_type = ref('nomatch') // 初始值设为不筛选
const matchFlag = ref(false) // 初始值设为false
const loading = ref(false)
const hoverColumn = ref('')
const hoverCell = ref('')
const regions = ref([])
const filterList = ref([...regions.value])
const accounts = ref([])

// 共享带宽包列表（阿里云/华为云支持下拉选择）
const packages = ref([])
const packagesLoading = ref(false)
// 带宽包下拉搜索关键字（支持中文名/拼音全拼/拼音首字母）
const packageKeyword = ref('')
// 后端 cloud_monitor 仅支持这三家厂商，其余（如腾讯云）不在本页支持范围内
const SUPPORTED_PROVIDERS = ['aliyun', 'huaweicloud', 'volcengine']
// 支持的厂商可直接拉取带宽包列表，其他情况手动输入
const isPackageSelectable = computed(() => {
  return SUPPORTED_PROVIDERS.includes(getCurrentCloudProvider())
})

// 汉字转拼音（全拼 + 首字母），用于下拉拼音检索
const toPinyinKeys = (text) => {
  if (!text) return { full: '', initials: '' }
  const full = pinyin(text, { toneType: 'none', type: 'array' }).join('').toLowerCase()
  const initials = pinyin(text, { pattern: 'first', toneType: 'none', type: 'array' }).join('').toLowerCase()
  return { full, initials }
}

// 下拉过滤：匹配 ID、名称原文、名称全拼、名称拼音首字母
const filteredPackages = computed(() => {
  const kw = packageKeyword.value.trim().toLowerCase()
  if (!kw) return packages.value
  return packages.value.filter(item => {
    return (item.id || '').toLowerCase().includes(kw)
      || (item.name || '').toLowerCase().includes(kw)
      || (item._pyFull || '').includes(kw)
      || (item._pyInitials || '').includes(kw)
  })
})

const filterPackages = (query) => {
  packageKeyword.value = query
}

// 下拉框重新打开时清空上次的搜索关键字，展示完整列表
const onPackageDropdownToggle = (visible) => {
  if (visible) packageKeyword.value = ''
}



onMounted(() => {
  // 先注册监听，确保 token 失效后用户重新登录时仍能重新拉取数据
  window.addEventListener('login-success', handleLoginSuccess)
  // 再拉取初始数据（token 可能已失效，会触发全局登录弹窗；登录成功后由监听器重新拉取）
  fetchAccounts().then(() => fetchRegions()).catch(err => {
    // 401 等错误由全局拦截器处理（弹出登录对话框），这里仅记录日志
    console.error('初始化数据加载失败:', err)
  })
})

// 处理登录成功事件，重新获取数据
const handleLoginSuccess = async () => {
  await fetchAccounts()
  fetchRegions()
}

onBeforeUnmount(() => {
  // 移除登录成功事件监听
  window.removeEventListener('login-success', handleLoginSuccess)
})

const fetchAccounts = async () => {
  const res = await bandwidthApi.fetchAccounts()
  console.log(res)
  // 只保留后端 cloud_monitor 支持的厂商账号，避免选中后查询必然失败
  accounts.value = res.data.items
    .filter(item => SUPPORTED_PROVIDERS.includes(item.cloud_provider))
    .map(item => ({
      value: item.en_name,
      label: item.cn_name,
      cloud_provider: item.cloud_provider
    }))
  console.log(accounts.value)
  // 默认选中列表首个账号；当前选择在列表中仍有效时不覆盖
  if (!accounts.value.some(item => item.value === account.value)) {
    account.value = accounts.value.length ? accounts.value[0].value : ''
  }
}

const getCurrentCloudProvider = () => {
  const current = accounts.value.find(item => item.value === account.value)
  return current ? current.cloud_provider : ''
}

// 重新计算序号
const renumberData = (list) => {
  return list.map((item, index) => ({
    ...item,
    序号: index + 1
  }))
}

const fetchRegions = async () => {
  region_id.value = ''
  cbwp_id.value = ''
  packages.value = []
  const provider = getCurrentCloudProvider()
  // 华为云无需地域，账号确定后直接拉取带宽包列表（不依赖地域接口结果）
  if (provider === 'huaweicloud') {
    fetchPackages()
  }
  try {
    let res
    if (provider === 'volcengine') {
      // 火山云使用新地域接口（无需参数）
      res = await bandwidthApi.fetchVolcengineRegions()
    } else {
      // 阿里云/华为云使用原接口
      res = await bandwidthApi.fetchRegions()
    }
    console.log(res)
    regions.value = res.data.map(item => {
      if (provider === 'volcengine') {
        // 火山云新接口仅返回 region_id，名称与值相同
        const rid = item.region_id || item.RegionId
        return { value: rid, label: rid }
      }
      return { value: item.RegionId, label: item.LocalName }
    })
    filterList.value = [...regions.value]
  } catch (error) {
    console.error('获取地域失败:', error)
  }
}

// 获取共享带宽包列表（阿里云/火山云必须先选地域，华为云选完账号即可）
const fetchPackages = async () => {
  const provider = getCurrentCloudProvider()
  if (!['aliyun', 'huaweicloud', 'volcengine'].includes(provider)) return
  // 切换地域时清空已选带宽包
  cbwp_id.value = ''
  packages.value = []
  if (provider !== 'huaweicloud' && !region_id.value) return
  packagesLoading.value = true
  try {
    const data = { account: account.value }
    if (provider !== 'huaweicloud') {
      // 阿里云、火山云需带地域
      data.region_id = region_id.value
    }
    const res = await bandwidthApi.fetchPackages(data)
    packages.value = (res.data.items || []).map(item => {
      const { full, initials } = toPinyinKeys(item.name || '')
      return { ...item, _pyFull: full, _pyInitials: initials }
    })
  } catch (error) {
    console.error('获取带宽包列表失败:', error)
  } finally {
    packagesLoading.value = false
  }
}

// 地域筛选方法，同时匹配 label 和 value
const filterRegions = (query) => {
  if (!query) {
    filterList.value = [...regions.value];
    return;
  }
  const q = query.toLowerCase();
  // 同时匹配 label 或 value
  filterList.value = regions.value.filter((item) => {
    const label = String(item.label).toLowerCase();
    const val = String(item.value).toLowerCase();
    return label.includes(q) || val.includes(q);
  });
}

// 当前日期（随页面标题头部一起注释，恢复头部时一并恢复）
// const currentDate = computed(() => {
//   const now = new Date()
//   const year = now.getFullYear()
//   const month = String(now.getMonth() + 1).padStart(2, '0')
//   const day = String(now.getDate()).padStart(2, '0')
//   const weekDays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
//   const weekDay = weekDays[now.getDay()]
//
//   return `${year}-${month}-${day} ${weekDay}`
// })

const shortcuts = [
  {
    text: '5分钟前',
    value: () => {
      const date = new Date()
      date.setTime(date.getTime() - 5 * 60 * 1000)
      return date
    }
  },
  {
    text: '10分钟前',
    value: () => {
      const date = new Date()
      date.setTime(date.getTime() - 10 * 60 * 1000)
      return date
    }
  },
  {
    text: '15分钟前',
    value: () => {
      const date = new Date()
      date.setTime(date.getTime() - 15 * 60 * 1000)
      return date
    }
  }
]

// 搜索表单模型
const searchForm = reactive({})

const directions = [
  {
    value: 'in',
    label: '入方向'
  }, {
    value: 'out',
    label: '出方向'
  }
]

const display_sizes = [
  {
    value: '10',
    label: 'Top10'
  }, {
    value: '20',
    label: 'Top20'
  }, {
    value: '30',
    label: 'Top30'
  }, {
    value: '50',
    label: 'Top50'
  }, {
    value: '100',
    label: 'Top100'
  }, {
    value: '300',
    label: 'Top300'
  }, {
    value: '500',
    label: 'Top500'
  }, {
    value: '1000',
    label: 'Top1000'
  }
  , {
    value: '5000',
    label: 'Top5000'
  }
]

const match_types = [
  {
    value: 'nomatch',
    label: '不筛选'
  }, {
    value: 'prefix',
    label: '实例名前缀'
  }, {
    value: 'contain',
    label: '实例名包含'
  }, {
    value: 'not_contain',
    label: '实例名不包含'
  }
]

const keyword = ref('')
  const tableData = ref([])
  const showFilter = ref(false) // 控制筛选方式字段的显示
  const originalTableData = ref([]) // 存储原始查询结果，用于前端筛选

// const chartData = ref([])
const summaryData = reactive({
  total_current_mbps: 0,
  total_ratio_percent: 0,
  bandwidth_spec_mbps: 0,
  cbwp_name: ''
})
const explanation = ref('')
const hasData = ref(false)
const viewMode = ref('table') // 'table' 或 'chart'



// 柱状图数据类型选择
const barDataType = ref('query_bandwidth')

// 计算图表数据
const computedChartData = computed(() => {
  const topData = tableData.value.slice(0, 10)
  
  return {
    pieData: topData.map(item => ({
      name: item.eip_address,
      instanceName: item.target_instance_name || '未知实例',
      value: Number(item.proportion) || 0
    })),
    barData: {
      xAxis: topData.map(item => item.eip_address),
      yAxis: topData.map(item => {
        const val = item[barDataType.value]
        return val !== undefined && val !== null ? Number(val.toFixed(2)) : 0
      }),
      names: topData.map(item => item.target_instance_name || '未知实例'),
      dataType: barDataType.value
    }
  }
})

// 饼图配置
const pieOption = computed(() => {
  const tc = chartThemeColors(themeState.mode)
  return {
    color: tc.palette,
    title: {
      text: 'IP带宽占比分布',
      left: 'center',
      textStyle: {
        fontSize: 14,
        fontWeight: 'normal',
        color: tc.textColor
      }
    },
    tooltip: {
      trigger: 'item',
      formatter: (params) => {
        const item = computedChartData.value.pieData.find(d => d.name === params.name)
        return `IP: ${params.name}<br/>实例名: ${item.instanceName}<br/>占比: ${params.value.toFixed(2)}% (${params.percent.toFixed(2)}%)`
      }
    },
    legend: {
      orient: 'vertical',
      left: 10,
      top: 30,
      bottom: 30,
      textStyle: { color: tc.textColor },
      data: computedChartData.value.pieData.map(item => item.name),
      formatter: (name) => {
        const item = computedChartData.value.pieData.find(d => d.name === name)
        return `${name}: ${item.value.toFixed(2)}%`
      }
    },
    series: [
      {
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['60%', '50%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 4,
          borderColor: tc.pieBorder,
          borderWidth: 2
        },
        label: {
          show: false
        },
        emphasis: {
          label: {
            show: true,
            fontSize: '14',
            fontWeight: 'bold',
            formatter: (params) => {
              const item = computedChartData.value.pieData.find(d => d.name === params.name)
              return `${params.name}\n${item.instanceName}`
            }
          }
        },
        labelLine: {
          show: false
        },
        data: computedChartData.value.pieData
      }
    ]
  }
})

// 柱状图数据类型映射
const barDataTypeMap = {
  query_bandwidth: '当前(Mbps)',
  previous_day_bandwidth: '同比(Mbps)',
  bandwidth_delta: '差值(Mbps)'
}

// 柱状图配置
const barOption = computed(() => {
  const typeLabel = barDataTypeMap[barDataType.value] || barDataType.value
  const tc = chartThemeColors(themeState.mode)
  return {
    color: tc.palette,
    title: {
      text: `Top ${typeLabel}带宽使用情况`,
      left: 'center',
      textStyle: {
        fontSize: 14,
        fontWeight: 'normal',
        color: tc.textColor
      }
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: {
        type: 'shadow'
      },
      formatter: (params) => {
        const index = params[0].dataIndex
        return `${computedChartData.value.barData.names[9 - index]}<br/>
                ${typeLabel}: ${params[0].value} Mbps`
      }
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '10%',
      top: '10%',
      containLabel: true
    },
    xAxis: {
      type: 'value',
      boundaryGap: [0, 0.01],
      name: '带宽 (Mbps)',
      nameLocation: 'middle',
      nameGap: 30,
      nameTextStyle: { color: tc.textColor },
      axisLabel: { color: tc.textColor },
      axisLine: { lineStyle: { color: tc.axisLine } },
      splitLine: { lineStyle: { color: tc.axisLine } }
    },
    yAxis: {
      type: 'category',
      data: [...computedChartData.value.barData.xAxis].reverse(),
      axisLabel: {
        fontSize: 10,
        overflow: 'truncate',
        width: 80,
        color: tc.textColor
      },
      axisLine: { lineStyle: { color: tc.axisLine } }
    },
    series: [
      {
        name: '带宽',
        type: 'bar',
        data: [...computedChartData.value.barData.yAxis].reverse(),
        itemStyle: {
          color: tc.palette[0]
        }
      }
    ]
  }
})

// 查询方法
const query = async () => {
  try {
    // 勾选「当前时间」时，以点击查询的瞬间为准
    if (useCurrentTime.value) {
      datetime.value = formatNow()
    }
    // 表单验证 - 只验证必需字段，不验证筛选相关字段
    if (!account.value) {
      ElMessage.warning('请选择账号');
      return;
    }
    if (!region_id.value) {
      if (account.value !== 'huawei') {
        ElMessage.warning('请选择地域');
        return;
      }
    }
    if (!cbwp_id.value) {
      ElMessage.warning(isPackageSelectable.value ? '请选择共享带宽包' : '请输入CBWP ID');
      return;
    }
    if (!direction.value) {
      ElMessage.warning('请选择方向');
      return;
    }
    if (!datetime.value) {
      ElMessage.warning('请选择时间');
      return;
    }
    if (!display_size.value) {
      ElMessage.warning('请选择显示数量');
      return;
    }
    
    // 设置加载状态
    loading.value = true
    
    // 构建查询参数 - 后端不进行筛选，只获取原始数据
    const data = {
      account: account.value,
      region_id: region_id.value,
      id: cbwp_id.value,
      direction: direction.value,
      datetime: datetime.value,
      display_size: display_size.value,
      statistics_approach: statistics_approach.value
    }
    
    // 如果有关键词且需要匹配，则添加到参数中
    // if (matchFlag.value && keyword.value) {
    //   params.keyword = keyword.value
    // }
    
    console.log('开始查询共享带宽IP排名...', data)
    
    let res = await bandwidthApi.getBandwidthList(data)
    
    // 处理查询结果
    console.log('查询结果:', res.data)
    
    if (res.data) {
      let rawItems = []
      let rawSummary = null
      
      // 后端 cloud_monitor 统一响应格式（阿里云 / 华为云 / 火山引擎）
      // items: [{eip_address, eip_id, eip_name, target_instance_id, target_instance_name, instance_type, query_bandwidth, previous_day_bandwidth, bandwidth_delta, proportion}]
      // bandwidth_package_attrs: {bandwidth_spec, name, queried_bandwidth_sum, queried_bandwidth_proportion}
      rawItems = res.data.items || []
      rawSummary = res.data.bandwidth_package_attrs || null
      hasData.value = rawItems.length > 0

      // 规范化：直接使用，加序号
      originalTableData.value = rawItems.map((item, index) => ({
        ...item,
        序号: index + 1
      }))

      // tableData 使用规范化后的数据（重算序号）
      tableData.value = renumberData([...originalTableData.value])

      // 查询成功后显示筛选选项
      showFilter.value = true
      
      // 更新汇总数据（统一结构）
      if (rawSummary) {
        summaryData.total_current_mbps = rawSummary.queried_bandwidth_sum || 0
        summaryData.total_ratio_percent = rawSummary.queried_bandwidth_proportion || 0
        summaryData.bandwidth_spec_mbps = rawSummary.bandwidth_spec || 0
        summaryData.cbwp_name = rawSummary.name || ''
      } else {
        // 无汇总信息时清空
        summaryData.total_current_mbps = 0
        summaryData.total_ratio_percent = 0
        summaryData.bandwidth_spec_mbps = 0
        summaryData.cbwp_name = ''
      }
      
      // 更新解释文本
      explanation.value = res.data.explanation || ''
      
      ElMessage.success('查询成功')
    } else {
      ElMessage.warning('未获取到有效数据')
    }
    
  } catch (error) {
    console.error('查询失败:', error)
    showFilter.value = false
  } finally {
    loading.value = false
  }
}



  // 切换视图模式
const toggleViewMode = () => {
  viewMode.value = viewMode.value === 'table' ? 'chart' : 'table'
}

// 筛选类型变更处理
const onFilterTypeChange = (value) => {
  matchFlag.value = value !== 'nomatch'
  // 如果选择不筛选，则清空关键词并重置表格数据
  if (value === 'nomatch') {
    keyword.value = ''
    tableData.value = renumberData([...originalTableData.value])
  }
}

// 关键词输入处理
const handleKeywordInput = (value) => {
  // 如果关键词为空且不筛选，则使用原始数据
  if (!value && match_type.value === 'nomatch') {
    tableData.value = renumberData([...originalTableData.value])
  }
}

// 应用前端筛选
const applyFilter = () => {
  // 如果筛选方式为不筛选或关键词为空，使用原始数据
  console.log('match_type.value:', match_type.value)
  console.log('keyword.value:', keyword.value)
  if (match_type.value === 'nomatch' || !keyword.value.trim()) {
    tableData.value = renumberData([...originalTableData.value])
    return
  }
  
  const filterKeyword = keyword.value.toLowerCase().trim()
  let filteredData = []
  
  // 根据筛选类型进行过滤
  switch (match_type.value) {
    case 'contain':
      // 包含匹配 - 匹配IP地址或实例名
      console.log('originalTableData:', originalTableData.value)
      filteredData = originalTableData.value.filter(item => {
        const name = (item.eip_name || '').toLowerCase()
        const instanceName = (item.target_instance_name || '').toLowerCase()
        return name.includes(filterKeyword) || instanceName.includes(filterKeyword)
      })
      break
    
    case 'prefix':
      // 前缀匹配
      console.log('filterKeyword:', filterKeyword)
      filteredData = originalTableData.value.filter(item => {
        console.log('item:', item)
        const name = (item.eip_name || '').toLowerCase()
        const instanceName = (item.target_instance_name || '').toLowerCase()
        return name.startsWith(filterKeyword) || instanceName.startsWith(filterKeyword)
      })
      break
    
    case 'not_contain':
      // 不包含匹配
      filteredData = originalTableData.value.filter(item => {
        const name = (item.eip_name || '').toLowerCase()
        const instanceName = (item.target_instance_name || '').toLowerCase()
        return !name.includes(filterKeyword) && !instanceName.includes(filterKeyword)
      })
      break
    
    case 'suffix':
      // 后缀匹配
      filteredData = originalTableData.value.filter(item => {
        const ip = (item.eip_address || '').toLowerCase()
        const instanceName = (item.target_instance_name || '').toLowerCase()
        return ip.endsWith(filterKeyword) || instanceName.endsWith(filterKeyword)
      })
      break
    
    case 'exact':
      // 精确匹配
      filteredData = originalTableData.value.filter(item => {
        const ip = (item.eip_address || '').toLowerCase()
        const instanceName = (item.target_instance_name || '').toLowerCase()
        return ip === filterKeyword || instanceName === filterKeyword
      })
      break
    
    default:
      filteredData = [...originalTableData.value]
  }
  
  // 更新表格数据（重算序号）
  console.log('filteredData:', filteredData)
  tableData.value = renumberData(filteredData)
  
  // 显示筛选结果提示
  if (filteredData.length === 0) {
    ElMessage.warning('没有找到匹配的记录')
  } else {
    ElMessage.success(`筛选成功，共找到 ${filteredData.length} 条记录`)
  }
}

// 不再需要单独的重置函数，用户可以选择'不筛选'选项然后点击筛选来重置

// 复制文本
const copyText = (text) => {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      ElMessage.success('复制成功')
    }).catch(err => {
      console.error('复制失败:', err)
      ElMessage.error('复制失败')
    })
  } else {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    try {
      document.execCommand('copy')
      ElMessage.success('复制成功')
    } catch (err) {
      console.error('复制失败:', err)
      ElMessage.error('复制失败')
    }
    document.body.removeChild(textarea)
  }
}

// 复制整列数据
const copyColumn = (column) => {
  console.log('column:', column)
  const values = tableData.value.map(row => row[column]).filter(value => value)
  if (!values || values.length === 0) {
    ElMessage.warning('该列没有可复制的数据')
    return
  }
  
  const text = values.join('\n')
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      ElMessage.success('复制成功')
    }).catch(err => {
      console.error('复制失败:', err)
      ElMessage.error('复制失败')
    })
  } else {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    try {
      document.execCommand('copy')
      ElMessage.success('复制成功')
    } catch (err) {
      console.error('复制失败:', err)
      ElMessage.error('复制失败')
    }
    document.body.removeChild(textarea)
  }
}

// 复制实例信息
// const copyInstanceInfo = (row) => {
//   const instanceInfo = `IP: ${row.IpAddress}\nID: ${row.InstanceId}\n名称: ${row.InstanceName}`
//   copyText(instanceInfo)
// }

// 导出Excel功能
const exportToExcel = () => {
  try {
    const exportData = tableData.value.map(item => ({
      '序号': item.序号 || '-',
      'IP地址': item.eip_address || '-',
      'EIP名称': item.eip_name || '-',
      'EIP ID': item.eip_id || '-',
      '实例名称': item.target_instance_name || '-',
      '实例ID': item.target_instance_id || '-',
      '实例类型': item.instance_type || '-',
      '当前(Mbps)': (item['query_bandwidth'] || 0).toFixed(2),
      '同比(Mbps)': (item['previous_day_bandwidth'] || 0).toFixed(2),
      '差值(Mbps)': (item['bandwidth_delta'] || 0).toFixed(2),
      '占比(%)': (item['proportion'] || 0).toFixed(2)
    }))

    const ws = XLSX.utils.json_to_sheet(exportData)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, '带宽数据')

    ws['!cols'] = [
      { wch: 8 },   // 序号
      { wch: 15 },  // IP地址
      { wch: 30 },  // EIP名称
      { wch: 36 },  // EIP ID
      { wch: 30 },  // 实例名称
      { wch: 36 },  // 实例ID
      { wch: 12 },  // 实例类型
      { wch: 12 },  // 当前(Mbps)
      { wch: 12 },  // 同比(Mbps)
      { wch: 12 },  // 差值(Mbps)
      { wch: 10 }   // 占比(%)
    ]

    const summaryDataArray = [
      { '项目': '带宽包名称', '数值': summaryData.cbwp_name || '-' },
      { '项目': '带宽规格(Mbps)', '数值': summaryData.bandwidth_spec_mbps || '-' },
      { '项目': '查询返回IP的带宽总和', '数值': summaryData.total_current_mbps || '-' },
      { '项目': '查询返回IP的带宽占共享带宽的比例', '数值': summaryData.total_ratio_percent || '-' }
    ]

    const summaryWs = XLSX.utils.json_to_sheet(summaryDataArray)
    XLSX.utils.book_append_sheet(wb, summaryWs, '带宽汇总信息')

    summaryWs['!cols'] = [
      { wch: 35 },  // 项目
      { wch: 40 }   // 数值
    ]

    const date = new Date()
    const filename = `${cbwp_id.value}_${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}.xlsx`

    XLSX.writeFile(wb, filename)

    ElMessage.success('数据导出成功！')
  } catch (error) {
    console.error('导出Excel失败:', error)
    ElMessage.error('数据导出失败，请重试')
  }
}

// 应用前端筛选功能将整合到原有的筛选方式和关键词字段中
</script>

<style scoped>
.shared-bandwidth-container {
  padding: 8px;
  min-height: calc(100vh - 40px);
}

.box-card {
  width: 100%;
  min-height: calc(100vh - 40px);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 15px;
  font-weight: bold;
  padding-bottom: 8px;
}

.card-content {
  padding: 8px 0;
}

/* 表单元素样式已通过 .form-item 类统一管理 */

/* 搜索卡片样式 */
      .search-card {
        margin-bottom: 16px;
        margin-top: 2px;
        border-radius: 8px;
        overflow: hidden;
        border: 1px solid var(--it-border-lighter);
        background: var(--it-bg-card);
        transition: all 0.3s ease;
        padding: 8px;
      }
      
      .search-card:hover {
        box-shadow: 0 2px 12px rgba(0, 0, 0, 0.05);
      }
      
      /* 现代表单布局 - 优化为单行显示 */
      .modern-search-form {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
        gap: 8px;
        padding: 0;
        margin: 0;
        align-items: end;
      }

      /* 筛选列的特殊样式 */
      .filter-col {
        grid-column: auto;
        margin-top: 0;
        margin-left: 10px;
        margin-right: 5px;
      }

      /* 在大屏幕上优化排列 */
      @media (min-width: 768px) {
        .filter-col {
          margin-left: 10px;
          margin-right: 5px;
          flex-shrink: 0;
        }
        
        .filter-col:last-child {
          margin-right: 0;
        }
      }
      
      .form-col {
        min-width: 120px;
        display: flex;
        flex-direction: column;
        transition: all 0.3s ease;
      }
      
      /* 带宽包 / 时间：各占两格，保证下拉 + 勾选框有足够宽度 */
      .form-col-lg {
        grid-column: span 2;
        min-width: 300px;
      }

      /* 时间项：信息提示图标（与项目其他页面风格一致） */
      .info-icon {
        color: var(--it-color-primary);
        font-size: 14px;
        margin-left: 8px;
        cursor: pointer;
      }

      /* 日期框与「当前时间」勾选框横向排列 */
      .datetime-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .datetime-row :deep(.el-select),
      .datetime-row :deep(.el-date-editor) {
        flex: 1;
        min-width: 0;
      }

      .datetime-row .el-checkbox {
        margin-right: 0;
        white-space: nowrap;
      }

      /* 带宽包下拉选项：第一行ID深色，第二行名称/规格/线路灰色 */
      .package-option {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 2px 0;
        line-height: 1.4;
      }

      .package-option-id {
        font-size: 14px;
        color: var(--it-text-primary);
        font-weight: 500;
      }

      .package-option-info {
        font-size: 12px;
        color: var(--it-text-secondary);
        word-break: break-all;
      }
      
      .submit-col {
        display: flex;
        align-items: flex-end;
        justify-content: flex-start;
      }
      
      /* 提交按钮样式 - 更突出的设计 */
      .submit-button {
        min-width: 90px;
        height: 32px;
        border-radius: 4px;
        font-size: 12px;
        font-weight: 500;
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        background: linear-gradient(135deg, var(--it-color-primary) 0%, #40a9ff 100%);
        border: 1px solid transparent;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        color: white;
        position: relative;
        overflow: hidden;
      }
      
      .submit-button::before {
        content: '';
        position: absolute;
        top: 0;
        left: -100%;
        width: 100%;
        height: 100%;
        background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.2), transparent);
        transition: left 0.5s ease;
      }
      
      .submit-button:hover {
        transform: translateY(-2px) scale(1.03);
        box-shadow: 0 6px 20px rgba(24, 144, 255, 0.4);
        background: linear-gradient(135deg, #40a9ff 0%, #69c0ff 100%);
        border-color: rgba(255, 255, 255, 0.3);
      }
      
      .submit-button:hover::before {
        left: 100%;
      }
      
      .submit-button:active {
        transform: translateY(-1px) scale(0.99);
        box-shadow: 0 3px 10px rgba(24, 144, 255, 0.3);
      }
      
      .submit-button:disabled {
        opacity: 0.7;
        transform: none;
        box-shadow: none;
        cursor: not-allowed;
      }
      
      .submit-button:disabled:hover {
        background: linear-gradient(135deg, var(--it-color-primary) 0%, #40a9ff 100%);
        border-color: transparent;
      }
      
      /* Element Plus 组件样式覆盖 */
      :deep(.el-form-item) {
        margin-bottom: 0;
      }
      
      :deep(.el-form-item__label) {
        font-size: 12px;
        font-weight: 500;
        color: var(--it-text-primary);
        margin-bottom: 4px;
        padding: 0;
        letter-spacing: 0.3px;
      }
      
      /* 输入框和选择器样式优化 - 减小尺寸 */
      :deep(.el-select),
      :deep(.el-input),
      :deep(.el-date-picker) {
        width: 100%;
        font-size: 12px;
      }
      
      :deep(.el-input__wrapper),
      :deep(.el-select__wrapper) {
        border-radius: 4px;
        border: 1px solid var(--it-border-base);
        transition: all 0.3s ease;
        background-color: var(--it-bg-card);
        height: 32px !important;
      }
      
      :deep(.el-input__inner),
      :deep(.el-select__input) {
        height: 32px;
        line-height: 32px;
        font-size: 12px;
      }
      
      /* 减小下拉箭头大小 */
      :deep(.el-select__caret) {
        font-size: 12px;
      }
      
      :deep(.el-input__wrapper:hover),
      :deep(.el-select__wrapper:hover) {
        border-color: var(--it-text-placeholder);
        box-shadow: 0 0 0 2px rgba(24, 144, 255, 0.1);
      }
      
      :deep(.el-input__wrapper.is-focus),
      :deep(.el-select__wrapper.is-focus) {
        border-color: var(--it-color-primary);
        box-shadow: 0 0 0 2px rgba(24, 144, 255, 0.2);
      }
      
      :deep(.el-select__caret) {
        color: var(--it-text-secondary);
      }
      
      :deep(.el-select:hover .el-select__caret) {
        color: var(--it-color-primary);
      }
      
      /* 日期选择器样式优化 */
      :deep(.el-date-editor) {
        width: 100%;
      }
      
      :deep(.el-date-editor .el-input__wrapper) {
        border-radius: 6px;
      }
      
      /* 下拉菜单样式优化 */
      :deep(.el-select-dropdown) {
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        border: 1px solid var(--it-border-lighter);
      }
      
      :deep(.el-select-dropdown__item) {
        padding: 10px 16px;
        transition: all 0.2s ease;
      }
      
      :deep(.el-select-dropdown__item:hover) {
        background-color: var(--it-bg-hover);
      }
      
      :deep(.el-select-dropdown__item.selected) {
        color: var(--it-color-primary);
        font-weight: 500;
      }
      
      /* 响应式调整 */
      @media (max-width: 1200px) {
        .form-col-lg {
          grid-column: span 1;
          min-width: 260px;
        }
        
        .modern-search-form {
          gap: 16px;
        }
        
        .view-toggle-section {
          justify-content: center;
        }
      }
      
      @media (max-width: 992px) {
        .modern-search-form {
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        }
        
        .chart-container {
          grid-template-columns: 1fr;
          gap: 16px;
        }
        
        .chart {
          height: 350px;
        }
      }
      
      @media (max-width: 768px) {
        .modern-search-form {
          grid-template-columns: 1fr;
          gap: 16px;
        }
        
        .form-col {
          min-width: 100%;
        }
        
        .submit-col {
          margin-top: 10px;
        }
        
        .submit-button {
          width: 100%;
          min-width: auto;
        }
        
        .search-card {
          padding: 16px;
        }
        
        .chart {
          height: 300px;
        }
        
        .view-toggle-section {
          flex-direction: column;
          align-items: stretch;
          gap: 8px;
        }

        .view-toggle-section .el-button {
          margin-left: 0 !important;
          width: 100%;
        }
      }
      
      @media (max-width: 480px) {
        :deep(.el-form-item__label) {
          font-size: 12px;
          margin-bottom: 6px;
        }
        
        .shared-bandwidth-container {
          padding: 8px;
        }
        
        .search-card {
          padding: 12px;
          margin-bottom: 16px;
        }
        
        .summary-section {
          padding: 12px;
        }
        
        .modern-search-form {
          gap: 12px;
        }
        
        .submit-button {
          height: 38px;
          font-size: 13px;
        }
        
        .table-section {
          padding: 12px;
          overflow-x: auto;
        }
        
        .chart {
          height: 250px;
          min-width: 300px;
        }
        
        .chart-card {
          padding: 8px;
        }
        
        .chart-header {
          font-size: 13px;
          display: flex;
          align-items: center;
          white-space: nowrap;
        }
      }

/* 汇总信息区域样式 */
.summary-section {
  margin-bottom: 16px;
}

.summary-section h3 {
  margin-top: 0;
  margin-bottom: 12px;
  font-size: 15px;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
}

.summary-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px;
  background-color: var(--it-bg-card);
  border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
  transition: all 0.3s ease;
  border: 1px solid var(--it-border-lighter);
}

.summary-item:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08);
  border-color: var(--it-color-primary-soft);
}

.summary-label {
  font-size: 14px;
  color: var(--it-text-regular);
  letter-spacing: 0.3px;
}

.summary-value {
  font-size: 16px;
  font-weight: bold;
  color: var(--it-text-primary);
}

/* 表格区域样式 */
.table-section {
  margin-bottom: 16px;
  overflow-x: auto;
  background-color: var(--it-bg-card);
  border-radius: 8px;
  padding: 16px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
  border: 1px solid var(--it-border-lighter);
}

/* 解释文本区域样式 */
.explanation-section {
  margin-top: 16px;
}

.explanation-section h4 {
  margin-top: 0;
  margin-bottom: 10px;
  font-size: 14px;
  color: var(--it-color-primary);
}

.explanation-text {
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  margin: 0;
  color: var(--it-text-regular);
}

/* 响应式调整 */
@media (max-width: 1024px) {
  .summary-grid {
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  }
}

@media (max-width: 768px) {
  .summary-grid {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  
  .summary-item {
    padding: 12px;
  }
  
  .table-section {
    padding: 16px;
    margin-bottom: 16px;
  }
  
  /* 确保表格在小屏幕上可以水平滚动 */
  :deep(.el-table) {
    width: 100%;
    min-width: 600px;
  }
}

@media (max-width: 768px) {
  .chart-container {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  
  .chart {
    height: 300px;
  }
}

@media (max-width: 480px) {
  .summary-item {
    padding: 10px;
  }
  
  .summary-label {
    font-size: 13px;
  }
  
  .table-section {
    padding: 12px;
  }
  
  .explanation-section h4 {
    font-size: 14px;
  }
  
  .explanation-text {
    font-size: 12px;
  }
  
  .chart {
    height: 250px;
  }
}

/* 实例信息样式 */
.instance-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 2px 0;
}

.info-line {
  display: flex;
  align-items: center;
  gap: 6px;
  line-height: 1.2;
}

.info-label {
  color: var(--it-text-secondary);
  font-size: 11px;
  min-width: 25px;
  font-weight: 500;
}

.info-value {
  color: var(--it-text-primary);
  font-size: 11px;
  word-break: break-all;
  flex: 1;
}

.copy-icon {
  cursor: pointer;
  color: var(--it-text-secondary);
  font-size: 12px;
  flex-shrink: 0;
  transition: all 0.2s ease;
}

.copy-icon:hover {
  color: var(--it-color-primary);
  transform: scale(1.2);
}

/* 列头样式 */
.column-header {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  white-space: nowrap;
}

/* 列头复制按钮 - 悬停显示 */
.column-header .copy-icon {
  opacity: 0;
  visibility: hidden;
  transition: all 0.2s ease;
  font-size: 14px;
}

.column-header:hover .copy-icon {
  opacity: 1;
  visibility: visible;
}

/* 单元格复制按钮 - 悬停显示 */
.cell-copy {
  opacity: 0;
  visibility: hidden;
  transition: all 0.2s ease;
  flex-shrink: 0;
  font-size: 12px;
}

.ip-cell:hover .cell-copy,
.instance-name-cell:hover .cell-copy {
  opacity: 1;
  visibility: visible;
}

/* 表格单元格样式 */
.ip-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  position: relative;
}

.instance-name-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  position: relative;
  cursor: pointer;
}

.instance-info-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
}

.instance-row {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  position: relative;
  cursor: pointer;
}

.instance-row:hover .cell-copy {
  opacity: 1;
  visibility: visible;
}

.instance-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.instance-id {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--it-text-secondary);
  font-size: inherit;
}

.tooltip-content {
  padding: 4px 0;
}

.tooltip-line {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
}

.tooltip-label {
  color: #a0cfff;
  flex-shrink: 0;
}

.tooltip-value {
  color: #fff;
  word-break: break-all;
}

.tooltip-copy {
  color: #a0cfff;
  flex-shrink: 0;
}

.tooltip-copy:hover {
  color: var(--it-color-primary);
}

.copy-btn {
  padding: 0 4px;
  font-size: 10px;
  height: 16px;
  line-height: 16px;
}

.copy-all-btn {
  padding: 0 4px;
  font-size: 10px;
  height: 16px;
  line-height: 16px;
}

/* 大屏幕优化 */
@media (min-width: 1600px) {
  .summary-grid {
    grid-template-columns: repeat(4, 1fr);
  }
}

/* 视图切换区域样式 */
.view-toggle-section {
  display: flex;
  justify-content: flex-start;
  align-items: center;
  gap: 8px;
  margin-bottom: 16px;
}

.view-toggle-section .chart-view-btn {
  margin-left: 0;
}

.view-toggle-section .export-btn {
  margin-left: auto;
}

/* 筛选功能整合到查询按钮后，相关样式会在表单中定义 */


/* 图表区域样式 */
.chart-section {
  margin-bottom: 16px;
}

.chart-container {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  width: 100%;
}

.chart-card {
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
}

.chart-header {
  font-size: 14px;
  font-weight: 500;
  display: flex;
  align-items: center;
  white-space: nowrap;
}

.chart {
  height: 450px;
  width: 100%;
}

/* 状态样式 */
.high-usage {
  color: var(--it-color-danger);
}

.medium-usage {
  color: var(--it-color-warning);
}

.positive {
  color: var(--it-color-success);
}

.negative {
  color: var(--it-color-danger);
}

/* 响应式调整 */
/* 中等屏幕尺寸适配 */
@media (max-width: 1024px) {
  .form-item {
    margin-right: 20px;
    min-width: 160px;
  }
}

/* 小屏幕尺寸适配 */
@media (max-width: 768px) {
  .summary-grid {
    grid-template-columns: 1fr;
  }
  
  .form-row {
    flex-direction: column;
    align-items: stretch;
  }
  
  .form-item {
    margin-right: 0;
    margin-bottom: 15px;
    min-width: auto;
  }
  
  .form-item .el-select,
  .form-item .el-input,
  .form-item .el-date-picker {
    max-width: 100%;
  }
  
  .query-button-container {
    margin-left: 0;
    margin-top: 5px;
    margin-bottom: 0;
  }
}

:deep(.el-card__header) {
  background-color: var(--it-bg-soft);
  border-bottom: 1px solid var(--it-border-lighter);
  padding: 18px 20px;
}

/* 表格表头保留边框，表体无边框，外层显示边框 */
:deep(.no-border-table) {
  border: none !important;
}

:deep(.no-border-table .el-table__inner-wrapper::before),
:deep(.no-border-table .el-table__inner-wrapper::after) {
  display: none !important;
}

:deep(.no-border-table .el-table__border-left-patch),
:deep(.no-border-table .el-table__border-right-patch) {
  display: none !important;
}

:deep(.no-border-table.el-table--border .el-table__body-wrapper .el-table__cell) {
  border-right: none !important;
  border-bottom: none !important;
}

:deep(.no-border-table.el-table--border .el-table__header-wrapper .el-table__cell) {
  border-right: none !important;
  border-bottom: none !important;
}

:deep(.no-border-table.el-table--border .el-table__header-wrapper:hover .el-table__cell) {
  border-right: 2px solid var(--it-border-lighter) !important;
}

:deep(.no-border-table.el-table--border .el-table__header-wrapper:hover .el-table__cell:last-child) {
  border-right: none !important;
}
</style>

<!-- 全局样式：带宽包下拉弹层 teleport 到 body，需用非 scoped 样式控制宽度 -->
<style>
.package-select-popper {
  min-width: 560px !important;
  max-width: 720px !important;
}

.package-select-popper .el-select-dropdown__item {
  height: auto;
  padding: 8px 20px;
  white-space: normal;
  line-height: 1.5;
}

.package-select-popper .package-option-info {
  white-space: normal;
  word-break: break-all;
}

.package-select-popper .package-option-id {
  word-break: break-all;
}
</style>