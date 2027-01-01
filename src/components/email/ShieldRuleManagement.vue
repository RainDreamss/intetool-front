<template>
  <div class="shield-rule-management">
    <div class="toolbar">
      <div class="button-group">
        <el-button type="primary" @click="openCreateDialog" :icon="Plus">
          添加屏蔽规则
        </el-button>
        <el-button type="danger" @click="handleDeleteExpiredRules" :icon="Delete">
          一键删除过期规则
        </el-button>
      </div>
      <div class="filter-box">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索匹配条件"
          clearable
          maxlength="200"
          @input="debounceSearch"
          @clear="handleSearch"
          @keyup.enter="handleSearch"
          style="width: 200px"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <el-select
          ref="mailboxSelectRef"
          v-model="selectedMailboxId"
          placeholder="选择邮箱"
          style="width: 250px"
          filterable
          @change="fetchRules"
        >
          <el-option
            v-for="mailbox in mailboxList"
            :key="mailbox.id"
            :label="mailbox.email_address"
            :value="mailbox.id"
          />
        </el-select>
        <el-select ref="statusSelectRef" v-model="activeFilter" placeholder="状态" clearable style="width: 120px" @change="fetchRules">
          <el-option label="启用" :value="true" />
          <el-option label="禁用" :value="false" />
        </el-select>
        <el-button type="primary" @click="handleSearch">搜索</el-button>
      </div>
    </div>

    <el-table :data="ruleList" stripe v-loading="loading" style="width: 100%">
      <!-- <el-table-column type="index" :index="indexMethod" label="序号" width="80" /> -->
      <el-table-column prop="id" label="ID" width="80" />
      <el-table-column prop="end_time" label="过期时间" width="180">
        <template #default="{ row }">
          {{ formatDate(row.end_time) }}
        </template>
      </el-table-column>
      <el-table-column label="匹配条件" min-width="300" show-overflow-tooltip>
        <template #default="{ row }">
          {{ formatMatchConditions(row) }}
        </template>
      </el-table-column>
      <el-table-column label="状态" width="80">
        <template #default="{ row }">
          <el-tag :type="row.is_active ? 'success' : 'info'" size="small">
            {{ row.is_active ? '启用' : '禁用' }}
          </el-tag>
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
      @size-change="fetchRules"
      @current-change="fetchRules"
      class="pagination"
    />

    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="700px"
      @close="resetForm"
    >
      <el-form :model="form" :rules="rules" ref="formRef" label-width="140px">
        <el-form-item label="所属邮箱" prop="mailbox_id" :error="fieldErrors.mailbox_id">
          <el-select 
            v-model="form.mailbox_id" 
            placeholder="请选择邮箱" 
            style="width: 100%"
            @change="handleMailboxChange"
          >
            <el-option
              v-for="mailbox in mailboxList"
              :key="mailbox.id"
              :label="mailbox.email_address"
              :value="mailbox.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="过期时间" prop="end_time" :error="fieldErrors.end_time">
          <el-date-picker
            v-model="form.end_time"
            type="datetime"
            placeholder="选择过期时间"
            style="width: 100%"
            format="YYYY-MM-DD HH:mm:ss"
            :shortcuts="dateShortcuts"
          />
          <div class="form-tip">可设置为远期时间表示"长期有效"</div>
        </el-form-item>
        
        <el-divider content-position="left">匹配条件（全部可选，AND关系）</el-divider>
        
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="发件人包含" :error="fieldErrors.from_contain">
              <el-input 
                v-model="form.from_contain" 
                placeholder="发件人包含关键词" 
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 4 }"
                :class="['expand-input', { 'expanded': expandedField === 'from_contain' }]"
                @focus="expandedField = 'from_contain'"
                @blur="expandedField = ''"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="发件人不包含" :error="fieldErrors.from_not_contain">
              <el-input 
                v-model="form.from_not_contain" 
                placeholder="发件人不包含关键词" 
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 4 }"
                :class="['expand-input', { 'expanded': expandedField === 'from_not_contain' }]"
                @focus="expandedField = 'from_not_contain'"
                @blur="expandedField = ''"
              />
            </el-form-item>
          </el-col>
        </el-row>
        
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="收件人包含" :error="fieldErrors.to_contain">
              <el-input 
                v-model="form.to_contain" 
                placeholder="收件人包含关键词" 
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 4 }"
                :class="['expand-input', { 'expanded': expandedField === 'to_contain' }]"
                @focus="expandedField = 'to_contain'"
                @blur="expandedField = ''"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="收件人不包含" :error="fieldErrors.to_not_contain">
              <el-input 
                v-model="form.to_not_contain" 
                placeholder="收件人不包含关键词" 
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 4 }"
                :class="['expand-input', { 'expanded': expandedField === 'to_not_contain' }]"
                @focus="expandedField = 'to_not_contain'"
                @blur="expandedField = ''"
              />
            </el-form-item>
          </el-col>
        </el-row>
        
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="抄送包含" :error="fieldErrors.cc_contain">
              <el-input 
                v-model="form.cc_contain" 
                placeholder="抄送包含关键词" 
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 4 }"
                :class="['expand-input', { 'expanded': expandedField === 'cc_contain' }]"
                @focus="expandedField = 'cc_contain'"
                @blur="expandedField = ''"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="抄送不包含" :error="fieldErrors.cc_not_contain">
              <el-input 
                v-model="form.cc_not_contain" 
                placeholder="抄送不包含关键词" 
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 4 }"
                :class="['expand-input', { 'expanded': expandedField === 'cc_not_contain' }]"
                @focus="expandedField = 'cc_not_contain'"
                @blur="expandedField = ''"
              />
            </el-form-item>
          </el-col>
        </el-row>
        
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="主题包含" :error="fieldErrors.subject_contain">
              <el-input 
                v-model="form.subject_contain" 
                placeholder="主题包含关键词" 
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 4 }"
                :class="['expand-input', { 'expanded': expandedField === 'subject_contain' }]"
                @focus="expandedField = 'subject_contain'"
                @blur="expandedField = ''"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="主题不包含" :error="fieldErrors.subject_not_contain">
              <el-input 
                v-model="form.subject_not_contain" 
                placeholder="主题不包含关键词" 
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 4 }"
                :class="['expand-input', { 'expanded': expandedField === 'subject_not_contain' }]"
                @focus="expandedField = 'subject_not_contain'"
                @blur="expandedField = ''"
              />
            </el-form-item>
          </el-col>
        </el-row>
        
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="正文包含" :error="fieldErrors.body_contain">
              <el-input 
                v-model="form.body_contain" 
                placeholder="正文包含关键词" 
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 4 }"
                :class="['expand-input', { 'expanded': expandedField === 'body_contain' }]"
                @focus="expandedField = 'body_contain'"
                @blur="expandedField = ''"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="正文不包含" :error="fieldErrors.body_not_contain">
              <el-input 
                v-model="form.body_not_contain" 
                placeholder="正文不包含关键词" 
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 4 }"
                :class="['expand-input', { 'expanded': expandedField === 'body_not_contain' }]"
                @focus="expandedField = 'body_not_contain'"
                @blur="expandedField = ''"
              />
            </el-form-item>
          </el-col>
        </el-row>
        
        <el-form-item label="启用状态">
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
import { Plus, Search, Delete } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import emailApi from '@/services/emailApi'
import { useFieldErrors } from '@/utils/formErrors'

// Phase 3：后端 Validation_Error 字段级标红（:error 绑到 el-form-item）
const { fieldErrors, applyApiError, clearFieldErrors } = useFieldErrors()

const loading = ref(false)
const submitLoading = ref(false)
const dialogVisible = ref(false)
const dialogTitle = ref('添加屏蔽规则')
const isEdit = ref(false)
const formRef = ref(null)
const expandedField = ref('')
const mailboxSelectRef = ref(null)
const statusSelectRef = ref(null)
const selectedMailboxId = ref(null)
const activeFilter = ref(null)
const searchKeyword = ref('')

const ruleList = ref([])
const mailboxList = ref([])
const pagination = reactive({
  page: 1,
  per_page: 20,
  total: 0
})

const form = reactive({
  id: null,
  mailbox_id: null,
  end_time: '',
  from_contain: '',
  from_not_contain: '',
  to_contain: '',
  to_not_contain: '',
  cc_contain: '',
  cc_not_contain: '',
  subject_contain: '',
  subject_not_contain: '',
  body_contain: '',
  body_not_contain: '',
  is_active: true
})

const dateShortcuts = [
  {
    text: '3天后',
    value: () => {
      const date = new Date()
      date.setDate(date.getDate() + 3)
      return date
    }
  },
  {
    text: '5天后',
    value: () => {
      const date = new Date()
      date.setDate(date.getDate() + 5)
      return date
    }
  },
  {
    text: '10天后',
    value: () => {
      const date = new Date()
      date.setDate(date.getDate() + 10)
      return date
    }
  },
  {
    text: '1个月后',
    value: () => {
      const date = new Date()
      date.setMonth(date.getMonth() + 1)
      return date
    }
  },
  {
    text: '3个月后',
    value: () => {
      const date = new Date()
      date.setMonth(date.getMonth() + 3)
      return date
    }
  },
  {
    text: '5年后',
    value: () => {
      const date = new Date()
      date.setFullYear(date.getFullYear() + 5)
      return date
    }
  },
  {
    text: '10年后',
    value: () => {
      const date = new Date()
      date.setFullYear(date.getFullYear() + 10)
      return date
    }
  },
  {
    text: '99年后',
    value: () => {
      const date = new Date()
      date.setFullYear(date.getFullYear() + 99)
      return date
    }
  }
]

const rules = {
  mailbox_id: [
    { required: true, message: '请选择邮箱', trigger: 'change' }
  ],
  end_time: [
    { required: true, message: '请选择过期时间', trigger: 'change' }
  ]
}

// const getMailboxEmail = (id) => {
//   const mailbox = mailboxList.value.find(m => m.id === id)
//   return mailbox ? mailbox.email_address : '-'
// }

const formatMatchConditions = (row) => {
  const conditions = []
  if (row.from_contain) conditions.push(`发件人包含: ${row.from_contain}`)
  if (row.from_not_contain) conditions.push(`发件人不包含: ${row.from_not_contain}`)
  if (row.to_contain) conditions.push(`收件人包含: ${row.to_contain}`)
  if (row.to_not_contain) conditions.push(`收件人不包含: ${row.to_not_contain}`)
  if (row.cc_contain) conditions.push(`抄送包含: ${row.cc_contain}`)
  if (row.cc_not_contain) conditions.push(`抄送不包含: ${row.cc_not_contain}`)
  if (row.subject_contain) conditions.push(`主题包含: ${row.subject_contain}`)
  if (row.subject_not_contain) conditions.push(`主题不包含: ${row.subject_not_contain}`)
  if (row.body_contain) conditions.push(`正文包含: ${row.body_contain}`)
  if (row.body_not_contain) conditions.push(`正文不包含: ${row.body_not_contain}`)
  return conditions.join('; ') || '-'
}

const formatDate = (dateString) => {
  if (!dateString) return '-'
  const date = new Date(dateString)
  return date.toLocaleString('zh-CN')
}

const fetchMailboxes = async () => {
  try {
    const response = await emailApi.getMailboxes({ per_page: 100 })
    mailboxList.value = response.data.items || []
    if (mailboxList.value.length > 0 && !selectedMailboxId.value) {
      selectedMailboxId.value = mailboxList.value[0].id
      await fetchRules()
    }
  } catch (error) {
    console.error('获取邮箱列表失败:', error)
  }
}

const fetchRules = async () => {
  if (!selectedMailboxId.value) {
    ruleList.value = []
    pagination.total = 0
    ElMessage.warning('请先选择邮箱')
    return
  }
  
  loading.value = true
  try {
    const params = {
      mailbox_id: selectedMailboxId.value,
      page: pagination.page,
      per_page: pagination.per_page
    }
    if (activeFilter.value !== null) {
      params.is_active = activeFilter.value
    }
    // 后端 search 过滤：对 10 个匹配条件字段（发件人/收件人/CC/主题/正文 的包含与不包含）
    // 做 OR 模糊匹配；% 与 _ 已由服务端按字面量转义，无需前端预处理
    if (searchKeyword.value.trim()) {
      params.search = searchKeyword.value.trim()
    }

    const response = await emailApi.getShieldRules(params)
    
    // 为每个屏蔽规则添加序号
    ruleList.value = response.data.items || []
    pagination.total = response.data.pagination?.total || 0
  } catch (error) {
    console.error('获取屏蔽规则失败:', error)
  } finally {
    loading.value = false
  }
}

const openCreateDialog = () => {
  dialogTitle.value = '添加屏蔽规则'
  isEdit.value = false
  resetForm()
  if (selectedMailboxId.value) {
    form.mailbox_id = selectedMailboxId.value
  }
  dialogVisible.value = true
}

const handleMailboxChange = (value) => {
  selectedMailboxId.value = value
}

// 搜索防抖：输入停顿 300ms 自动查询；回车/清空/按钮立即查询并清掉 pending 定时器，
// 避免一次操作发出重复请求（同 GroupManagement 的教训）
let searchTimer = null
const debounceSearch = () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => handleSearch(), 300)
}
const handleSearch = () => {
  clearTimeout(searchTimer)
  pagination.page = 1
  fetchRules()
}

const openEditDialog = (row) => {
  dialogTitle.value = '编辑屏蔽规则'
  isEdit.value = true
  
  // Convert end_time to correct format for date picker
  let formattedEndTime = row.end_time
  if (row.end_time) {
    try {
      const date = new Date(row.end_time)
      if (!isNaN(date.getTime())) {
        // Format as YYYY-MM-DDTHH:mm:ssZ (without milliseconds)
        const isoString = date.toISOString()
        formattedEndTime = isoString.replace(/\.\d+Z$/, 'Z')
      }
    } catch (e) {
      console.error('时间格式转换失败:', e)
    }
  }
  
  Object.assign(form, {
    id: row.id,
    mailbox_id: row.mailbox_id,
    end_time: formattedEndTime,
    from_contain: row.from_contain || '',
    from_not_contain: row.from_not_contain || '',
    to_contain: row.to_contain || '',
    to_not_contain: row.to_not_contain || '',
    cc_contain: row.cc_contain || '',
    cc_not_contain: row.cc_not_contain || '',
    subject_contain: row.subject_contain || '',
    subject_not_contain: row.subject_not_contain || '',
    body_contain: row.body_contain || '',
    body_not_contain: row.body_not_contain || '',
    is_active: row.is_active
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
    mailbox_id: null,
    end_time: '',
    from_contain: '',
    from_not_contain: '',
    to_contain: '',
    to_not_contain: '',
    cc_contain: '',
    cc_not_contain: '',
    subject_contain: '',
    subject_not_contain: '',
    body_contain: '',
    body_not_contain: '',
    is_active: true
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
      
      // Convert end_time to ISO 8601 format if it's a Date object
      if (data.end_time instanceof Date) {
        const isoString = data.end_time.toISOString()
        data.end_time = isoString.replace(/\.\d+Z$/, 'Z')
      }
      
      if (isEdit.value) {
        // 规则不可换绑邮箱，mailbox_id 不可改
        delete data.mailbox_id
        await emailApi.updateShieldRule(form.id, data)
        ElMessage.success('更新成功')
      } else {
        await emailApi.createShieldRule(data)
        ElMessage.success('创建成功')
      }
      dialogVisible.value = false
      fetchRules()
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
      `确定要删除此屏蔽规则吗？`,
      '确认删除',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
    
    await emailApi.deleteShieldRule(row.id)
    ElMessage.success('删除成功')
    fetchRules()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除失败:', error)
    }
  }
}

const handleDeleteExpiredRules = async () => {
  try {
    await ElMessageBox.confirm(
      '确定要删除所有已过期的屏蔽规则吗？此操作不可恢复！',
      '确认删除',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
    
    await emailApi.deleteExpiredRules()
    ElMessage.success('删除成功')
    fetchRules()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除过期规则失败:', error)
    }
  }
}

onMounted(() => {
  fetchMailboxes()
  
  // 监听登录成功事件，重新获取数据
  window.addEventListener('login-success', handleLoginSuccess)
})

onBeforeUnmount(() => {
  clearTimeout(searchTimer)
  mailboxSelectRef.value?.blur()
  statusSelectRef.value?.blur()
  dialogVisible.value = false
  
  // 移除登录成功事件监听
  window.removeEventListener('login-success', handleLoginSuccess)
})

// 处理登录成功事件
const handleLoginSuccess = () => {
  fetchMailboxes()
}
</script>

<style scoped>
.shield-rule-management {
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

.button-group {
  display: flex;
  gap: 10px;
}

.filter-box {
  display: flex;
  gap: 10px;
}

.form-tip {
  font-size: 12px;
  color: var(--it-text-secondary);
  margin-top: 4px;
}

.pagination {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.el-form-item {
  position: relative;
}

/* 四条 !important 均为正当例外：textarea 挂了 :autosize，EP 的 resizeTextarea
   会往 .el-textarea__inner 写行内 height/minHeight（input2.mjs），行内样式只能
   !important 压；折叠 32px/展开 auto 的交互依赖于此，摘掉即坏 */
.expand-input :deep(.el-textarea__inner) {
  transition: all 0.3s ease;
  resize: none;
  height: 32px !important;
  min-height: 32px !important;
  line-height: 32px;
  overflow: hidden;
}

.expand-input.expanded :deep(.el-textarea__inner) {
  height: auto !important;
  min-height: 32px !important;
  overflow: visible;
}

.expand-input.expanded {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 100;
  width: 100%;
  min-width: 300px;
}

.expand-input.expanded :deep(.el-textarea__inner) {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset, 0 8px 24px rgba(0, 0, 0, 0.2);
  background: var(--it-bg-card);
}
</style>
