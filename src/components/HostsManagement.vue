<template>
  <div class="hosts-management-container">
    <el-card class="box-card">
      <!-- 页面标题已由导航栏承载，注释卡片头部
      <template #header>
        <div class="card-header">
          <span>Hosts管理</span>
        </div>
      </template>
      -->
      <div class="card-content">
        <div id="hostsManage" class="form-area">
          <el-card shadow="hover" class="mb-4 query-card">
            <div class="form-container">
              <!-- 左侧栏：占50% -->
              <div class="left-section">
                <el-form id="hostsForm" label-width="80px" class="hosts-form-container">
                  <!-- 查询配置部分 - 左右两列布局 -->
                  <el-row :gutter="16">
                    <!-- 左侧列：输入框 -->
                    <el-col :span="12">
                      <!-- 远程主机选择 -->
                      <el-form-item label="远程主机">
                        <el-select v-model="selectedHostId" placeholder="请选择远程主机" style="width: 100%;"
                          :loading="loading.hosts" filterable clearable @change="handleHostChange">
                          <el-option v-for="host in remoteHosts" :key="host.id" :label="host.remark" :value="host.id">
                            <span v-if="host.remark">{{ host.remark }} | </span>
                            <span class="text-xs text-gray-500">{{ host.host }} </span>
                          </el-option>
                        </el-select>
                      </el-form-item>
                      <!-- 主机管理按钮 -->
                      <div style="margin-top: 10px; display: flex; gap: 10px;">
                        <el-button type="primary" @click="showHostDialog('add')">
                          添加主机
                        </el-button>
                        <el-button type="warning" @click="showHostDialog('edit')" :disabled="!selectedHost">
                          修改主机
                        </el-button>
                        <el-button type="danger" @click="handleDeleteHost" :disabled="!selectedHost">
                          删除主机
                        </el-button>
                        <el-button type="primary" @click="queryConfig" :loading="loading.query">
                          查询配置
                        </el-button>
                      </div>
                    </el-col>
                    <!-- 右侧列：按钮 -->
                    <!-- <el-col :span="12" class="button-column">
                      <el-form-item>
                        <el-button 
                          type="primary" 
                          @click="queryConfig" 
                          :loading="loading.query"
                        >
                          查询配置
                        </el-button>
                      </el-form-item>
                    </el-col> -->
                  </el-row>
                </el-form>
              </div>

              <!-- 右侧栏：占50% -->
              <div class="right-section">
                <el-form label-width="80px" class="hosts-form-container">
                  <!-- 右侧内部两列布局 -->
                  <el-row :gutter="16">
                    <!-- 第一列：配置内容 -->
                    <el-col :span="12" class="right-col config-col">
                      <el-form-item prop="configData" label="配置内容">
                        <el-input type="textarea" v-model="configData"
                          :placeholder="placeholderText"
                          :rows="4" :show-word-limit="true"
                          maxlength="5000" style="width: 100%;" resize="vertical" required />
                        <div class="input-tip">
                          每行一个，格式：IP地址 主机名。当前: {{ configLineCount }} 行
                        </div>
                      </el-form-item>
                    </el-col>

                    <!-- 第二列：基础域名和操作按钮 -->
                    <el-col :span="12" class="right-col controls-col">
                      <el-form-item>
                        <el-button type="info" @click="drawerVisible = true">
                          匹配查询
                        </el-button>
                      </el-form-item>
                      <!-- 基础域名 -->
                      <!-- <el-form-item style="margin-bottom: 16px;">
                        <el-input 
                          v-model="baseDomain" 
                          placeholder="基础域名（如：example.com）"
                          style="width: 100%;"
                          clearable
                        />
                      </el-form-item> -->

                      <!-- 操作按钮 -->
                      <div class="button-group vertical-buttons">
                        <el-form-item>
                          <el-button type="success" @click="submitConfig" :loading="loading.submit"
                            style="width: 100%; margin-bottom: 8px;">
                            添加配置
                          </el-button>
                        </el-form-item>
                      </div>
                    </el-col>
                  </el-row>
                </el-form>
              </div>
            </div>
          </el-card>

          <!-- 匹配查询抽屉 -->
          <el-drawer v-model="drawerVisible" title="匹配查询配置" size="30%" direction="rtl">
            <el-form :model="matchQueryForm" label-width="100px" style="max-width: 500px;">
              <el-form-item label="远程主机" required>
                <el-select v-model="selectedHostId" placeholder="请选择远程主机" style="width: 250px;" :loading="loading.hosts"
                  filterable clearable @change="handleHostChange">
                  <el-option v-for="host in remoteHosts" :key="host.id" :label="host.remark" :value="host.id">
                    <span v-if="host.remark">{{ host.remark }} | </span>
                    <span class="text-xs text-gray-500">{{ host.host }}</span>
                  </el-option>
                </el-select>
              </el-form-item>
              <el-form-item label="基础域名">
                <el-input v-model="baseDomain" placeholder="如: example.com" style="width: 250px;" clearable />
              </el-form-item>
              <el-form-item label="IP列表">
                <el-input type="textarea" v-model="batchQueryForm.ip_list" placeholder="请输入多个IP地址，用逗号或换行分隔"
                  style="width: 250px; min-height: 80px;" autocomplete="off" resize="vertical" clearable />
              </el-form-item>
              <el-form-item label="主机名列表">
                <el-input type="textarea" v-model="batchQueryForm.hostname_list" placeholder="请输入多个主机名，用逗号或换行分隔"
                  style="width: 250px; min-height: 80px;" autocomplete="off" resize="vertical" clearable />
              </el-form-item>
              <el-form-item label="模糊匹配">
                <el-switch v-model="batchQueryForm.fuzzy" active-text="启用" inactive-text="禁用" />
              </el-form-item>
              <el-form-item label="分页配置">
                <div style="display: flex; gap: 10px;">
                  <el-input-number v-model="batchQueryForm.page" :min="1" style="width: 120px;" placeholder="页码" />
                  <el-input-number v-model="batchQueryForm.page_size" :min="1" :max="500" style="width: 120px;"
                    placeholder="每页条数" />
                </div>
              </el-form-item>
              <el-form-item>
                <el-button type="primary" @click="applyBatchQuery">批量查询</el-button>
                <el-button @click="resetBatchQuery">重置</el-button>
              </el-form-item>
            </el-form>
          </el-drawer>

          <!-- 主机列表展示区域 -->
          <div v-if="hostRecords.length > 0" class="records-container">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
              <el-divider>主机列表</el-divider>
              <div style="display: flex; gap: 8px;">
                <el-button type="danger" @click="handleBatchDelete" :disabled="selectedRows.length === 0"
                  icon="el-icon-delete">
                  批量删除
                </el-button>
                <el-button type="primary" @click="exportToExcel" icon="el-icon-download">
                  导出Excel
                </el-button>
              </div>
            </div>
            <el-table :data="hostRecords" style="width: 100%" :fit="true" empty-text="暂无数据"
              @selection-change="handleSelectionChange">
              <el-table-column type="selection" width="55" />
              <el-table-column prop="ip" label="IP地址" min-width="200">
                <template #header>
                  <div class="column-header" @mouseenter="hoverColumn = 'ip'" @mouseleave="hoverColumn = ''">
                    <span>IP地址</span>
                    <el-icon 
                      v-show="hoverColumn === 'ip'" 
                      class="copy-icon" 
                      @click="copyColumn('ip')"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </template>
                <template #default="{ row, $index }">
                  <div 
                    class="cell-content" 
                    @mouseenter="hoverCell = `${$index}-ip`" 
                    @mouseleave="hoverCell = ''"
                  >
                    <span>{{ row.ip }}</span>
                    <el-icon 
                      v-show="hoverCell === `${$index}-ip`" 
                      class="copy-icon cell-copy" 
                      @click="copyCell(row.ip)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </template>
              </el-table-column>
              <el-table-column prop="domain" label="域名" min-width="200">
                <template #header>
                  <div class="column-header" @mouseenter="hoverColumn = 'domain'" @mouseleave="hoverColumn = ''">
                    <span>域名</span>
                    <el-icon 
                      v-show="hoverColumn === 'domain'" 
                      class="copy-icon" 
                      @click="copyColumn('domain')"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </template>
                <template #default="{ row, $index }">
                  <div 
                    class="cell-content" 
                    @mouseenter="hoverCell = `${$index}-domain`" 
                    @mouseleave="hoverCell = ''"
                  >
                    <span>{{ row.domain }}</span>
                    <el-icon 
                      v-show="hoverCell === `${$index}-domain`" 
                      class="copy-icon cell-copy" 
                      @click="copyCell(row.domain)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </template>
              </el-table-column>
              <el-table-column prop="hostname" label="主机名" min-width="150">
                <template #header>
                  <div class="column-header" @mouseenter="hoverColumn = 'hostname'" @mouseleave="hoverColumn = ''">
                    <span>主机名</span>
                    <el-icon 
                      v-show="hoverColumn === 'hostname'" 
                      class="copy-icon" 
                      @click="copyColumn('hostname')"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </template>
                <template #default="{ row, $index }">
                  <div 
                    class="cell-content" 
                    @mouseenter="hoverCell = `${$index}-hostname`" 
                    @mouseleave="hoverCell = ''"
                  >
                    <span>{{ row.hostname }}</span>
                    <el-icon 
                      v-show="hoverCell === `${$index}-hostname`" 
                      class="copy-icon cell-copy" 
                      @click="copyCell(row.hostname)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </template>
              </el-table-column>
              <el-table-column label="操作" width="120">
                <template #default="scope">
                  <el-button type="danger" size="small" @click="handleDeleteRecord(scope.row)">删除</el-button>
                </template>
              </el-table-column>
            </el-table>

            <!-- 分页信息 -->
            <div class="pagination" style="margin-top: 20px; text-align: right;">
              <el-pagination v-model:current-page="page" v-model:page-size="pageSize" :page-sizes="[10, 20, 50, 100]"
                :total="pagination.total" layout="total, sizes, prev, pager, next, jumper"
                @size-change="handleSizeChange" @current-change="handleCurrentChange" />
            </div>
          </div>

          <!-- 结果展示区域 -->
          <div v-if="resultData" class="result-container mt-4">
            <el-divider>操作结果</el-divider>
            <el-input type="textarea" :model-value="resultData" :rows="6" readonly class="w-full" />
          </div>
        </div>
      </div>
    </el-card>
    <!-- 主机管理对话框 -->
    <el-dialog v-model="hostDialogVisible" :title="hostDialogMode === 'add' ? '添加远程主机' : '修改远程主机'" width="500px"
      :before-close="() => hostDialogVisible = false" center>
      <el-form ref="hostFormRef" :model="hostForm" :rules="hostFormRules" label-width="100px">
        <el-form-item label="主机地址" prop="host">
          <el-input v-model="hostForm.host" placeholder="请输入主机地址" />
        </el-form-item>

        <el-form-item label="端口号" prop="port">
          <el-input-number v-model="hostForm.port" :min="1" :max="65535" placeholder="请输入端口号" style="width: 100%" />
        </el-form-item>

        <el-form-item label="用户名" prop="username">
          <el-input v-model="hostForm.username" placeholder="请输入用户名" />
        </el-form-item>

        <el-form-item label="认证方式" prop="auth_type">
          <el-select v-model="hostForm.auth_type" placeholder="请选择认证方式">
            <el-option label="密码" value="password" />
            <el-option label="密钥" value="key" />
          </el-select>
        </el-form-item>

        <el-form-item label="密码" prop="password">
          <el-input v-model="hostForm.password" placeholder="请输入密码" type="password" show-password />
        </el-form-item>

        <el-form-item label="备注信息">
          <el-input v-model="hostForm.remark" placeholder="请输入备注信息" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>

      <template #footer>
        <span class="dialog-footer">
          <el-button @click="hostDialogVisible = false">取消</el-button>
          <el-button type="primary" @click="handleHostSubmit" :loading="loading.dialog">
            {{ hostDialogMode === 'add' ? '添加' : '修改' }}
          </el-button>
        </span>
      </template>
    </el-dialog>

    <el-dialog v-model="submitDialogVisible" title="选择主机" width="300px" center>
      <el-select v-model="submitHostIds" multiple placeholder="请选择主机">
        <el-option v-for="host in submitHosts" :key="host.id" :label="host.remark" :value="host.id" />
      </el-select>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="submitDialogVisible = false">取消</el-button>
          <el-button type="primary" @click="submitDialogVisible = false" :loading="submitLoading">
            确认提交
          </el-button>
        </span>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { DocumentCopy } from '@element-plus/icons-vue'

import hostsApi from '../services/hostsApi'
import * as XLSX from 'xlsx'

// 表单数据
const hostaddr = ref('')
const password = ref('')
const configData = ref('')
// 基础域名不预设固定值：留空表示 hostname 即完整域名，需要时在「匹配查询」里填写
const baseDomain = ref('')
const resultData = ref('')
const hostRecords = ref([])

// 解析域名和主机名：域名是完整hostname，主机名是去掉基础域名后的部分
const parseDomainHostname = (fullHostname) => {
  const domain = fullHostname || ''
  let hostname = ''
  if (domain && baseDomain.value && domain.endsWith('.' + baseDomain.value)) {
    hostname = domain.slice(0, -(baseDomain.value.length + 1))
  } else if (domain) {
    // 未配置基础域名时取第一段作为主机名，避免主机名列整列为空
    hostname = domain.split('.')[0]
  }
  return { domain, hostname }
}
const pagination = ref({
  page: 1,
  pageSize: 50,
  total: 0,
  totalPages: 1
})

// 远程主机列表
const remoteHosts = ref([])
const selectedHost = ref(null)
const selectedHostId = ref(null) // 用于v-model绑定的主机ID
const submitDialogVisible = ref(false) // 提交确认对话框可见性
const submitLoading = ref(false) // 提交确认对话框加载状态
const submitHosts = ref([])
const submitHostIds = ref([])
const placeholderText = ref('IP地址 主机名\n203.0.113.10 host001\n主机名会自动带上基础域名，若要替换基础域名请点击匹配查询中配置')


// 抽屉相关
const drawerVisible = ref(false)
const exporting = ref(false)

// 复制功能相关
const hoverColumn = ref('')
const hoverCell = ref('')

// 匹配查询表单数据
const matchQueryForm = reactive({
  hostaddr: '',
  password: '',
  ip: '',
  hostname: '',
  base_domain: '',
  fuzzy: false,
  page: 1,
  page_size: 50
})

// 批量查询表单数据
const batchQueryForm = reactive({
  ip_list: '',
  hostname_list: '',
  fuzzy: false,
  page: 1,
  page_size: 20
})

// 分页参数
const page = ref(1)
const pageSize = ref(50)

// 计算配置内容行数
const configLineCount = computed(() => {
  if (!configData.value.trim()) return 0
  return configData.value.split('\n').filter(line => line.trim()).length
})

// 加载状态
const loading = reactive({
  query: false,
  submit: false,
  hosts: false,
  dialog: false
})

// 表格选择相关
const selectedRows = ref([])

// 选择变化处理
const handleSelectionChange = (selection) => {
  selectedRows.value = selection
}

// 批量删除
const handleBatchDelete = async () => {
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请选择要删除的主机记录')
    return
  }

  try {
    await ElMessageBox.confirm(
      `确定要删除选中的 ${selectedRows.value.length} 条主机记录吗？`,
      '确认批量删除',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )

    if (!selectedHostId.value) {
      ElMessage.warning('请先选择远程主机')
      return
    }

    loading.submit = true

    // 构建删除数据，按照API要求的格式
    const rawData = selectedRows.value
      .map(record => `${record.ip} ${record.domain}\n`)
      .join('')

    const data = {
      host_id: selectedHostId.value,
      raw_data: rawData,
      base_domain: ""
    }

    const response = await hostsApi.bulkDeleteHosts(data)

    if (response.code === 'success') {
      ElMessage.success(`成功删除 ${selectedRows.value.length} 条主机记录`)
      
      // 清空选择
      selectedRows.value = []
      // 重新查询数据
      if (batchQueryForm.ip_list.trim() || batchQueryForm.hostname_list.trim()) {
        await applyBatchQuery()
      } else {
        await queryConfig()
      }
    } else {
      ElMessage.error('批量删除失败: ' + (response.message || '未知错误'))
    }
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error('批量删除失败: ' + (error.response?.data?.message || error.message))
    }
  } finally {
    loading.submit = false
  }
}

// 远程主机管理对话框
const hostDialogVisible = ref(false)
const hostDialogMode = ref('add') // 'add' 或 'edit'
const hostFormRef = ref(null)
const hostForm = reactive({
  host: '',
  port: 22,
  username: 'root',
  auth_type: 'password',
  password: '',
  remark: ''
})

// 表单验证规则
const hostFormRules = {
  host: [
    { required: true, message: '请输入主机地址', trigger: 'blur' },
    { min: 1, max: 100, message: '主机地址长度在 1 到 100 个字符', trigger: 'blur' }
  ],
  port: [
    { required: true, message: '请输入端口号', trigger: 'blur' },
    { type: 'number', min: 1, max: 65535, message: '端口号必须在 1-65535 之间', trigger: 'blur' }
  ],
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { min: 1, max: 50, message: '用户名长度在 1 到 50 个字符', trigger: 'blur' }
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 1, max: 100, message: '密码长度在 1 到 100 个字符', trigger: 'blur' }
  ]
}

// 获取所有远程主机列表
const fetchRemoteHosts = async () => {
  loading.hosts = true
  try {
    const response = await hostsApi.getRemoteHosts({
      page: 1,
      per_page: 1000 // 获取所有主机
    })

    if (response.code === 'success' && response.data?.items) {
      remoteHosts.value = response.data.items
      submitHosts.value = response.data.items

      // 如果有主机，默认选择第一个
      if (remoteHosts.value.length > 0) {
        selectedHostId.value = remoteHosts.value[0].id
        selectedHost.value = remoteHosts.value[0]
        hostaddr.value = remoteHosts.value[0].host
      }
    }
  } catch (error) {
    ElMessage.error('获取远程主机列表失败: ' + (error.response?.data?.message || error.message))
  } finally {
    loading.hosts = false
  }
}

// 主机选择变化处理
const handleHostChange = (id) => {
  const host = remoteHosts.value.find(host => host.id === id)
  page.value = 1
  if (host) {
    selectedHostId.value = host.id
    selectedHost.value = host
    hostaddr.value = host.host
    password.value = '' // 清空密码，因为不需要用户输入密码了
    queryConfig()
  }
}

// 组件初始化时获取远程主机列表
fetchRemoteHosts()

// 显示主机管理对话框
const showHostDialog = (mode, host = null) => {
  hostDialogMode.value = mode

  // 重置表单
  if (hostFormRef.value) {
    hostFormRef.value.resetFields()
  }

  // 如果是编辑模式，填充表单数据
  if (mode === 'edit' && host) {
    Object.assign(hostForm, host)
  } else if (mode === 'edit' && selectedHost.value) {
    Object.assign(hostForm, selectedHost.value)
  }

  hostDialogVisible.value = true
}

// 提交主机表单
const handleHostSubmit = async () => {
  if (!hostFormRef.value) return

  await hostFormRef.value.validate(async (valid) => {
    if (valid) {
      loading.dialog = true
      try {
        let response

        if (hostDialogMode.value === 'add') {
          // 添加主机
          response = await hostsApi.createRemoteHost(hostForm)
        } else {
          // 修改主机
          response = await hostsApi.updateRemoteHost(hostForm.id, hostForm)
        }

        if (response.code === 'success') {
          ElMessage.success(hostDialogMode.value === 'add' ? '主机添加成功' : '主机修改成功')
          hostDialogVisible.value = false
          await fetchRemoteHosts() // 重新获取主机列表
        } else {
          ElMessage.error(response.message || (hostDialogMode.value === 'add' ? '主机添加失败' : '主机修改失败'))
        }
      } catch (error) {
        ElMessage.error('操作失败: ' + (error.response?.data?.message || error.message))
      } finally {
        loading.dialog = false
      }
    }
  })
}

// 删除主机
const handleDeleteHost = async () => {
  if (!selectedHost.value) return

  try {
    await ElMessageBox.confirm(
      `确定要删除主机 ${selectedHost.value.host} 吗？`,
      '确认删除',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )

    loading.dialog = true
    const response = await hostsApi.deleteRemoteHost(selectedHost.value.id)

    if (response.code === 'success') {
      ElMessage.success('主机删除成功')
      await fetchRemoteHosts() // 重新获取主机列表
      selectedHostId.value = null
      selectedHost.value = null
      hostaddr.value = ''
    } else {
      ElMessage.error(response.message || '主机删除失败')
    }
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error('操作失败: ' + (error.response?.data?.message || error.message))
    }
  } finally {
    loading.dialog = false
  }
}

// 删除单条IP记录
const handleDeleteRecord = async (record) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除IP记录 ${record.ip} ${record.hostname} 吗？`,
      '确认删除',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )

    if (!selectedHostId.value) {
      ElMessage.warning('请先选择远程主机')
      return
    }

    loading.submit = true
    const data = {
      host_id: selectedHostId.value,
      raw_data: `${record.ip} ${record.domain}\n`,
      base_domain: ""
    }
    const response = await hostsApi.bulkDeleteHosts(data)

    if (response.code === 'success') {
      ElMessage.success('IP记录删除成功')
      if (batchQueryForm.ip_list.trim() || batchQueryForm.hostname_list.trim()) {
        await applyBatchQuery()
      } else {
        await queryConfig()
      }
    } else {
      ElMessage.error(response.message || 'IP记录删除失败')
    }
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error('操作失败: ' + (error.response?.data?.message || error.message))
    }
  } finally {
    loading.submit = false
  }
}

// 查询配置
const queryConfig = async () => {
  loading.query = true
  try {
    if (!selectedHostId.value) {
      ElMessage.warning('请选择远程主机')
      return
    }

    // 准备请求参数
    const requestData = {
      host_id: selectedHostId.value,
      page: page.value,
      page_size: pageSize.value
    }

    // 调用实际API获取hosts配置
    const response = await hostsApi.readHosts(requestData)

    // 处理API响应
    if (response.code === 'success' && response.data) {
      // 更新主机记录和分页信息
      hostRecords.value = response.data.records.map(record => {
        const { domain, hostname } = parseDomainHostname(record.hostname)
        return { ip: record.ip, domain, hostname }
      })
      pagination.value = {
        page: response.data.pagination?.page || 1,
        pageSize: response.data.pagination?.page_size || 100,
        total: response.data.pagination?.total_lines || 0,
        totalPages: response.data.pagination?.total_pages || 1
      }

      if (pagination.value.total === 0 && pagination.value.page > 1) {
        page.value = 1
        if (batchQueryForm.ip_list.trim() || batchQueryForm.hostname_list.trim()) {
          await applyBatchQuery()
        } else {
          await queryConfig()
        }
      }

      resultData.value = `成功获取 ${hostaddr.value} 的Hosts配置\n页码: ${pagination.value.page}\n总数: ${pagination.value.total} 条记录`
      ElMessage.success('配置查询成功')
    } else {
      ElMessage.warning('获取配置失败: ' + (response.message || '未知错误'))
      resultData.value = '获取配置失败: ' + (response.message || '未知错误')
      hostRecords.value = []
    }
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '查询Hosts配置失败')
    resultData.value = error.message
    hostRecords.value = []
    console.error('查询Hosts配置失败:', error)
  } finally {
    loading.query = false
  }
}

// 应用批量查询
const applyBatchQuery = async () => {
  if (!selectedHostId.value) {
    ElMessage.warning('请选择远程主机')
    return
  }

  // 验证至少提供IP列表或主机名列表之一
  if (!batchQueryForm.ip_list.trim() && !batchQueryForm.hostname_list.trim()) {
    ElMessage.warning('请至少输入IP列表或主机名列表中的一个')
    return
  }

  loading.query = true
  try {
    // 处理IP列表和主机名列表，支持逗号和换行分隔
    const processList = (input) => {
      if (!input) return null
      return input
        .split(/[\n,，]+/) // 按换行或逗号分割
        .map(item => item.trim()) // 去除前后空格
        .filter(item => item) // 过滤空字符串
    }

    // 准备请求参数
    const requestData = {
      host_id: selectedHostId.value,
      ip_list: processList(batchQueryForm.ip_list),
      hostname_list: processList(batchQueryForm.hostname_list),
      base_domain: baseDomain.value,
      fuzzy: batchQueryForm.fuzzy,
      page: batchQueryForm.page,
      page_size: batchQueryForm.page_size
    }

    // 调用批量查询API
    const response = await hostsApi.batchSearch(requestData)

    // 处理API响应
    if (response.code === 'success' && response.data) {
      // 更新主机记录和分页信息
      const matches = response.data.records
      hostRecords.value = matches.map(match => {
        const { domain, hostname } = parseDomainHostname(match.hostname)
        return { ip: match.ip, domain, hostname }
      }) || []

      const pageData = response.data.pagination
      pagination.value = {
        page: pageData.page || 1,
        pageSize: pageData.page_size || 100,
        total: pageData.total_lines || 0,
        totalPages: pageData.total_pages || 1
      }

      // 生成可编辑的hosts内容
      //configData.value = hostRecords.value.map(record => `${record.ip}\t${record.hostname}`).join('\n')

      resultData.value = `成功获取 ${hostaddr.value} 的Hosts配置\n页码: ${pagination.value.page}\n总数: ${pagination.value.total} 条记录`
      ElMessage.success('批量查询成功')

      // 关闭抽屉
      drawerVisible.value = false
    } else {
      ElMessage.warning('获取配置失败: ' + (response.message || '未知错误'))
      resultData.value = '获取配置失败: ' + (response.message || '未知错误')
      hostRecords.value = []
    }
  } catch (error) {
    let errorMsg = '批量查询失败：'
    if (error.response?.data?.message) {
      errorMsg += error.response.data.message
    } else if (error.message) {
      errorMsg += error.message
    } else {
      errorMsg += '未知错误'
    }
    ElMessage.error(errorMsg)
    console.error('批量查询失败:', error)
    resultData.value = errorMsg
    hostRecords.value = []
  } finally {
    loading.query = false
  }
}

// 重置批量查询表单
const resetBatchQuery = () => {
  Object.assign(batchQueryForm, {
    ip_list: '',
    hostname_list: '',
    fuzzy: false,
    page: 1,
    page_size: 20
  })
}

// 复制整列数据
const copyColumn = async (column) => {
  const values = hostRecords.value.map(record => record[column]).filter(value => value)
  if (!values || values.length === 0) {
    ElMessage.warning('该列没有可复制的数据')
    return
  }
  
  try {
    await navigator.clipboard.writeText(values.join('\n'))
    ElMessage.success('复制成功')
  } catch (err) {
    const textarea = document.createElement('textarea')
    textarea.value = values.join('\n')
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
    ElMessage.success('复制成功')
  }
}

// 复制单个单元格数据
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

// 分页变化处理
const handleSizeChange = async (newSize) => {
  pageSize.value = newSize
  // 重置到第一页
  page.value = 1
  // 重新查询
  if (batchQueryForm.ip_list.trim() || batchQueryForm.hostname_list.trim()) {
    await applyBatchQuery()
  } else {
    await queryConfig()
  }
}

const handleCurrentChange = async (newPage) => {
  page.value = newPage
  // 重新查询
  if (batchQueryForm.ip_list.trim() || batchQueryForm.hostname_list.trim()) {
    await applyBatchQuery()
  } else {
    await queryConfig()
  }
}

// 导出配置到Excel
const exportToExcel = async () => {
  if (!hostRecords.value || hostRecords.value.length === 0) {
    ElMessage.warning('没有数据可导出')
    return
  }

  if (selectedRows.value.length > 0) {
    ElMessageBox.confirm(
      '请选择导出范围',
      '导出配置',
      {
        confirmButtonText: '导出选择数据',
        cancelButtonText: '导出全部',
        type: 'warning',
        distinguishCancelAndClose: true,
        cancelButtonClass: 'el-button--primary'
      }
    ).then(async () => {
      // 导出当前页
      exportSelectedData()
    }).catch((action) => {
      if (action === 'cancel') {
        // 导出全部
        exportAllData()
      }
    })
    return
  }
  // 显示导出选项对话框
  ElMessageBox.confirm(
    '请选择导出范围',
    '导出配置',
    {
      confirmButtonText: '导出当前页',
      cancelButtonText: '导出全部',
      type: 'warning',
      distinguishCancelAndClose: true,
      cancelButtonClass: 'el-button--primary'
    }
  ).then(async () => {
    // 导出当前页
    exportCurrentPage()
  }).catch((action) => {
    if (action === 'cancel') {
      // 导出全部
      exportAllData()
    }
  })
}

// 导出当前页数据
const exportCurrentPage = () => {
  exporting.value = true
  try {
    // 准备导出数据
    const exportData = hostRecords.value.map(record => ({
      'IP地址': record.ip,
      '域名': record.domain,
      '主机名': record.hostname
    }))

    // 创建工作簿和工作表
    const ws = XLSX.utils.json_to_sheet(exportData)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, '主机列表')

    // 生成Excel文件并下载
    XLSX.writeFile(wb, `hosts_config_current_page_${new Date().toISOString().split('T')[0]}.xlsx`)

    ElMessage.success('当前页数据导出成功')
  } catch (error) {
    console.error('导出当前页数据失败:', error)
    ElMessage.error('导出当前页数据失败，请稍后重试')
  } finally {
    exporting.value = false
  }
}

// 导出全部数据
const exportAllData = async () => {
  exporting.value = true
  try {

    // 准备请求参数，获取全部数据
    const requestData = {
      host_id: selectedHostId.value,
      page: 1,
      page_size: pagination.value.total // 使用total获取全部数据
    }

    // 调用API获取全部数据
    const response = await hostsApi.readHosts(requestData)

    // 处理API响应
    if (response.code === 'success' && response.data) {
      // 正确处理API响应结构，主机记录数组位于response.data.lines
      // 新API返回的是lines数组，需要转换为与旧API相同的格式
      const lines = response.data.records
      const allRecords = lines.map(line => {
        const { domain, hostname } = parseDomainHostname(line.hostname || line["hostname"])
        return {
          ip: line.ip || line["ip"],
          domain,
          hostname
        }
      })

      // 准备导出数据
      const exportData = allRecords.map(record => ({
        'IP地址': record.ip,
        '域名': record.domain,
        '主机名': record.hostname
      }))

      // 创建工作簿和工作表
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, '主机列表')

      // 生成Excel文件并下载
      XLSX.writeFile(wb, `hosts_config_all_${new Date().toISOString().split('T')[0]}.xlsx`)

      ElMessage.success('全部数据导出成功')
    } else {
      ElMessage.warning('获取全部数据失败: ' + (response.message || '未知错误'))
    }
  } catch (error) {
    console.error('导出全部数据失败:', error)
    ElMessage.error('导出全部数据失败，请稍后重试')
  } finally {
    exporting.value = false
  }
}

const exportSelectedData = () => {
  exporting.value = true
  try {
    // 准备导出数据
    const exportData = selectedRows.value.map(record => ({
      'IP地址': record.ip,
      '域名': record.domain,
      '主机名': record.hostname
    }))

    // 创建工作簿和工作表
    const ws = XLSX.utils.json_to_sheet(exportData)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, '主机列表')

    // 生成Excel文件并下载
    XLSX.writeFile(wb, `hosts_config_selected_${new Date().toISOString().split('T')[0]}.xlsx`)

    ElMessage.success('选择数据导出成功')
  } catch (error) {
    console.error('导出选择数据失败:', error)
    ElMessage.error('导出选择数据失败，请稍后重试')
  } finally {
    exporting.value = false
  }
}

// 提交配置（添加功能）
const submitConfig = async () => {
  // if (!submitHostIds.value || submitHostIds.value.length === 0) {
  //   ElMessage.warning('请选择主机')
  //   return
  // }
  // if (!configData.value) {
  //   ElMessage.warning('请输入配置内容')
  //   return
  // }
  // submitLoading.value = true
  // submitHostIds.value.forEach(hostId => {
  //   console.log('hostId:', hostId)
  // })
  if (!selectedHostId.value || !configData.value) {
    ElMessage.warning('请选择远程主机或输入主机地址和密码，并完善配置内容')
    return
  }

  loading.submit = true
  try {

    // 准备请求参数
    const requestData = {
      host_id: selectedHostId.value,
      raw_data: configData.value, // 添加配置内容
      base_domain: baseDomain.value
    }

    // 调用API添加配置
    const response = await hostsApi.bulkAddHosts(requestData)

    if (response.code === 'success') {
      const results = response.data?.results || []
      const successList = results.filter(r => r.status === 'success')
      const failedList = results.filter(r => r.status === 'failed')
      
      if (failedList.length === 0) {
        // 全部成功
        resultData.value = `成功添加 ${successList.length} 条Hosts配置`
        ElMessage.success(`配置添加成功，共 ${successList.length} 条`)
        if (batchQueryForm.ip_list.trim() || batchQueryForm.hostname_list.trim()) {
          await applyBatchQuery()
        } else {
          await queryConfig()
        }
      } else if (successList.length === 0) {
        // 全部失败
        const failedDetails = failedList.map(f => `${f.hostname}(${f.ip}): ${f.reason}`).join('\n')
        resultData.value = `添加失败，共 ${failedList.length} 条\n${failedDetails}`
        ElMessage.error(`配置添加失败，共 ${failedList.length} 条`)
      } else {
        // 部分成功
        const failedDetails = failedList.map(f => `${f.hostname}(${f.ip}): ${f.reason}`).join('\n')
        resultData.value = `成功 ${successList.length} 条，失败 ${failedList.length} 条\n失败详情:\n${failedDetails}`
        ElMessage.warning(`部分添加成功：成功 ${successList.length} 条，失败 ${failedList.length} 条`)
      }
    } else {
      ElMessage.error('添加失败: ' + (response.message || '未知错误'))
      resultData.value = '添加失败: ' + (response.message || '未知错误')
    }
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '提交Hosts配置失败')
    resultData.value = error.message
    console.error('提交Hosts配置失败:', error)
  } finally {
    loading.submit = false
  }
}

</script>

<style scoped>
/* 容器样式 */
.hosts-management-container {
  padding: 8px;
  min-height: calc(100vh - 40px);
}

/* 表单容器 */
.hosts-form-container {
  width: 100%;
}

/* 主容器使用flexbox实现左右分栏 */
.form-container {
  display: flex;
  gap: 24px;
  width: 100%;
}

/* 左侧栏样式 */
.left-section {
  flex: 1;
  min-width: 0;
}

/* 右侧栏样式 */
.right-section {
  flex: 1;
  min-width: 0;
}

/* 确保左右分栏等高 */
.left-section,
.right-section {
  display: flex;
  flex-direction: column;
  height: 100%;
}

/* 调整左侧内部输入框列的边距，使整体更平衡 */
.left-section .el-col:first-child {
  padding-right: 8px;
}

.left-section .el-col:last-child {
  padding-left: 8px;
}

/* 按钮列样式优化 */
.button-column {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
}

/* 按钮组 */
.button-group {
  display: flex;
  gap: 10px;
  margin-top: 5px;
}

/* 表单行样式优化 */
.form-row {
  margin-bottom: 0;
}

/* 主卡片样式 */
.box-card {
  width: 100%;
  min-height: calc(100vh - 40px);
}

/* 卡片头部样式 */
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 16px;
  font-weight: bold;
}

.card-content {
  padding: 20px 0;
  display: flex;
  flex-direction: column;
}

:deep(.el-card__header) {
  background-color: #fafafa;
  border-bottom: 1px solid #ebeef5;
}

/* 表单行布局 */
.form-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
}

/* 查询卡片样式 */
.query-card {
  padding: 20px;
  height: auto;
  min-height: 100px;
  /* 移除flex布局，避免干扰Element Plus网格系统 */
}

/* 间距类 */
.mb-4 {
  margin-bottom: 16px;
}

.mt-2 {
  margin-top: 8px;
}

.mt-4 {
  margin-top: 16px;
}

/* 记录容器样式 */
.records-container {
  width: 100%;
}

/* 分页信息样式 */
.pagination-info {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

/* 调整表单项边距 */
.el-form-item {
  margin-bottom: 16px;
}

/* 配置内容输入框优化 */
:deep(.el-textarea__inner) {
  font-family: monospace;
  font-size: 14px;
}

/* 列头样式 */
.column-header {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  white-space: nowrap;
}

/* 复制按钮样式 */
.copy-icon {
  font-size: 14px;
  color: #909399;
  cursor: pointer;
  transition: all 0.2s ease;
  display: inline-block;
  vertical-align: middle;
  margin: 0;
}

/* 列头复制按钮 - 悬停显示 */
.column-header .copy-icon {
  opacity: 0;
  visibility: hidden;
  transition: all 0.2s ease;
}

.column-header:hover .copy-icon {
  opacity: 1;
  visibility: visible;
}

/* 单元格样式 */
.cell-content {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  position: relative;
}

/* 输入提示样式 */
.input-tip {
  font-size: 12px;
  color: #909399;
  margin-top: 8px;
}

/* 单元格复制按钮 - 悬停显示 */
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
</style>