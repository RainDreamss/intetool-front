<template>
  <div class="mailbox-management">
    <div class="toolbar">
      <el-button type="primary" @click="openCreateDialog" :icon="Plus">
        添加邮箱账户
      </el-button>
      <div class="search-box">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索邮箱地址"
          clearable
          @clear="handleSearch"
          @keyup.enter="handleSearch"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <el-select v-model="activeFilter" placeholder="状态" style="width: 120px;" clearable>
          <el-option label="启用" value="true" />
          <el-option label="禁用" value="false" />
        </el-select>
        <el-button type="primary" @click="handleSearch">搜索</el-button>
      </div>
    </div>

    <el-table :data="mailboxList" stripe v-loading="loading" style="width: 100%">
      <el-table-column type="index" :index="indexMethod" label="序号" width="80" />
      <el-table-column prop="email_address" label="邮箱地址" />
      <el-table-column prop="description" label="描述" show-overflow-tooltip />
      <el-table-column prop="imap_server" label="IMAP服务器" />
      <el-table-column prop="imap_username" label="IMAP用户名" />
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.is_active ? 'success' : 'info'">
            {{ row.is_active ? '启用' : '禁用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="last_check_at" label="上次检查时间" width="180">
        <template #default="{ row }">
          {{ formatDate(row.last_check_at) }}
        </template>
      </el-table-column>
      <el-table-column prop="created_at" label="创建时间" width="180">
        <template #default="{ row }">
          {{ formatDate(row.created_at) }}
        </template>
      </el-table-column>
      <el-table-column label="操作" width="150" fixed="right">
        <template #default="{ row }">
          <el-button type="primary" size="small" @click="openEditDialog(row)">
            编辑
          </el-button>
          <el-button type="danger" size="small" @click="handleDelete(row)">
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      v-model:current-page="pagination.page"
      v-model:page-size="pagination.per_page"
      :page-sizes="[10, 20, 50, 100]"
      :total="pagination.total"
      layout="total, sizes, prev, pager, next, jumper"
      @size-change="fetchMailboxes"
      @current-change="fetchMailboxes"
      class="pagination"
    />

    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="600px"
      @close="resetForm"
    >
      <el-form :model="form" :rules="rules" ref="formRef" label-width="120px">
        <el-form-item label="邮箱地址" prop="email_address">
          <el-input v-model="form.email_address" placeholder="请输入邮箱地址" />
        </el-form-item>
        <el-form-item label="描述" prop="description">
          <el-input v-model="form.description" placeholder="请输入描述" />
        </el-form-item>
        <el-form-item label="IMAP服务器" prop="imap_server">
          <el-input v-model="form.imap_server" placeholder="例如: imap.exmail.qq.com" />
        </el-form-item>
        <el-form-item label="IMAP用户名" prop="imap_username">
          <el-input v-model="form.imap_username" placeholder="请输入IMAP用户名" />
        </el-form-item>
        <el-form-item v-if="!isEdit" label="IMAP密码" prop="imap_password">
          <el-input
            v-model="form.imap_password"
            type="password"
            placeholder="请输入IMAP密码"
            show-password
          />
        </el-form-item>
        <template v-if="isEdit">
          <el-form-item label="修改密码">
            <el-checkbox v-model="changePassword">修改密码</el-checkbox>
          </el-form-item>
          <el-form-item v-if="changePassword" label="IMAP密码" prop="imap_password">
            <el-input
              v-model="form.imap_password"
              type="password"
              placeholder="请输入新密码"
              show-password
            />
          </el-form-item>
        </template>
        <el-form-item label="状态" prop="is_active">
          <el-switch v-model="form.is_active" />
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
import { ref, reactive, onMounted, onBeforeUnmount } from 'vue'
import { Plus, Search } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import emailApi from '@/services/emailApi'

const loading = ref(false)
const submitLoading = ref(false)
const dialogVisible = ref(false)
const dialogTitle = ref('添加邮箱账户')
const isEdit = ref(false)
const formRef = ref(null)
const searchKeyword = ref('')
const activeFilter = ref(null)

const mailboxList = ref([])
const pagination = reactive({
  page: 1,
  per_page: 20,
  total: 0
})

const form = reactive({
  id: null,
  email_address: '',
  description: '',
  imap_server: '',
  imap_username: '',
  imap_password: '',
  is_active: true
})

const changePassword = ref(false)

const rules = {
  email_address: [
    { required: true, message: '请输入邮箱地址', trigger: 'blur' },
    { type: 'email', message: '请输入正确的邮箱地址', trigger: 'blur' }
  ],
  imap_server: [
    { required: true, message: '请输入IMAP服务器', trigger: 'blur' }
  ],
  imap_username: [
    { required: true, message: '请输入IMAP用户名', trigger: 'blur' }
  ],
  imap_password: [
    { required: true, message: '请输入IMAP密码', trigger: 'blur' }
  ]
}

const formatDate = (dateString) => {
  if (!dateString) return '-'
  const date = new Date(dateString)
  return date.toLocaleString('zh-CN')
}

const fetchMailboxes = async () => {
  loading.value = true
  try {
    const params = {
      page: pagination.page,
      per_page: pagination.per_page
    }
    if (searchKeyword.value) {
      params.email_address = searchKeyword.value
    }
    if (activeFilter.value !== null) {
      params.is_active = activeFilter.value
    }
    
    const response = await emailApi.getMailboxes(params)
    
    if (response.code === 'success') {
      // 为每个邮箱账户添加序号
      mailboxList.value = response.data.items || []
      pagination.total = response.data.pagination?.total || 0
    } else {
      ElMessage.error(response.message || '获取邮箱列表失败')
    }
  } catch (error) {{
      console.error('获取邮箱列表失败:', error)
      ElMessage.error('获取邮箱列表失败')
    }
  } finally {
    loading.value = false
  }
}

const handleSearch = () => {
  pagination.page = 1
  fetchMailboxes()
}

const openCreateDialog = () => {
  dialogTitle.value = '添加邮箱账户'
  isEdit.value = false
  resetForm()
  dialogVisible.value = true
}

const openEditDialog = (row) => {
  dialogTitle.value = '编辑邮箱账户'
  isEdit.value = true
  changePassword.value = false
  Object.assign(form, {
    id: row.id,
    email_address: row.email_address,
    description: row.description || '',
    imap_server: row.imap_server,
    imap_username: row.imap_username,
    imap_password: '',
    is_active: row.is_active
  })
  dialogVisible.value = true
}

const resetForm = () => {
  if (formRef.value) {
    formRef.value.resetFields()
  }
  Object.assign(form, {
    id: null,
    email_address: '',
    description: '',
    imap_server: '',
    imap_username: '',
    imap_password: '',
    is_active: true
  })
  changePassword.value = false
}

const handleSubmit = async () => {
  if (!formRef.value) return
  
  await formRef.value.validate(async (valid) => {
    if (!valid) return
    
    submitLoading.value = true
    try {
      if (isEdit.value) {
        // 编辑时，如果不修改密码，则不传递 imap_password 字段
        const submitData = { ...form }
        if (!changePassword.value) {
          delete submitData.imap_password
        }
        await emailApi.updateMailbox(form.id, submitData)
        ElMessage.success('更新成功')
      } else {
        await emailApi.createMailbox(form)
        ElMessage.success('创建成功')
      }
      dialogVisible.value = false
      fetchMailboxes()
    } catch (error) {if (error.response?.data?.message) {
        ElMessage.error(error.response.data.message)
      } else {
        console.error('提交失败:', error)
        ElMessage.error(isEdit.value ? '更新失败' : '创建失败')
      }
    } finally {
      submitLoading.value = false
    }
  })
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除邮箱账户 "${row.email_address}" 吗？`,
      '确认删除',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
    
    await emailApi.deleteMailbox(row.id)
    ElMessage.success('删除成功')
    fetchMailboxes()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除失败:', error)
      if (error.response?.data?.message) {
        ElMessage.error(error.response.data.message)
      } else {
        ElMessage.error('删除失败')
      }
    }
  }
}

onMounted(() => {
  fetchMailboxes()
  
  // 监听登录成功事件，重新获取数据
  window.addEventListener('login-success', handleLoginSuccess)
})

onBeforeUnmount(() => {
  // 移除登录成功事件监听
  window.removeEventListener('login-success', handleLoginSuccess)
})

// 处理登录成功事件
const handleLoginSuccess = () => {
  fetchMailboxes()
}
</script>

<style scoped>
.mailbox-management {
  padding: 20px;
  box-sizing: border-box;
  height: 100%;
  overflow: auto;
}

.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.search-box {
  display: flex;
  gap: 10px;
}

.search-box .el-input {
  width: 300px;
}

.pagination {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
