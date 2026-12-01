<template>
  <div class="bot-management">
    <div class="toolbar">
      <el-button type="primary" @click="openCreateDialog" :icon="Plus">
        添加通知机器人
      </el-button>
      <div class="search-box">
        <el-select v-model="botTypeFilter" placeholder="机器人类型" filterable clearable style="width: 150px">
          <el-option label="钉钉" value="dingtalk" />
          <el-option label="飞书" value="feishu" />
          <el-option label="企业微信" value="wecom" />
        </el-select>
        <el-input
          v-model="searchKeyword"
          placeholder="搜索名称"
          clearable
          @clear="handleSearch"
          @keyup.enter="handleSearch"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <el-button type="primary" @click="handleSearch">搜索</el-button>
      </div>
    </div>

    <el-table :data="botList" stripe v-loading="loading" style="width: 100%">
      <el-table-column type="index" :index="indexMethod" label="序号" width="80" />
      <el-table-column prop="name" label="名称" min-width="150" />
      <el-table-column label="类型" width="120">
        <template #default="{ row }">
          <el-tag :type="getBotTypeTag(row.bot_type)">
            {{ getBotTypeName(row.bot_type) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="url" label="Webhook URL" min-width="300" show-overflow-tooltip />
      <el-table-column label="含有密钥" width="150" show-overflow-tooltip>
        <template #default="{ row }">
          {{ row.has_secret ? '是' : '否' }}
        </template>
      </el-table-column>
      <el-table-column prop="max_message_bytes" label="消息大小限制(bytes)" width="180" show-overflow-tooltip>
        <template #default="{ row }">
          {{ row.max_message_bytes || '-' }}
        </template>
      </el-table-column>
      <el-table-column prop="created_at" label="创建时间" width="180">
        <template #default="{ row }">
          {{ formatDate(row.created_at) }}
        </template>
      </el-table-column>
      <el-table-column label="操作" width="200" fixed="right">
        <template #default="{ row }">
          <el-button type="primary" size="small" @click="openEditDialog(row)">
            编辑
          </el-button>
          <el-button type="danger" size="small" @click="handleDelete(row)" :icon="Delete">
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
      @size-change="fetchBots"
      @current-change="fetchBots"
      class="pagination"
    />

    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="600px"
      @close="resetForm"
    >
      <el-form :model="form" :rules="rules" ref="formRef" label-width="120px">
        <el-form-item label="机器人名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入机器人名称" />
        </el-form-item>
        <el-form-item label="机器人类型" prop="bot_type">
          <el-select v-model="form.bot_type" placeholder="请选择机器人类型" style="width: 100%">
            <el-option label="钉钉" value="dingtalk" />
            <el-option label="飞书" value="feishu" />
            <el-option label="企业微信" value="wecom" />
          </el-select>
        </el-form-item>
        <el-form-item label="Webhook URL" prop="url">
          <el-input
            v-model="form.url"
            placeholder="请输入Webhook URL"
            type="textarea"
            :rows="3"
          />
        </el-form-item>
        <el-form-item label="密钥" prop="secret">
          <el-input
            v-model="form.secret"
            placeholder="可选，部分平台需要"
            type="textarea"
            :rows="2"
            :disabled="form.delete_secret"
          />
          <div class="form-tip" v-if="isEdit && form.has_secret">
            <el-checkbox v-model="form.delete_secret">删除密钥</el-checkbox>
          </div>
        </el-form-item>
        <el-form-item label="消息大小限制" prop="max_message_bytes">
          <el-input-number
            v-model="form.max_message_bytes"
            placeholder="限制转发钉钉信息的文本大小"
            :min="0"
            :step="100"
            style="width: 100%"
          />
          <div class="form-tip">单位: bytes</div>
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
import { Plus, Search, Delete } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import emailApi from '@/services/emailApi'

const loading = ref(false)
const submitLoading = ref(false)
const dialogVisible = ref(false)
const dialogTitle = ref('添加通知机器人')
const isEdit = ref(false)
const formRef = ref(null)
const searchKeyword = ref('')
const botTypeFilter = ref('')

const botList = ref([])
const pagination = reactive({
  page: 1,
  per_page: 20,
  total: 0
})

const form = reactive({
  id: null,
  name: '',
  bot_type: '',
  url: '',
  secret: '',
  max_message_bytes: 2500,
  delete_secret: false,
  has_secret: false
})

const rules = {
  name: [
    { required: true, message: '请输入机器人名称', trigger: 'blur' },
    { min: 1, max: 20, message: '名称长度在1到20个字符之间', trigger: 'blur' }
  ],
  bot_type: [
    { required: true, message: '请选择机器人类型', trigger: 'change' }
  ],
  url: [
    { required: true, message: '请输入Webhook URL', trigger: 'blur' },
    { type: 'url', message: '请输入正确的URL', trigger: 'blur' }
  ],
  max_message_bytes: [
    { type: 'number', message: '请输入有效的数字', trigger: 'blur' }
  ]
}

const getBotTypeName = (type) => {
  const typeMap = {
    dingtalk: '钉钉',
    feishu: '飞书',
    wecom: '企业微信'
  }
  return typeMap[type] || type
}

const getBotTypeTag = (type) => {
  const tagMap = {
    dingtalk: 'primary',
    feishu: 'success',
    wecom: 'warning'
  }
  return tagMap[type] || 'info'
}

const formatDate = (dateString) => {
  if (!dateString) return '-'
  const date = new Date(dateString)
  return date.toLocaleString()
}

const fetchBots = async () => {
  loading.value = true
  try {
    const params = {
      page: pagination.page,
      per_page: pagination.per_page
    }
    if (searchKeyword.value) {
      params.name = searchKeyword.value
    }
    if (botTypeFilter.value) {
      params.bot_type = botTypeFilter.value
    }
    
    const response = await emailApi.getNotificationBots(params)
    
    if (response.code === 'success') {
      botList.value = response.data.items || []
      pagination.total = response.data.pagination?.total || 0
    } else {
      ElMessage.error(response.message || '获取机器人列表失败')
    }
  } catch (error) {{
      console.error('获取机器人列表失败:', error)
      ElMessage.error('获取机器人列表失败')
    }
  } finally {
    loading.value = false
  }
}

const handleSearch = () => {
  pagination.page = 1
  fetchBots()
}

const openCreateDialog = () => {
  dialogTitle.value = '添加通知机器人'
  isEdit.value = false
  resetForm()
  dialogVisible.value = true
}

const openEditDialog = (row) => {
  dialogTitle.value = '编辑通知机器人'
  isEdit.value = true
  Object.assign(form, {
    id: row.id,
    name: row.name,
    bot_type: row.bot_type,
    url: row.url,
    secret: '',
    max_message_bytes: row.max_message_bytes || 2500,
    delete_secret: false,
    has_secret: row.has_secret || false
  })
  dialogVisible.value = true
}

const resetForm = () => {
  if (formRef.value) {
    formRef.value.resetFields()
  }
  Object.assign(form, {
    id: null,
    name: '',
    bot_type: '',
    url: '',
    secret: '',
    max_message_bytes: 2500,
    delete_secret: false,
    has_secret: false
  })
}

const handleSubmit = async () => {
  if (!formRef.value) return
  
  await formRef.value.validate(async (valid) => {
    if (!valid) return
    
    submitLoading.value = true
    try {
      const data = { ...form }
      delete data.id
      console.log(data)
      
      if (isEdit.value) {
        if (data.delete_secret) {
          data.secret = ''
        } else if (!data.secret || data.secret.trim() === '') {
          delete data.secret
        }
        delete data.delete_secret
        await emailApi.updateNotificationBot(form.id, data)
        ElMessage.success('更新成功')
      } else {
        await emailApi.createNotificationBot(data)
        ElMessage.success('创建成功')
      }
        
      dialogVisible.value = false
      fetchBots()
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
      `确定要删除机器人 "${row.name}" 吗？`,
      '确认删除',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
    
    await emailApi.deleteNotificationBot(row.id)
    ElMessage.success('删除成功')
    fetchBots()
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
  fetchBots()
  
  // 监听登录成功事件，重新获取数据
  window.addEventListener('login-success', handleLoginSuccess)
})

onBeforeUnmount(() => {
  // 移除登录成功事件监听
  window.removeEventListener('login-success', handleLoginSuccess)
})

// 处理登录成功事件
const handleLoginSuccess = () => {
  fetchBots()
}
</script>

<style scoped>
.bot-management {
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
  width: 200px;
}

.pagination {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.form-tip {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}
</style>
