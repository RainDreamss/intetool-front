<template>
  <div class="cloud-account-container">
    <el-card class="box-card">
      <template #header>
        <div class="card-header">
          <!-- <span>云账号管理</span> -->
          <el-button type="primary" @click="handleAdd" v-if="isAdmin">
            <el-icon><Plus /></el-icon>
            新增云账号
          </el-button>
        </div>
      </template>

      <!-- 搜索和筛选区 -->
      <div class="search-bar">
        <el-form :inline="true" :model="searchForm">
          <el-form-item label="英文名">
            <el-input 
              v-model="searchForm.en_name" 
              placeholder="请输入英文名" 
              clearable
              @keyup.enter="handleSearch"
            />
          </el-form-item>
          <el-form-item label="云厂商" style="width: 200px;">
            <el-select v-model="searchForm.cloud_provider" placeholder="请选择云厂商" clearable>
              <el-option label="阿里云" value="aliyun" />
              <el-option label="腾讯云" value="tencentcloud" />
              <!-- <el-option label="AWS" value="aws" /> -->
              <el-option label="火山云" value="volcengine" />
              <el-option label="华为云" value="huaweicloud" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="handleSearch">
              <el-icon><Search /></el-icon>
              查询
            </el-button>
            <el-button @click="handleReset">
              <el-icon><Refresh /></el-icon>
              重置
            </el-button>
          </el-form-item>
        </el-form>
      </div>

      <!-- 数据表格 -->
      <el-table :data="tableData" stripe border style="width: 100%" v-loading="loading">
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="cn_name" label="中文名" min-width="150" />
        <el-table-column prop="en_name" label="英文名" min-width="180" />
        <el-table-column prop="cloud_provider" label="云厂商" min-width="100">
          <template #default="scope">
            <el-tag v-if="scope.row.cloud_provider" :type="getProviderType(scope.row.cloud_provider)">
              {{ getProviderLabel(scope.row.cloud_provider) }}
            </el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column prop="allowed_roles" label="允许角色" min-width="200">
          <template #default="scope">
            <el-tag v-for="role in scope.row.allowed_roles" :key="role" size="small" style="margin-right: 5px;">
              {{ role }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right" v-if="isAdmin">
          <template #default="scope">
            <el-button type="primary" size="small" link @click="handleEdit(scope.row)">
              <el-icon><Edit /></el-icon>
              编辑
            </el-button>
            <el-button type="danger" size="small" link @click="handleDelete(scope.row)">
              <el-icon><Delete /></el-icon>
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- 分页 -->
      <div class="pagination-bar">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.per_page"
          :page-sizes="[10, 20, 50, 100]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handleCurrentChange"
        />
      </div>
    </el-card>

    <!-- 新增/编辑对话框 -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogType === 'add' ? '新增云账号' : '编辑云账号'"
      width="600px"
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="formData" :rules="formRules" label-width="120px">
        <el-form-item label="中文名" prop="cn_name">
          <el-input 
            v-model="formData.cn_name" 
            placeholder="请输入中文名，1-64字符" 
            maxlength="64"
            show-word-limit
          />
        </el-form-item>
        <el-form-item label="英文名" prop="en_name">
          <el-input 
            v-model="formData.en_name" 
            placeholder="请输入英文标识符，如：aliyun-main"
            :disabled="dialogType === 'edit'"
          />
          <div class="form-tip">3-61字符，小写字母开头，允许数字/下划线/连字符</div>
        </el-form-item>
        <el-form-item label="Access Key" prop="ak">
          <el-input 
            v-model="formData.ak" 
            type="password" 
            placeholder="请输入Access Key" 
            maxlength="128"
            show-password
          />
          <div class="form-tip" v-if="dialogType === 'edit'">编辑时若不修改请留空</div>
        </el-form-item>
        <el-form-item label="Secret Key" prop="sk">
          <el-input 
            v-model="formData.sk" 
            type="password" 
            placeholder="请输入Secret Key" 
            maxlength="128"
            show-password
          />
          <div class="form-tip" v-if="dialogType === 'edit'">编辑时若不修改请留空</div>
        </el-form-item>
        <el-form-item label="云厂商" prop="cloud_provider">
          <el-select v-model="formData.cloud_provider" placeholder="请选择云厂商" clearable>
            <el-option label="阿里云" value="aliyun" />
            <el-option label="腾讯云" value="tencentcloud" />
            <!-- <el-option label="AWS" value="aws" /> -->
             <el-option label="火山云" value="volcengine" />
            <el-option label="华为云" value="huaweicloud" />
          </el-select>
        </el-form-item>
        <el-form-item label="允许角色" prop="allowed_roles">
          <el-select v-model="formData.allowed_roles" multiple placeholder="请选择允许的角色">
            <el-option label="admin" value="admin" />
            <el-option label="oper" value="oper" />
            <el-option label="user" value="user" />
            <el-option label="guest" value="guest" />
            <el-option label="anonymous" value="anonymous" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit" :loading="submitLoading">
          确定
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Search, Refresh, Edit, Delete } from '@element-plus/icons-vue'
import cloudAccountApi from '../services/cloudAccountApi'
import { useUserStore } from '../stores/userStore'

// 用户store
const userStore = useUserStore()
const isAdmin = computed(() => userStore.isAdmin)

// 响应式数据
const loading = ref(false)
const submitLoading = ref(false)
const tableData = ref([])
const dialogVisible = ref(false)
const dialogType = ref('add')
const formRef = ref(null)

// 搜索表单
const searchForm = reactive({
  en_name: '',
  cloud_provider: ''
})

// 分页
const pagination = reactive({
  page: 1,
  per_page: 20,
  total: 0
})

// 表单数据
const formData = reactive({
  cn_name: '',
  en_name: '',
  ak: '',
  sk: '',
  cloud_provider: '',
  allowed_roles: ['admin']
})

// 表单验证规则
const formRules = reactive({
  cn_name: [
    { required: true, message: '请输入中文名', trigger: 'blur' },
    { min: 1, max: 64, message: '中文名长度在 1 到 64 个字符', trigger: 'blur' }
  ],
  en_name: [
    { required: true, message: '请输入英文名', trigger: 'blur' },
    { pattern: /^[a-z][a-z0-9_-]{2,63}$/, message: '英文名格式不正确', trigger: 'blur' }
  ],
  ak: [
    { 
      validator: (rule, value, callback) => {
        if (dialogType.value === 'add' && !value) {
          callback(new Error('请输入Access Key'))
        } else if (value && (value.length < 8 || value.length > 128)) {
          callback(new Error('Access Key长度在 8 到 128 个字符'))
        } else {
          callback()
        }
      },
      trigger: 'blur'
    }
  ],
  sk: [
    { 
      validator: (rule, value, callback) => {
        if (dialogType.value === 'add' && !value) {
          callback(new Error('请输入Secret Key'))
        } else if (value && (value.length < 8 || value.length > 128)) {
          callback(new Error('Secret Key长度在 8 到 128 个字符'))
        } else {
          callback()
        }
      },
      trigger: 'blur'
    }
  ],
  allowed_roles: [
    { type: 'array', required: true, message: '请选择允许的角色', trigger: 'change' }
  ]
})

// 获取云厂商标签
const getProviderLabel = (provider) => {
  const map = {
    'aliyun': '阿里云',
    'tencentcloud': '腾讯云',
    'volcengine': '火山云',
    'huaweicloud': '华为云'
  }
  return map[provider] || provider
}

const getProviderType = (provider) => {
  const map = {
    'aliyun': 'success',
    'tencentcloud': 'primary',
    'volcengine': 'warning',
    'huaweicloud': 'info'
  }
  return map[provider] || ''
}

// 获取数据列表
const fetchData = async () => {
  loading.value = true
  try {
    const params = {
      page: pagination.page,
      per_page: pagination.per_page,
      ...searchForm
    }
    // 过滤空值
    Object.keys(params).forEach(key => {
      if (!params[key] && params[key] !== 0) {
        delete params[key]
      }
    })

    const response = await cloudAccountApi.getCloudAccounts(params)
    if (response.code === 'success') {
      tableData.value = response.data.items || []
      pagination.total = response.data.pagination.total || 0
    } else {
      ElMessage.error(response.message || '获取数据失败')
    }
  } catch (error) {
    console.error('获取数据失败:', error)
    ElMessage.error('获取数据失败')
  } finally {
    loading.value = false
  }
}

// 搜索
const handleSearch = () => {
  pagination.page = 1
  fetchData()
}

// 重置
const handleReset = () => {
  searchForm.en_name = ''
  searchForm.cloud_provider = ''
  pagination.page = 1
  fetchData()
}

// 分页变化
const handleSizeChange = (val) => {
  pagination.per_page = val
  fetchData()
}

const handleCurrentChange = (val) => {
  pagination.page = val
  fetchData()
}

// 新增
const handleAdd = () => {
  dialogType.value = 'add'
  resetForm()
  dialogVisible.value = true
}

// 编辑
const handleEdit = (row) => {
  dialogType.value = 'edit'
  Object.assign(formData, {
    id: row.id,
    cn_name: row.cn_name,
    en_name: row.en_name,
    ak: '', // 编辑时AK/SK留空
    sk: '',
    cloud_provider: row.cloud_provider || '',
    allowed_roles: [...(row.allowed_roles || ['admin'])]
  })
  dialogVisible.value = true
}

// 删除
const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除云账号「${row.cn_name}」吗？`,
      '确认删除',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )

    const response = await cloudAccountApi.deleteCloudAccount(row.id)
    if (response.code === 'success') {
      ElMessage.success('删除成功')
      fetchData()
    } else {
      ElMessage.error(response.message || '删除失败')
    }
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除失败:', error)
      ElMessage.error('删除失败')
    }
  }
}

// 提交
const handleSubmit = async () => {
  if (!formRef.value) return

  try {
    await formRef.value.validate()
  } catch (error) {
    return
  }

  submitLoading.value = true
  try {
    const submitData = { ...formData }
    
    // 编辑时如果AK/SK为空则移除
    if (dialogType.value === 'edit') {
      if (!submitData.ak) delete submitData.ak
      if (!submitData.sk) delete submitData.sk
    }

    let response
    if (dialogType.value === 'add') {
      response = await cloudAccountApi.createCloudAccount(submitData)
    } else {
      response = await cloudAccountApi.updateCloudAccount(formData.id, submitData)
    }

    if (response.code === 'success') {
      ElMessage.success(dialogType.value === 'add' ? '创建成功' : '更新成功')
      dialogVisible.value = false
      fetchData()
    } else {
      ElMessage.error(response.message || '操作失败')
    }
  } catch (error) {
    console.error('操作失败:', error)
    if (error.response?.status === 409) {
      ElMessage.error('英文名已存在，请更换')
    } else {
      ElMessage.error(error.message || '操作失败')
    }
  } finally {
    submitLoading.value = false
  }
}

// 重置表单
const resetForm = () => {
  Object.assign(formData, {
    cn_name: '',
    en_name: '',
    ak: '',
    sk: '',
    cloud_provider: '',
    allowed_roles: ['admin']
  })
  if (formRef.value) {
    formRef.value.clearValidate()
  }
}

// 生命周期
onMounted(() => {
  fetchData()
})
</script>

<style scoped>
.cloud-account-container {
  padding: 8px;
}

.box-card {
  width: 100%;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 18px;
  font-weight: bold;
}

.search-bar {
  margin-bottom: 20px;
  padding: 15px;
  background-color: #f5f7fa;
  border-radius: 4px;
}

.pagination-bar {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.form-tip {
  font-size: 12px;
  color: #909399;
  margin-top: 5px;
}
</style>
