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
      <el-table-column type="index" label="序号" width="80" />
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
        <el-form-item label="机器人名称" prop="name" :error="fieldErrors.name">
          <el-input v-model="form.name" placeholder="请输入机器人名称" />
        </el-form-item>
        <el-form-item label="机器人类型" prop="bot_type" :error="fieldErrors.bot_type">
          <el-select v-model="form.bot_type" placeholder="请选择机器人类型" style="width: 100%">
            <el-option label="钉钉" value="dingtalk" />
            <el-option label="飞书" value="feishu" />
            <el-option label="企业微信" value="wecom" />
          </el-select>
        </el-form-item>
        <el-form-item label="Webhook URL" prop="url" :error="fieldErrors.url">
          <el-input
            v-model="form.url"
            placeholder="请输入Webhook URL"
            type="textarea"
            :rows="3"
          />
        </el-form-item>
        <el-form-item label="密钥" prop="secret" :error="fieldErrors.secret">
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
        <el-form-item label="消息大小限制" prop="max_message_bytes" :error="fieldErrors.max_message_bytes">
          <el-input-number
            v-model="form.max_message_bytes"
            placeholder="限制转发钉钉信息的文本大小"
            :min="100"
            :max="65536"
            :step="100"
            style="width: 100%"
          />
          <div class="form-tip">单位: bytes，允许范围 100-65536</div>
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
import { useFieldErrors } from '@/utils/formErrors'

// Phase 3：后端 Validation_Error 字段级标红（:error 绑到 el-form-item）
const { fieldErrors, applyApiError, clearFieldErrors } = useFieldErrors()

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
    { type: 'url', message: '请输入正确的URL', trigger: 'blur' },
    // 后端 dab53ab 敏感列加密后新增长度上限：url ≤500，超限后端返回 400 Validation_Error
    { max: 500, message: 'Webhook URL不能超过500个字符', trigger: 'blur' }
  ],
  secret: [
    // 后端 dab53ab：secret ≤256
    { max: 256, message: '密钥不能超过256个字符', trigger: 'blur' }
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

// 创建时间有意用动态浏览器 locale（toLocaleString() 不传语言）：英文环境英文格式、中文环境中文格式，
// 随用户浏览器走（用户拍板保留动态，不并入钉死 zh-CN 的 utils/fmtTime）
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
    
    botList.value = response.data.items || []
    pagination.total = response.data.pagination?.total || 0
  } catch (error) {
    console.error('获取机器人列表失败:', error)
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
  clearFieldErrors()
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

      if (isEdit.value && data.delete_secret) {
        data.secret = null
      } else if (!data.secret || data.secret.trim() === '') {
        delete data.secret
      }
      // delete_secret / has_secret 是前端表单状态，后端未声明
      delete data.delete_secret
      delete data.has_secret

      if (isEdit.value) {
        await emailApi.updateNotificationBot(form.id, data)
        ElMessage.success('更新成功')
      } else {
        await emailApi.createNotificationBot(data)
        ElMessage.success('创建成功')
      }
        
      dialogVisible.value = false
      fetchBots()
    } catch (error) {
      applyApiError(error)
      console.error('提交失败:', error)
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
  color: var(--it-text-secondary);
  margin-top: 4px;
}
</style>
