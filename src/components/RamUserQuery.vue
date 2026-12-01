<template>
  <div class="ram-user-query-container">
    <el-card class="box-card">
      <!-- 页面标题已由导航栏承载，注释卡片头部
      <template #header>
        <div class="card-header">
          <span>子用户查询</span>
        </div>
      </template>
      -->

      <div class="card-content">
        <el-card class="search-card" shadow="hover">
          <el-form :model="queryForm" label-position="top">
            <!-- 选择模式 -->
            <el-row :gutter="20">
              <el-col :span="24">
                <el-form-item label="选择模式">
                  <el-radio-group v-model="queryForm.selectionMode" @change="handleSelectionModeChange">
                    <el-radio value="account">按账号选择</el-radio>
                    <el-radio value="provider">按云厂商选择</el-radio>
                  </el-radio-group>
                </el-form-item>
              </el-col>
            </el-row>

            <!-- 按云厂商选择 -->
            <el-row v-if="queryForm.selectionMode === 'provider'" :gutter="20">
              <el-col :span="12">
                <el-form-item label="云厂商">
                  <el-select
                    v-model="queryForm.selectedProvider"
                    placeholder="请选择云厂商"
                    style="width: 100%;"
                    multiple
                    @change="handleProviderChange"
                  >
                    <el-option label="阿里云" value="aliyun" />
                    <el-option label="腾讯云" value="tencentcloud" />
                    <el-option label="火山云" value="volcengine" />
                    <el-option label="华为云" value="huaweicloud" />
                  </el-select>
                  <div class="input-tip">
                    已自动选择该云厂商下的所有账号（{{ providerAccountCount }} 个）
                  </div>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="RAM用户名">
                  <el-input
                    v-model="queryForm.user_names_text"
                    type="textarea"
                    :rows="4"
                    placeholder="请输入RAM用户名，每行一个或用逗号分隔&#10;例如：&#10;user1, user2&#10;或&#10;user1&#10;user2&#10;"
                  />
                  <div class="input-tip" :class="{ 'error': isUserNamesExceeded }">
                    支持逗号或换行分隔。当前: {{ userNameCount }} / {{ MAX_USER_NAMES }} 个
                    <span v-if="isUserNamesExceeded" class="error-text">
                      （超过最大限制，请删除多余的用户名）
                    </span>
                  </div>
                </el-form-item>
              </el-col>
            </el-row>

            <!-- 按账号选择 -->
            <el-row v-if="queryForm.selectionMode === 'account'" :gutter="20">
              <el-col :span="12">
                <el-form-item label="云账号">
                  <el-select
                    v-model="queryForm.selectedAccounts"
                    multiple
                    filterable
                    :loading="accountsLoading"
                    placeholder="请选择云账号"
                    style="width: 100%;"
                    :max-tag-count="5"
                    @visible-change="handleSelectVisibleChange"
                  >
                    <el-option
                      v-for="account in accountList"
                      :key="account.id"
                      :label="`${account.cn_name} (${account.en_name})`"
                      :value="account.id"
                    />
                  </el-select>
                  <div class="input-tip">
                    当前已选择: {{ queryForm.selectedAccounts.length }} 个账号
                  </div>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="RAM用户名">
                  <el-input
                    v-model="queryForm.user_names_text"
                    type="textarea"
                    :rows="4"
                    placeholder="请输入RAM用户名，每行一个或用逗号分隔&#10;例如：&#10;user1, user2&#10;或&#10;user1&#10;user2&#10;"
                  />
                  <div class="input-tip" :class="{ 'error': isUserNamesExceeded }">
                    支持逗号或换行分隔。当前: {{ userNameCount }} / {{ MAX_USER_NAMES }} 个
                    <span v-if="isUserNamesExceeded" class="error-text">
                      （超过最大限制，请删除多余的用户名）
                    </span>
                  </div>
                </el-form-item>
              </el-col>
            </el-row>

            <el-row :gutter="20">
              <el-col :span="24" style="text-align: center;">
                <el-form-item>
                  <el-button 
                    type="primary" 
                    @click="handleQuery"
                    :loading="loading"
                    :disabled="queryForm.selectedAccounts.length === 0 || isUserNamesExceeded"
                    :title="isUserNamesExceeded ? '用户名数量超过最大限制（15个）' : ''"
                  >
                    {{ loading ? '查询中...' : '查询' }}
                  </el-button>
                  <el-button @click="handleClear">清空</el-button>
                </el-form-item>
              </el-col>
            </el-row>
          </el-form>
        </el-card>

        <!-- 查询结果 -->
        <div v-if="queryResults.length > 0" class="result-section">
          <div class="result-header">
            <span>查询结果概览</span>
            <div class="header-buttons">
              <el-button type="primary" size="small" @click="expandAll">
                <el-icon><Expand /></el-icon>
                展开全部
              </el-button>
              <el-button type="primary" size="small" @click="collapseAll">
                <el-icon><Fold /></el-icon>
                折叠全部
              </el-button>
              <el-button type="success" size="small" @click="exportToExcel">
                <el-icon><Download /></el-icon>
                导出Excel
              </el-button>
            </div>
          </div>

          <!-- 概览表格 -->
          <el-table 
            ref="overviewTableRef"
            :data="queryResults" 
            stripe 
            style="width: 100%"
            class="overview-table"
          >
            <el-table-column type="expand">
              <template #default="{ row }">
                <div class="expanded-content">
                  <div v-if="row.error" class="error-info">
                    <el-alert
                      :title="`查询失败: ${row.error}`"
                      type="error"
                      :closable="false"
                      show-icon
                    />
                  </div>
                  
                  <!-- RAM用户详细表格 -->
                  <el-table 
                    v-if="row.users && row.users.length > 0"
                    :data="row.users" 
                    stripe 
                    border
                    style="width: 100%; margin-top: 10px;"
                    class="detail-table no-border-table"
                  >
                    <el-table-column prop="user_name" label="用户名" min-width="150">
                      <template #header>
                        <div class="column-header" @mouseenter="hoverColumn = 'user_name'" @mouseleave="hoverColumn = ''">
                          <span>用户名</span>
                          <el-icon 
                            v-show="hoverColumn === 'user_name'" 
                            class="copy-icon" 
                            @click.stop="copyColumn(row.users, 'user_name')"
                          >
                            <DocumentCopy />
                          </el-icon>
                        </div>
                      </template>
                      <template #default="{ row: userRow, index }">
                        <div 
                          class="cell-content" 
                          @mouseenter="hoverCell = `${index}-user_name`" 
                          @mouseleave="hoverCell = ''"
                        >
                          <span>{{ userRow.user_name }}</span>
                          <el-icon 
                            v-show="hoverCell === `${index}-user_name`" 
                            class="copy-icon cell-copy" 
                            @click.stop="copyCell(userRow.user_name)"
                          >
                            <DocumentCopy />
                          </el-icon>
                        </div>
                      </template>
                    </el-table-column>

                    <el-table-column prop="user_id" label="用户ID" min-width="200">
                      <template #header>
                        <div class="column-header" @mouseenter="hoverColumn = 'user_id'" @mouseleave="hoverColumn = ''">
                          <span>用户ID</span>
                          <el-icon 
                            v-show="hoverColumn === 'user_id'" 
                            class="copy-icon" 
                            @click.stop="copyColumn(row.users, 'user_id')"
                          >
                            <DocumentCopy />
                          </el-icon>
                        </div>
                      </template>
                      <template #default="{ row: userRow, index }">
                        <div 
                          class="cell-content" 
                          @mouseenter="hoverCell = `${index}-user_id`" 
                          @mouseleave="hoverCell = ''"
                        >
                          <span>{{ userRow.user_id }}</span>
                          <el-icon 
                            v-show="hoverCell === `${index}-user_id`" 
                            class="copy-icon cell-copy" 
                            @click.stop="copyCell(userRow.user_id)"
                          >
                            <DocumentCopy />
                          </el-icon>
                        </div>
                      </template>
                    </el-table-column>

                    <el-table-column prop="display_name" label="显示名" min-width="120">
                      <template #header>
                        <div class="column-header" @mouseenter="hoverColumn = 'display_name'" @mouseleave="hoverColumn = ''">
                          <span>显示名</span>
                          <el-icon 
                            v-show="hoverColumn === 'display_name'" 
                            class="copy-icon" 
                            @click.stop="copyColumn(row.users, 'display_name')"
                          >
                            <DocumentCopy />
                          </el-icon>
                        </div>
                      </template>
                      <template #default="{ row: userRow, index }">
                        <div 
                          class="cell-content" 
                          @mouseenter="hoverCell = `${index}-display_name`" 
                          @mouseleave="hoverCell = ''"
                        >
                          <span>{{ userRow.display_name }}</span>
                          <el-icon 
                            v-show="hoverCell === `${index}-display_name` && userRow.display_name" 
                            class="copy-icon cell-copy" 
                            @click.stop="copyCell(userRow.display_name)"
                          >
                            <DocumentCopy />
                          </el-icon>
                        </div>
                      </template>
                    </el-table-column>

                    <el-table-column prop="description" label="备注" min-width="150" show-overflow-tooltip>
                      <template #header>
                        <div class="column-header" @mouseenter="hoverColumn = 'description'" @mouseleave="hoverColumn = ''">
                          <span>备注</span>
                          <el-icon 
                            v-show="hoverColumn === 'description'" 
                            class="copy-icon" 
                            @click.stop="copyColumn(row.users, 'description')"
                          >
                            <DocumentCopy />
                          </el-icon>
                        </div>
                      </template>
                      <template #default="{ row: userRow, index }">
                        <div 
                          class="cell-content" 
                          @mouseenter="hoverCell = `${index}-description`" 
                          @mouseleave="hoverCell = ''"
                        >
                          <span>{{ userRow.description }}</span>
                          <el-icon 
                            v-show="hoverCell === `${index}-description` && userRow.description" 
                            class="copy-icon cell-copy" 
                            @click.stop="copyCell(userRow.description)"
                          >
                            <DocumentCopy />
                          </el-icon>
                        </div>
                      </template>
                    </el-table-column>

                    <el-table-column prop="email" label="邮箱" min-width="180">
                      <template #header>
                        <div class="column-header" @mouseenter="hoverColumn = 'email'" @mouseleave="hoverColumn = ''">
                          <span>邮箱</span>
                          <el-icon 
                            v-show="hoverColumn === 'email'" 
                            class="copy-icon" 
                            @click.stop="copyColumn(row.users, 'email')"
                          >
                            <DocumentCopy />
                          </el-icon>
                        </div>
                      </template>
                      <template #default="{ row: userRow, index }">
                        <div 
                          class="cell-content" 
                          @mouseenter="hoverCell = `${index}-email`" 
                          @mouseleave="hoverCell = ''"
                        >
                          <span>{{ userRow.email }}</span>
                          <el-icon 
                            v-show="hoverCell === `${index}-email` && userRow.email" 
                            class="copy-icon cell-copy" 
                            @click.stop="copyCell(userRow.email)"
                          >
                            <DocumentCopy />
                          </el-icon>
                        </div>
                      </template>
                    </el-table-column>

                    <el-table-column prop="mobile_phone" label="手机号" min-width="130">
                      <template #header>
                        <div class="column-header" @mouseenter="hoverColumn = 'mobile_phone'" @mouseleave="hoverColumn = ''">
                          <span>手机号</span>
                          <el-icon 
                            v-show="hoverColumn === 'mobile_phone'" 
                            class="copy-icon" 
                            @click.stop="copyColumn(row.users, 'mobile_phone')"
                          >
                            <DocumentCopy />
                          </el-icon>
                        </div>
                      </template>
                      <template #default="{ row: userRow, index }">
                        <div 
                          class="cell-content" 
                          @mouseenter="hoverCell = `${index}-mobile_phone`" 
                          @mouseleave="hoverCell = ''"
                        >
                          <span>{{ userRow.mobile_phone }}</span>
                          <el-icon 
                            v-show="hoverCell === `${index}-mobile_phone` && userRow.mobile_phone" 
                            class="copy-icon cell-copy" 
                            @click.stop="copyCell(userRow.mobile_phone)"
                          >
                            <DocumentCopy />
                          </el-icon>
                        </div>
                      </template>
                    </el-table-column>

                    <el-table-column prop="last_login_date" label="最后登录" min-width="180">
                      <template #default="scope">
                        {{ formatDateTime(scope.row.last_login_date) }}
                      </template>
                    </el-table-column>
                  </el-table>

                  <el-empty 
                    v-else-if="!row.error" 
                    description="该账号下没有RAM用户" 
                    :image-size="100"
                  />
                </div>
              </template>
            </el-table-column>

            <el-table-column prop="cn_name" label="账号中文名" min-width="200" />
            <el-table-column prop="en_name" label="账号英文名" min-width="200" />
            <el-table-column label="RAM用户数量" min-width="120" align="center">
              <template #default="{ row }">
                <el-tag 
                  :type="row.users && row.users.length > 0 ? 'success' : 'info'"
                  size="large"
                >
                  {{ row.users ? row.users.length : 0 }} 个
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="状态" min-width="120" align="center">
              <template #default="{ row }">
                <el-tag 
                  v-if="row.error" 
                  type="danger" 
                  size="large"
                >
                  查询失败
                </el-tag>
                <el-tag 
                  v-else-if="row.users && row.users.length > 0" 
                  type="success" 
                  size="large"
                >
                  有数据
                </el-tag>
                <el-tag 
                  v-else 
                  type="warning" 
                  size="large"
                >
                  无数据
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
        </div>

        <el-empty v-if="hasQueried && queryResults.length === 0" description="未查询到数据" />
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Download, DocumentCopy, Expand, Fold } from '@element-plus/icons-vue'
import ramUserApi from '../services/ramUserApi'
import cloudAccountApi from '../services/cloudAccountApi'
import * as XLSX from 'xlsx'

// 响应式数据
const loading = ref(false)
const hasQueried = ref(false)
const queryResults = ref([])
const overviewTableRef = ref(null)
const hoverColumn = ref('')
const hoverCell = ref('')
const accountsLoading = ref(false)
const accountList = ref([])

// 查询表单
const queryForm = ref({
  selectionMode: 'account', // 'account' 或 'provider'
  selectedProvider: [], // 云厂商选择（支持多选）
  selectedAccounts: [],
  user_names_text: ''
})

// 最大用户名数量限制
const MAX_USER_NAMES = 30

// 计算云厂商下的账号数量
const providerAccountCount = computed(() => {
  if (!queryForm.value.selectedProvider || queryForm.value.selectedProvider.length === 0 || accountList.value.length === 0) return 0
  const providers = queryForm.value.selectedProvider
  const count = providers.reduce((total, provider) => {
    return total + accountList.value.filter(account => account.cloud_provider === provider).length
  }, 0)
  return count
})

// 计算用户名数量
const userNameCount = computed(() => {
  if (!queryForm.value.user_names_text.trim()) return 0
  const names = queryForm.value.user_names_text
    .split(/[,\n]/)
    .map(name => name.trim())
    .filter(name => name)
  return names.length
})

// 是否超过最大限制
const isUserNamesExceeded = computed(() => {
  return userNameCount.value > MAX_USER_NAMES
})

// 选择模式切换
const handleSelectionModeChange = () => {
  queryForm.value.selectedAccounts = []
  queryForm.value.selectedProvider = ''
  if (queryForm.value.selectionMode === 'account' && accountList.value.length > 0) {
    // 切到按账号选，默认全选
    queryForm.value.selectedAccounts = accountList.value.map(item => item.id)
  }
}

// 云厂商选择变化
const handleProviderChange = (providers) => {
  console.log('providers', providers)
  if (providers && providers.length > 0 && accountList.value.length > 0) {
    // 选择多个云厂商时，合并所有账号
    const providerAccounts = []
    providers.forEach(provider => {
      const accounts = accountList.value
        .filter(account => account.cloud_provider === provider)
        .map(account => account.id)
      providerAccounts.push(...accounts)
    })
    // 去重
    queryForm.value.selectedAccounts = [...new Set(providerAccounts)]
  } else {
    queryForm.value.selectedAccounts = []
  }
}

// 获取账号列表
const fetchAccounts = async (query) => {
  accountsLoading.value = true
  try {
    const params = {
      page: 1,
      per_page: 100,
      ...(query ? { en_name: query } : {})
    }
    const response = await cloudAccountApi.getCloudAccounts(params)
    if (response.code === 'success' && response.data && response.data.items) {
      accountList.value = response.data.items
      queryForm.value.selectedProvider = ['aliyun']
      // 按账号选默认全选所有账号（必须放在最后，避免 handleProviderChange 覆盖）
      if (queryForm.value.selectionMode === 'account') {
        queryForm.value.selectedAccounts = accountList.value.map(item => item.id)
      } else {
        handleProviderChange(['aliyun'])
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

// 选择框显示时刷新数据
const handleSelectVisibleChange = async (visible) => {
  if (visible && accountList.value.length === 0) {
    await fetchAccounts('')
  }
}

// 解析用户名列表
const parseUserNames = () => {
  if (!queryForm.value.user_names_text.trim()) return []
  return queryForm.value.user_names_text
    .split(/[,\n，\s]/)
    .map(name => name.trim())
    .filter(name => name)
}

// 查询
const handleQuery = async () => {
  const accountIds = queryForm.value.selectedAccounts
  
  if (accountIds.length === 0) {
    ElMessage.warning('请至少选择一个云账号')
    return
  }

  loading.value = true
  hasQueried.value = true

  try {
    const requestData = {
      account_ids: accountIds,
      user_names: parseUserNames()
    }

    const response = await ramUserApi.batchQueryRamUsers(requestData)
    
    if (response.code === 'success') {
      queryResults.value = response.data || []
      
      // 统计查询结果
      const totalUsers = queryResults.value.reduce((sum, result) => {
        return sum + (result.users ? result.users.length : 0)
      }, 0)
      
      const errorCount = queryResults.value.filter(r => r.error).length
      
      if (totalUsers > 0) {
        ElMessage.success(`查询成功，共 ${totalUsers} 个RAM用户${errorCount > 0 ? `，${errorCount} 个账号查询失败` : ''}`)
      } else {
        ElMessage.info('未查询到RAM用户')
      }
    } else {
      ElMessage.error(response.message || '查询失败')
      queryResults.value = []
    }
  } catch (error) {
    console.error('查询失败:', error)
    ElMessage.error(error.response?.data?.message || '查询失败')
    queryResults.value = []
  } finally {
    loading.value = false
  }
}

// 清空
const handleClear = () => {
  queryForm.value.selectionMode = 'account'
  queryForm.value.selectedProvider = []
  queryForm.value.selectedAccounts = []
  queryForm.value.user_names_text = ''
  queryResults.value = []
  hasQueried.value = false
}

// 格式化日期时间
const formatDateTime = (dateStr) => {
  if (!dateStr) return '-'
  try {
    const date = new Date(dateStr)
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    const hours = String(date.getHours()).padStart(2, '0')
    const minutes = String(date.getMinutes()).padStart(2, '0')
    const seconds = String(date.getSeconds()).padStart(2, '0')
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
  } catch {
    return dateStr
  }
}

// 复制列
const copyColumn = async (data, columnKey) => {
  const values = data
    .map(item => item[columnKey])
    .filter(value => value)
    .join('\n')
  
  if (!values) {
    ElMessage.warning('该列没有可复制的数据')
    return
  }
  
  try {
    await navigator.clipboard.writeText(values)
    ElMessage.success('复制成功')
  } catch (err) {
    const textarea = document.createElement('textarea')
    textarea.value = values
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
    ElMessage.success('复制成功')
  }
}

// 复制单元格
const copyCell = async (value) => {
  if (!value) {
    ElMessage.warning('没有可复制的数据')
    return
  }
  
  try {
    await navigator.clipboard.writeText(value)
    ElMessage.success('复制成功')
  } catch (err) {
    const textarea = document.createElement('textarea')
    textarea.value = value
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
    ElMessage.success('复制成功')
  }
}

// 展开全部
const expandAll = () => {
  if (overviewTableRef.value) {
    queryResults.value.forEach((_, index) => {
      overviewTableRef.value.toggleRowExpansion(queryResults.value[index], true)
    })
  }
}

// 折叠全部
const collapseAll = () => {
  if (overviewTableRef.value) {
    queryResults.value.forEach((_, index) => {
      overviewTableRef.value.toggleRowExpansion(queryResults.value[index], false)
    })
  }
}

// 导出Excel
const exportToExcel = () => {
  if (queryResults.value.length === 0) {
    ElMessage.warning('没有数据可以导出')
    return
  }

  const exportData = []
  let rowIndex = 1

  queryResults.value.forEach(result => {
    // 字段名是 users，不是 ram_users
    if (result.users && result.users.length > 0) {
      result.users.forEach(user => {
        exportData.push({
          '序号': rowIndex++,
          '账号名': result.cn_name || '',
          '账号英文名': result.en_name || '',
          '云厂商': result.cloud_provider || '',
          '用户名': user.user_name || '',
          '用户ID': user.user_id || '',
          '显示名': user.display_name || '',
          '备注': user.description || '',
          '邮箱': user.email || '',
          '手机号': user.phone_number || '',
          '最后登录时间': formatDateTime(user.last_login_date),
        })
      })
    }
  })

  if (exportData.length === 0) {
    ElMessage.warning('没有可导出的数据')
    return
  }

  const worksheet = XLSX.utils.json_to_sheet(exportData)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'RAM用户查询结果')

  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  const hours = String(now.getHours()).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')
  const fileName = `ram_users_${year}${month}${day}${hours}${minutes}.xlsx`
  
  XLSX.writeFile(workbook, fileName)
  ElMessage.success('导出成功')
}

// 初始化加载账号列表
onMounted(() => {
  fetchAccounts('')
  if (queryForm.value.selectionMode === 'account' && accountList.value.length > 0) {
    // 切到按账号选，默认全选
    queryForm.value.selectedAccounts = accountList.value.map(item => item.id)
  }
})
</script>

<style scoped>
.ram-user-query-container {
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
  font-size: 18px;
  font-weight: bold;
}

.card-content {
  padding: 10px;
}

.search-card {
  margin-bottom: 20px;
}

.input-tip {
  font-size: 12px;
  color: #909399;
  margin-top: 8px;
}

.input-tip.error {
  color: #f56c6c;
  font-weight: bold;
}

.error-text {
  color: #f56c6c;
  font-weight: bold;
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

.header-buttons {
  display: flex;
  gap: 8px;
}

.account-result {
  margin-bottom: 30px;
  padding: 20px;
  background-color: #f9fafc;
  border-radius: 4px;
}

.account-header {
  margin-bottom: 15px;
}

.account-info {
  margin-bottom: 10px;
}

.error-info {
  margin-top: 10px;
}

/* 复制按钮样式 */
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
  vertical-align: middle !important;
  margin: 0 !important;
}

.column-header .copy-icon {
  opacity: 0;
  visibility: hidden;
  transition: all 0.2s ease;
}

.column-header:hover .copy-icon {
  opacity: 1;
  visibility: visible;
}

.cell-content {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  position: relative;
}

.cell-content .cell-copy {
  opacity: 0;
  visibility: hidden;
  transition: all 0.2s ease;
  flex-shrink: 0;
  font-size: 12px;
}

.cell-content:hover .cell-copy {
  opacity: 1;
  visibility: visible;
}

.copy-icon:hover {
  color: #409eff;
  transform: scale(1.2);
}
/* 概览表格样式 */
.overview-table {
  background-color: #fff;
  border-radius: 4px;
}

.expanded-content {
  padding: 0 20px 20px 20px;
}

.detail-table {
  margin-top: 0;
}

:deep(.detail-table.no-border-table) {
  border: none !important;
}

:deep(.detail-table.no-border-table .el-table__inner-wrapper::before),
:deep(.detail-table.no-border-table .el-table__inner-wrapper::after) {
  display: none !important;
}

:deep(.detail-table.no-border-table .el-table__border-left-patch),
:deep(.detail-table.no-border-table .el-table__border-right-patch) {
  display: none !important;
}

:deep(.detail-table.no-border-table.el-table--border .el-table__body-wrapper .el-table__cell) {
  border-right: none !important;
  border-bottom: none !important;
}

:deep(.detail-table.no-border-table.el-table--border .el-table__header-wrapper .el-table__cell) {
  border-right: none !important;
  border-bottom: none !important;
}

:deep(.detail-table.no-border-table.el-table--border .el-table__header-wrapper:hover .el-table__cell) {
  border-right: 1px solid #ebeef5 !important;
}

:deep(.detail-table.no-border-table.el-table--border .el-table__header-wrapper:hover .el-table__cell:last-child) {
  border-right: none !important;
}
</style>
