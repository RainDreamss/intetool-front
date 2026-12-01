<template>
  <div class="public-ip-container">
    <el-card class="box-card">
      <!-- 页面标题已由导航栏承载，注释卡片头部
      <template #header>
        <div class="card-header">
          <span>公网IP实例查询</span>
        </div>
      </template>
      -->
      <div class="card-content">
        <!-- 查询表单 -->
        <el-card class="search-card" shadow="hover">
          <el-form :model="queryForm" label-position="top">
            <!-- 查询模式切换 -->
            <el-row :gutter="20" class="mode-row">
              <el-col :span="24">
                <el-form-item>
                  <span class="mode-label">查询模式：</span>
                  <el-radio-group v-model="queryMode" @change="handleModeChange">
                    <el-radio value="exact">精确查询（指定账号+地域）</el-radio>
                    <el-radio value="fuzzy">模糊查询（多账号批量查询）</el-radio>
                  </el-radio-group>
                </el-form-item>
              </el-col>
            </el-row>

            <!-- 精确查询模式表单 -->
            <template v-if="queryMode === 'exact'">
              <el-row :gutter="20" align="bottom">
                <el-col :span="5">
                  <el-form-item label="账号" required>
                    <el-select
                      v-model="queryForm.account_id"
                      placeholder="请选择阿里云账号"
                      filterable
                      :loading="accountsLoading"
                      style="width: 100%;"
                    >
                      <el-option
                        v-for="item in accountList"
                        :key="item.id"
                        :label="`${item.cn_name} (${item.en_name})`"
                        :value="item.id"
                      />
                    </el-select>
                  </el-form-item>
                </el-col>

                <el-col :span="5">
                  <el-form-item label="地域" required>
                    <el-select
                      v-model="queryForm.region_id"
                      filterable
                      placeholder="请选择地域"
                      :filter-method="filterRegions"
                      style="width: 100%;"
                    >
                      <el-option
                        v-for="item in filterList"
                        :key="item.value"
                        :label="item.label"
                        :value="item.value"
                      />
                    </el-select>
                  </el-form-item>
                </el-col>

                <el-col :span="4">
                  <el-form-item label="IP版本" required>
                    <el-radio-group v-model="queryForm.ip_version">
                      <el-radio value="ipv4">IPv4</el-radio>
                      <el-radio value="ipv6">IPv6</el-radio>
                    </el-radio-group>
                  </el-form-item>
                </el-col>

                <el-col :span="5">
                  <el-form-item label="查询方式" required>
                    <el-select v-model="queryForm.query_type" style="width: 100%;">
                      <el-option value="ip" label="按IP地址查询" />
                      <el-option value="instance" label="按实例ID查询" />
                    </el-select>
                  </el-form-item>
                </el-col>

                <el-col :span="5">
                  <el-form-item>
                    <el-button type="primary" @click="handleQuery" :loading="loading">
                      <el-icon><Search /></el-icon>
                      查询
                    </el-button>
                    <el-button @click="handleReset">重置</el-button>
                  </el-form-item>
                </el-col>
              </el-row>

              <el-row>
                <el-col :span="24">
                  <el-form-item :label="queryForm.query_type === 'ip' ? 'IP地址列表' : '实例ID列表'">
                    <div style="width: 100%;">
                      <el-input
                        v-model="queryForm.query_text"
                        type="textarea"
                        :rows="4"
                        :placeholder="queryForm.query_type === 'ip' 
                          ? '请输入IP地址，每行一个，支持回车、逗号、空格分隔（最多50个）' 
                          : '请输入实例ID，每行一个，支持回车、逗号、空格分隔（最多50个）'"
                      />
                      <div class="input-hint">
                        <span>当前已输入: {{ parsedQueryCount }} 个{{ queryForm.query_type === 'ip' ? 'IP' : '实例' }}</span>
                        <span v-if="parsedQueryCount > 50" class="error-hint">超出50个限制，请减少数量</span>
                      </div>
                    </div>
                  </el-form-item>
                </el-col>
              </el-row>
            </template>

            <!-- 模糊查询模式表单 -->
            <template v-else>
              <el-row :gutter="20" align="bottom">
                <el-col :span="14">
                  <el-form-item label="账号（多选）" required>
                    <el-select
                      v-model="queryForm.account_ids"
                      multiple
                      placeholder="请选择阿里云账号（可多选）"
                      filterable
                      :loading="accountsLoading"
                      style="width: 100%;"
                    >
                      <el-option
                        v-for="item in accountList"
                        :key="item.id"
                        :label="`${item.cn_name} (${item.en_name})`"
                        :value="item.id"
                      />
                    </el-select>
                  </el-form-item>
                </el-col>

                <el-col :span="10">
                  <el-form-item>
                    <el-button type="primary" @click="handleQuery" :loading="loading">
                      <el-icon><Search /></el-icon>
                      查询
                    </el-button>
                    <el-button @click="handleReset">重置</el-button>
                  </el-form-item>
                </el-col>
              </el-row>

              <el-row>
                <el-col :span="24">
                  <el-form-item label="IP地址列表">
                    <div style="width: 100%;">
                      <el-input
                      v-model="queryForm.query_text"
                      type="textarea"
                      :rows="4"
                      placeholder="请输入IP地址，每行一个，支持回车、逗号、空格分隔（最多5个）"
                    />
                    <div class="input-hint">
                      <span>当前已输入: {{ parsedQueryCount }} 个IP</span>
                      <span v-if="parsedQueryCount > 5" class="error-hint">超出5个限制，请减少数量</span>
                    </div>
                    </div>
                  </el-form-item>
                </el-col>
              </el-row>
            </template>
          </el-form>
        </el-card>

        <!-- 查询结果 -->
        <div v-if="tableData.length > 0" class="result-section">
          <div class="result-header">
            <span>查询结果 ({{ tableData.length }} 条)</span>
            <el-button type="success" size="small" @click="exportToExcel">
              <el-icon><Download /></el-icon>
              导出Excel
            </el-button>
          </div>

          <el-table
            :data="tableData"
            stripe
            border
            style="width: 100%"
            class="no-border-table"
          >
            <el-table-column type="index" label="序号" width="70" align="center" />

            <el-table-column prop="eip_address" label="IP地址" min-width="140">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'eip_address'" @mouseleave="hoverColumn = ''">
                  <span>IP地址</span>
                  <el-icon v-show="hoverColumn === 'eip_address'" class="copy-icon" @click.stop="copyColumn('eip_address')">
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip placement="top" :show-after="300" effect="dark">
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">IP地址:</span>
                        <span class="tooltip-value">{{ scope.row.eip_address }}</span>
                        <el-icon class="copy-icon tooltip-copy" @click.stop="copyText(scope.row.eip_address)">
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="ip-cell">
                    <span>{{ scope.row.eip_address }}</span>
                    <el-icon class="copy-icon cell-copy" @click.stop="copyText(scope.row.eip_address)">
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>

            <el-table-column label="EIP信息" min-width="220">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'eip_id'" @mouseleave="hoverColumn = ''">
                  <span>EIP信息</span>
                  <el-icon v-show="hoverColumn === 'eip_id'" class="copy-icon" @click.stop="copyColumn('eip_id')">
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip placement="top" :show-after="300" effect="dark">
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">名称:</span>
                        <span class="tooltip-value">{{ scope.row.eip_name }}</span>
                        <el-icon class="copy-icon tooltip-copy" @click.stop="copyText(scope.row.eip_name)">
                          <DocumentCopy />
                        </el-icon>
                      </div>
                      <div class="tooltip-line">
                        <span class="tooltip-label">ID:</span>
                        <span class="tooltip-value">{{ scope.row.eip_id }}</span>
                        <el-icon class="copy-icon tooltip-copy" @click.stop="copyText(scope.row.eip_id)">
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="instance-info-cell">
                    <div class="instance-row">
                      <span class="instance-name">{{ scope.row.eip_name }}</span>
                      <el-icon class="copy-icon cell-copy" @click.stop="copyText(scope.row.eip_name)">
                        <DocumentCopy />
                      </el-icon>
                    </div>
                    <div class="instance-row">
                      <span class="instance-id">{{ scope.row.eip_id }}</span>
                      <el-icon class="copy-icon cell-copy" @click.stop="copyText(scope.row.eip_id)">
                        <DocumentCopy />
                      </el-icon>
                    </div>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>

            <el-table-column prop="instance_type" label="实例类型" min-width="110">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'instance_type'" @mouseleave="hoverColumn = ''">
                  <span>实例类型</span>
                  <el-icon v-show="hoverColumn === 'instance_type'" class="copy-icon" @click.stop="copyColumn('instance_type')">
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tag :type="getInstanceTypeTag(scope.row.instance_type)" size="small">
                  {{ getInstanceTypeText(scope.row.instance_type) }}
                </el-tag>
              </template>
            </el-table-column>

            <el-table-column label="绑定实例信息" min-width="240">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'target_instance_id'" @mouseleave="hoverColumn = ''">
                  <span>绑定实例信息</span>
                  <el-icon v-show="hoverColumn === 'target_instance_id'" class="copy-icon" @click.stop="copyColumn('target_instance_id')">
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip placement="top" :show-after="300" effect="dark">
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">名称:</span>
                        <span class="tooltip-value">{{ scope.row.target_instance_name }}</span>
                        <el-icon class="copy-icon tooltip-copy" @click.stop="copyText(scope.row.target_instance_name)">
                          <DocumentCopy />
                        </el-icon>
                      </div>
                      <div class="tooltip-line">
                        <span class="tooltip-label">ID:</span>
                        <span class="tooltip-value">{{ scope.row.target_instance_id }}</span>
                        <el-icon class="copy-icon tooltip-copy" @click.stop="copyText(scope.row.target_instance_id)">
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="instance-info-cell">
                    <div class="instance-row">
                      <span class="instance-name">{{ scope.row.target_instance_name }}</span>
                      <el-icon class="copy-icon cell-copy" @click.stop="copyText(scope.row.target_instance_name)">
                        <DocumentCopy />
                      </el-icon>
                    </div>
                    <div class="instance-row">
                      <span class="instance-id">{{ scope.row.target_instance_id }}</span>
                      <el-icon class="copy-icon cell-copy" @click.stop="copyText(scope.row.target_instance_id)">
                        <DocumentCopy />
                      </el-icon>
                    </div>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>

            <el-table-column prop="real_bandwidth" label="实际带宽(Mbps)" min-width="120">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'real_bandwidth'" @mouseleave="hoverColumn = ''">
                  <span>实际带宽(Mbps)</span>
                  <el-icon v-show="hoverColumn === 'real_bandwidth'" class="copy-icon" @click.stop="copyColumn('real_bandwidth')">
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <div class="ip-cell">
                  <span>{{ scope.row.real_bandwidth || '-' }}</span>
                  <el-icon class="copy-icon cell-copy" @click.stop="copyText(scope.row.real_bandwidth)">
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="带宽包信息" min-width="220">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'bandwidth_package_id'" @mouseleave="hoverColumn = ''">
                  <span>带宽包信息</span>
                  <el-icon v-show="hoverColumn === 'bandwidth_package_id'" class="copy-icon" @click.stop="copyColumn('bandwidth_package_id')">
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip placement="top" :show-after="300" effect="dark">
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">规格:</span>
                        <span class="tooltip-value">{{ scope.row.bandwidth_package_bandwidth || '-' }} Mbps</span>
                        <el-icon class="copy-icon tooltip-copy" @click.stop="copyText(scope.row.bandwidth_package_bandwidth)">
                          <DocumentCopy />
                        </el-icon>
                      </div>
                      <div class="tooltip-line">
                        <span class="tooltip-label">ID:</span>
                        <span class="tooltip-value">{{ scope.row.bandwidth_package_id || '-' }}</span>
                        <el-icon class="copy-icon tooltip-copy" @click.stop="copyText(scope.row.bandwidth_package_id)">
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="instance-info-cell">
                    <div class="instance-row">
                      <span class="instance-name">{{ scope.row.bandwidth_package_bandwidth || '-' }} Mbps</span>
                      <el-icon class="copy-icon cell-copy" @click.stop="copyText(scope.row.bandwidth_package_bandwidth)">
                        <DocumentCopy />
                      </el-icon>
                    </div>
                    <div class="instance-row">
                      <span class="instance-id">{{ scope.row.bandwidth_package_id || '-' }}</span>
                      <el-icon class="copy-icon cell-copy" @click.stop="copyText(scope.row.bandwidth_package_id)">
                        <DocumentCopy />
                      </el-icon>
                    </div>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>

            <el-table-column prop="isp" label="运营商" min-width="100">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'isp'" @mouseleave="hoverColumn = ''">
                  <span>运营商</span>
                  <el-icon v-show="hoverColumn === 'isp'" class="copy-icon" @click.stop="copyColumn('isp')">
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tag :type="getIspTag(scope.row.isp)" size="small">
                  {{ getIspText(scope.row.isp) }}
                </el-tag>
              </template>
            </el-table-column>

            <el-table-column prop="region_id" label="地域" min-width="120">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'region_id'" @mouseleave="hoverColumn = ''">
                  <span>地域</span>
                  <el-icon v-show="hoverColumn === 'region_id'" class="copy-icon" @click.stop="copyColumn('region_id')">
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <div class="ip-cell">
                  <span>{{ scope.row.region_id }}</span>
                  <el-icon class="copy-icon cell-copy" @click.stop="copyText(scope.row.region_id)">
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
            </el-table-column>
          </el-table>
        </div>

        <el-empty v-if="hasQueried && tableData.length === 0" description="未查询到数据" />
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import { Search, Download, DocumentCopy } from '@element-plus/icons-vue'
import ipApi from '../services/ipApi'
import cloudAccountApi from '../services/cloudAccountApi'
import * as XLSX from 'xlsx'

// 响应式数据
const loading = ref(false)
const hasQueried = ref(false)
const accountsLoading = ref(false)
const accountList = ref([])
const tableData = ref([])
const hoverColumn = ref('')
const regions = ref([])
const filterList = ref([])

// 查询模式：exact（精确查询）| fuzzy（模糊查询）
const queryMode = ref('exact')

// 查询表单
const queryForm = ref({
  account_id: null,
  account_ids: [],
  region_id: '',
  ip_version: 'ipv4',
  query_type: 'ip',
  query_text: ''
})

// 计算已输入的查询数量
const parsedQueryCount = computed(() => {
  if (!queryForm.value.query_text) return 0
  return queryForm.value.query_text
    .split(/[\n,，\s]+/)
    .map(line => line.trim())
    .filter(line => line).length
})

// 获取账号列表（仅阿里云）
const fetchAccounts = async () => {
  accountsLoading.value = true
  try {
    const response = await cloudAccountApi.getCloudAccounts({ page: 1, per_page: 100 })
    if (response.code === 'success' && response.data && response.data.items) {
      accountList.value = response.data.items.filter(item => item.cloud_provider === 'aliyun')
      // 默认选中列表首个阿里云账号（原为硬编码 en_name === 'main'）
      const defaultAccount = accountList.value[0]
      if (defaultAccount) {
        queryForm.value.account_id = defaultAccount.id
        queryForm.value.account_ids = [defaultAccount.id]
      }
    } else {
      accountList.value = []
    }
  } catch (error) {
    console.error('获取账号列表失败:', error)
    ElMessage.error(error.response?.data?.message || '获取账号列表失败')
    accountList.value = []
  } finally {
    accountsLoading.value = false
  }
}

// 获取地域列表
const fetchRegions = async () => {
  try {
    const res = await ipApi.fetchRegions()
    if (res.code === 'success') {
      regions.value = res.data.map(item => ({
        value: item.RegionId,
        label: item.LocalName
      }))
      filterList.value = [...regions.value]
      // 默认选中列表首个地域（原为硬编码 'cn-shanghai'）
      queryForm.value.region_id = regions.value.length ? regions.value[0].value : ''
    }
  } catch (error) {
    console.error('获取地域列表失败:', error)
    ElMessage.error(error.response?.data?.message || '获取地域列表失败')
  }
}

// 地域筛选
const filterRegions = (query) => {
  if (!query) {
    filterList.value = [...regions.value]
    return
  }
  const q = query.toLowerCase()
  filterList.value = regions.value.filter((item) => {
    const label = String(item.label).toLowerCase()
    const val = String(item.value).toLowerCase()
    return label.includes(q) || val.includes(q)
  })
}

// 解析查询列表（IP地址或实例ID）
const parseQueryList = () => {
  if (!queryForm.value.query_text) return []
  return queryForm.value.query_text
    .split(/[\n,，\s]+/)
    .map(line => line.trim())
    .filter(line => line)
}

// 查询模式切换处理
const handleModeChange = () => {
  tableData.value = []
  hasQueried.value = false
}

// 查询
const handleQuery = async () => {
  if (queryMode.value === 'exact') {
    // 精确查询模式
    if (!queryForm.value.account_id) {
      ElMessage.warning('请选择账号')
      return
    }
    if (!queryForm.value.region_id) {
      ElMessage.warning('请选择地域')
      return
    }

    const queryList = parseQueryList()
    if (queryList.length === 0) {
      ElMessage.warning('请输入至少一个查询内容')
      return
    }
    if (queryList.length > 50) {
      ElMessage.warning('查询数量不能超过50个')
      return
    }

    loading.value = true
    hasQueried.value = true
    try {
      const requestData = {
        account_id: queryForm.value.account_id,
        region_id: queryForm.value.region_id,
        ip_version: queryForm.value.ip_version
      }

      if (queryForm.value.query_type === 'ip') {
        requestData.ip_addresses = queryList
      } else {
        requestData.instance_ids = queryList
      }

      const res = await ipApi.queryIpInstances(requestData)
      if (res.code === 'success' && res.data) {
        tableData.value = res.data.items || res.data || []
      } else {
        tableData.value = []
        if (res.message) {
          ElMessage.warning(res.message)
        }
      }
    } catch (error) {
      console.error('查询失败:', error)
      ElMessage.error('查询失败')
      tableData.value = []
    } finally {
      loading.value = false
    }
  } else {
    // 模糊查询模式
    if (!queryForm.value.account_ids || queryForm.value.account_ids.length === 0) {
      ElMessage.warning('请选择至少一个账号')
      return
    }

    const ipAddresses = parseQueryList()
    if (ipAddresses.length === 0) {
      ElMessage.warning('请输入至少一个IP地址')
      return
    }
    if (ipAddresses.length > 5) {
      ElMessage.warning('模糊查询IP地址数量不能超过5个')
      return
    }

    loading.value = true
    hasQueried.value = true
    try {
      const res = await ipApi.queryIpLocation({
        account_ids: queryForm.value.account_ids,
        ip_addresses: ipAddresses
      })
      if (res.code === 'success' && res.data) {
        // 处理嵌套结构，将每个账号的items合并
        const flattenedData = []
        res.data.forEach(accountData => {
          if (accountData.items && accountData.items.length > 0) {
            accountData.items.forEach(item => {
              flattenedData.push({
                ...item,
                account_id: accountData.account_id,
                cn_name: accountData.cn_name,
                en_name: accountData.en_name
              })
            })
          }
        })
        tableData.value = flattenedData
      } else {
        tableData.value = []
        if (res.message) {
          ElMessage.warning(res.message)
        }
      }
    } catch (error) {
      console.error('查询失败:', error)
      ElMessage.error('查询失败')
      tableData.value = []
    } finally {
      loading.value = false
    }
  }
}

// 重置
const handleReset = () => {
  queryForm.value = {
    account_id: null,
    account_ids: [],
    region_id: '',
    ip_version: 'ipv4',
    query_type: 'ip',
    query_text: ''
  }
  tableData.value = []
  hasQueried.value = false
}

// 复制文本
const copyText = async (text) => {
  if (!text) return
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.left = '-999999px'
      document.body.appendChild(textarea)
      textarea.focus()
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    }
    ElMessage.success('复制成功')
  } catch (error) {
    console.error('复制失败:', error)
    ElMessage.error('复制失败')
  }
}

// 复制整列
const copyColumn = (prop) => {
  const values = tableData.value.map(item => {
    let val = item[prop]
    if (prop === 'instance_type') {
      val = getInstanceTypeText(val)
    }
    return val
  }).filter(v => v !== undefined && v !== null && v !== '')
  if (values.length === 0) {
    ElMessage.warning('没有可复制的数据')
    return
  }
  copyText(values.join('\n'))
}

// 实例类型标签颜色
const getInstanceTypeTag = (type) => {
  const typeMap = {
    'EcsInstance': '',
    'SlbInstance': 'success',
    'Nat': 'warning',
    'NetworkInterface': 'info',
    'HaVip': 'danger'
  }
  return typeMap[type] || 'info'
}

// 实例类型文本
const getInstanceTypeText = (type) => {
  const typeMap = {
    'EcsInstance': 'ECS实例',
    'SlbInstance': 'SLB负载均衡',
    'Nat': 'NAT网关',
    'NetworkInterface': '弹性网卡',
    'HaVip': 'HaVip',
    'Null': '未绑定'
  }
  return typeMap[type] || type || '-'
}

// 运营商标签颜色
const getIspTag = (isp) => {
  const ispMap = {
    'ChinaTelecom': 'success',
    'ChinaUnicom': 'warning',
    'ChinaMobile': 'info'
  }
  return ispMap[isp] || 'info'
}

// 运营商文本
const getIspText = (isp) => {
  const ispMap = {
    'ChinaTelecom': '中国电信',
    'ChinaUnicom': '中国联通',
    'ChinaMobile': '中国移动'
  }
  return ispMap[isp] || isp || '-'
}

// 导出Excel
const exportToExcel = () => {
  if (tableData.value.length === 0) {
    ElMessage.warning('没有数据可以导出')
    return
  }

  const exportData = tableData.value.map((item, index) => ({
    '序号': index + 1,
    '账号中文名': item.cn_name || '-',
    '账号英文名': item.en_name || '-',
    'IP地址': item.eip_address || '-',
    'EIP名称': item.eip_name || '-',
    'EIP ID': item.eip_id || '-',
    '实例类型': getInstanceTypeText(item.instance_type),
    '绑定实例名称': item.target_instance_name || '-',
    '绑定实例ID': item.target_instance_id || '-',
    '实际带宽(Mbps)': item.real_bandwidth || '-',
    '带宽包规格(Mbps)': item.bandwidth_package_bandwidth || '-',
    '带宽包ID': item.bandwidth_package_id || '-',
    '运营商': getIspText(item.isp),
    '地域': item.region_id || '-'
  }))

  const ws = XLSX.utils.json_to_sheet(exportData)
  ws['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 28 },
    { wch: 28 },
    { wch: 14 },
    { wch: 32 },
    { wch: 28 },
    { wch: 18 },
    { wch: 20 },
    { wch: 28 },
    { wch: 12 },
    { wch: 16 }
  ]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'IP实例信息')
  XLSX.writeFile(wb, `公网IP实例查询_${new Date().toISOString().slice(0, 10)}.xlsx`)
  ElMessage.success('导出成功')
}

// 登录成功事件处理
const handleLoginSuccess = () => {
  fetchAccounts()
  fetchRegions()
}

onMounted(() => {
  fetchAccounts()
  fetchRegions()
  window.addEventListener('login-success', handleLoginSuccess)
})

onBeforeUnmount(() => {
  window.removeEventListener('login-success', handleLoginSuccess)
})
</script>

<style scoped>
.public-ip-container {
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
  font-size: 16px;
  font-weight: bold;
}

.card-content {
  padding: 20px 0;
}

.search-card {
  margin-bottom: 20px;
}

.mode-row {
  padding-bottom: 15px;
  border-bottom: 1px solid #ebeef5;
  margin-bottom: 15px;
}

.mode-label {
  font-weight: 500;
  margin-right: 15px;
}

.input-hint {
  margin-top: 5px;
  font-size: 12px;
  color: #909399;
}

.error-hint {
  color: #f56c6c;
  margin-left: 10px;
}

.result-section {
  margin-top: 20px;
}

.result-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  font-size: 16px;
  font-weight: 500;
}

/* 无边框表格样式 */
.no-border-table {
  border: none !important;
}

:deep(.no-border-table .el-table__inner-wrapper::before),
:deep(.no-border-table .el-table__inner-wrapper::after) {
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
  border-right: 1px solid #ebeef5 !important;
}

:deep(.no-border-table.el-table--border .el-table__header-wrapper:hover .el-table__cell:last-child) {
  border-right: none !important;
}

/* 表头列样式 */
.column-header {
  display: inline-flex !important;
  align-items: center !important;
  gap: 8px !important;
  cursor: pointer !important;
  white-space: nowrap !important;
  flex: none !important;
}

.copy-icon {
  font-size: 14px;
  color: #909399;
  cursor: pointer;
  transition: all 0.2s ease;
  display: inline-block !important;
}

.copy-icon:hover {
  color: #409eff;
  transform: scale(1.2);
}

/* 单元格复制按钮 */
.ip-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  position: relative;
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
  color: #909399;
  font-size: 12px;
}

.cell-copy {
  opacity: 0;
  visibility: hidden;
  transition: all 0.2s ease;
  flex-shrink: 0;
  font-size: 12px;
}

.ip-cell:hover .cell-copy,
.instance-row:hover .cell-copy {
  opacity: 1;
  visibility: visible;
}

/* tooltip复制样式 */
.tooltip-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tooltip-line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.tooltip-label {
  color: #c0c4cc;
  white-space: nowrap;
}

.tooltip-value {
  color: #fff;
  word-break: break-all;
}

.tooltip-copy {
  color: #409eff;
  font-size: 14px;
  margin-left: 4px;
}

.tooltip-copy:hover {
  color: #66b1ff;
}
</style>
