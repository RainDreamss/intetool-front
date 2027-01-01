<template>
  <div class="it-page">
    <div class="it-page-header">
      <div>
        <h2 class="it-page-title">SMTP 发信配置</h2>
        <p class="it-page-subtitle">凭据邮件发信账号管理 · 仅管理员可见</p>
      </div>
      <div class="it-card-actions">
        <el-button @click="fetchSettings">
          <el-icon><Refresh /></el-icon>
          刷新
        </el-button>
        <el-button type="primary" @click="openCreateDialog">
          <el-icon><Plus /></el-icon>
          新建配置
        </el-button>
      </div>
    </div>

    <!-- 选取规则是后端行为（smtp_api.md §0.1），不写清楚容易被「多条启用」迷惑 -->
    <el-alert type="info" :closable="false" class="page-tip">
      <template #title>
        凭据邮件（创建用户 / 重置密码的「邮件通知」）总是使用「第一条启用（is_active=true 且 id 最小）」的配置；多条同时启用时只有 id 最小的生效。密码/授权码加密存储，任何接口不回显。
      </template>
    </el-alert>

    <div class="table-section">
      <el-table v-loading="loading" :data="settings" stripe>
        <el-table-column prop="id" label="ID" width="70" />
        <el-table-column prop="name" label="显示名" min-width="130" show-overflow-tooltip />
        <el-table-column label="SMTP 服务器" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">{{ row.host }}:{{ row.port }}</template>
        </el-table-column>
        <el-table-column label="加密方式" width="110">
          <template #default="{ row }">
            <el-tag size="small" effect="plain" :type="SECURITY_TAG_TYPES[row.security_mode] || 'info'">
              {{ SECURITY_LABELS[row.security_mode] || row.security_mode }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="username" label="发件地址" min-width="180" show-overflow-tooltip />
        <el-table-column label="发件显示名" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">{{ row.from_name || '-' }}</template>
        </el-table-column>
        <el-table-column label="启用" width="80">
          <template #default="{ row }">
            <!-- 非受控开关（:model-value）：成功后 reload 刷新，失败 reload 即回滚显示 -->
            <el-switch
              :model-value="row.is_active"
              @change="(val) => handleToggleActive(row, val)"
            />
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="170">
          <template #default="{ row }">{{ formatDate(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button size="small" text type="primary" @click="openTestDialog(row)">测试发信</el-button>
            <el-button size="small" text type="primary" @click="openEditDialog(row)">编辑</el-button>
            <el-button size="small" text type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="72" description="暂无发信配置；创建并启用后，用户表单的「邮件通知」才会实际发信" />
        </template>
      </el-table>

      <div class="pagination-bar">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="perPage"
          :total="total"
          :page-sizes="[20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="fetchSettings"
          @current-change="fetchSettings"
        />
      </div>
    </div>

    <!-- 创建/编辑对话框 -->
    <el-dialog
      v-model="dialogVisible"
      :title="isEdit ? '编辑发信配置' : '新建发信配置'"
      width="560px"
      @open="initForm"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-form-item label="显示名" prop="name" :error="fieldErrors.name">
          <el-input v-model="form.name" maxlength="64" placeholder="如：默认发信账号" />
        </el-form-item>
        <el-form-item label="SMTP 服务器" prop="host" :error="fieldErrors.host">
          <el-input v-model="form.host" maxlength="256" placeholder="如：smtp.example.com" />
        </el-form-item>
        <el-form-item label="端口" prop="port" :error="fieldErrors.port">
          <el-input-number v-model="form.port" :min="1" :max="65535" :step="1" step-strictly controls-position="right" />
        </el-form-item>
        <el-form-item label="加密方式" prop="security_mode" :error="fieldErrors.security_mode">
          <el-radio-group v-model="form.security_mode">
            <el-radio value="ssl">SSL（常用 465）</el-radio>
            <el-radio value="starttls">STARTTLS（常用 587）</el-radio>
            <el-radio value="none">不加密（仅内网）</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="发件地址" prop="username" :error="fieldErrors.username">
          <el-input v-model="form.username" maxlength="256" placeholder="SMTP 登录用户名，即发件 From 地址（QQ 等邮箱要求两者一致）" />
        </el-form-item>
        <el-form-item label="密码/授权码" prop="password" :error="fieldErrors.password">
          <el-input
            v-model="form.password"
            type="password"
            show-password
            maxlength="256"
            autocomplete="new-password"
            :placeholder="isEdit ? '留空则保持不变' : 'SMTP 密码或授权码（如 QQ 邮箱授权码）'"
          />
        </el-form-item>
        <el-form-item label="发件显示名" prop="from_name" :error="fieldErrors.from_name">
          <el-input v-model="form.from_name" maxlength="128" placeholder="可选；编辑时清空 = 移除显示名（From 退回纯发件地址）" />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="form.is_active" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitLoading" @click="handleSave">
          {{ isEdit ? '保存' : '创建' }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 测试发信对话框：同步接口，失败 400 的中文原因由拦截器 toast，这里保持弹窗供修改重试 -->
    <el-dialog
      v-model="testVisible"
      :title="`测试发信 - ${testRow?.name || ''}`"
      width="480px"
      @open="initTestForm"
    >
      <el-form ref="testFormRef" :model="testForm" :rules="testRules" label-width="70px">
        <el-form-item label="收件人" prop="to" :error="testFieldErrors.to">
          <el-input v-model="testForm.to" maxlength="256" placeholder="收件邮箱地址" />
        </el-form-item>
        <el-form-item label="主题" :error="testFieldErrors.subject">
          <el-input v-model="testForm.subject" maxlength="200" placeholder="缺省：[InteTool] SMTP 测试邮件" />
        </el-form-item>
        <el-form-item label="正文" :error="testFieldErrors.content">
          <el-input
            v-model="testForm.content"
            type="textarea"
            :rows="3"
            maxlength="2000"
            show-word-limit
            placeholder="可选，纯文本；缺省用固定测试文案"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="testVisible = false">取消</el-button>
        <el-button type="primary" :loading="testLoading" @click="handleTest">发送测试邮件</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { Plus, Refresh } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import smtpApi from '../services/smtpApi'
import { useFieldErrors } from '../utils/formErrors'

// Phase 3：两个表单各持一份字段错误映射（发信配置 / 测试发信）
const { fieldErrors, applyApiError, clearFieldErrors } = useFieldErrors()
const { fieldErrors: testFieldErrors, applyApiError: applyTestError, clearFieldErrors: clearTestErrors } = useFieldErrors()

// SMTP 发信配置管理（后端 0d334c1，docs/smtp_api.md）：仅 admin。
// 密码/授权码只写入不回显：编辑表单密码留空 = 不修改（空串后端忽略）；
// from_name 编辑时清空 = 显式传 null（发件 From 退回纯用户名）。

const SECURITY_LABELS = { ssl: 'SSL', starttls: 'STARTTLS', none: '不加密' }
// 不加密标红提示：明文传输凭据，只应出现在内网自架 relay
const SECURITY_TAG_TYPES = { ssl: 'success', starttls: 'primary', none: 'danger' }

const settings = ref([])
const loading = ref(false)
const page = ref(1)
const perPage = ref(20)
const total = ref(0)

const formatDate = (value) => (value ? new Date(value).toLocaleString('zh-CN') : '-')

const fetchSettings = async () => {
  loading.value = true
  try {
    const res = await smtpApi.getSettings({ page: page.value, per_page: perPage.value })
    settings.value = res.data.items || []
    total.value = res.data.pagination?.total || 0
  } catch (error) {
    // 403（非 admin）等错误由拦截器统一 toast，这里只做状态清理
    console.error('加载 SMTP 发信配置失败:', error)
    settings.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

// ---- 创建 / 编辑 ----
const dialogVisible = ref(false)
const isEdit = ref(false)
const editRow = ref(null)
const submitLoading = ref(false)
const formRef = ref()

const form = reactive({
  name: '',
  host: '',
  port: 465,
  security_mode: 'ssl',
  username: '',
  password: '',
  from_name: '',
  is_active: true
})

// password 创建必填、编辑留空 = 不修改（smtp_api.md §0.1 校验规则）
const validatePassword = (rule, value, callback) => {
  if (!isEdit.value && !value) {
    callback(new Error('请输入密码/授权码'))
  } else if (value && value.length > 256) {
    callback(new Error('密码/授权码不能超过 256 个字符'))
  } else {
    callback()
  }
}

const rules = {
  name: [
    { required: true, whitespace: true, message: '请输入显示名', trigger: 'blur' },
    { max: 64, message: '显示名不能超过 64 个字符', trigger: 'blur' }
  ],
  host: [
    { required: true, whitespace: true, message: '请输入 SMTP 服务器地址', trigger: 'blur' },
    { max: 256, message: '服务器地址不能超过 256 个字符', trigger: 'blur' }
  ],
  port: [{ required: true, type: 'integer', min: 1, max: 65535, message: '端口范围 1-65535', trigger: 'blur' }],
  username: [
    { required: true, whitespace: true, message: '请输入发件地址（SMTP 登录用户名）', trigger: 'blur' },
    { max: 256, message: '发件地址不能超过 256 个字符', trigger: 'blur' }
  ],
  password: [{ validator: validatePassword, trigger: 'blur' }],
  from_name: [{ max: 128, message: '发件显示名不能超过 128 个字符', trigger: 'blur' }]
}

const openCreateDialog = () => {
  isEdit.value = false
  editRow.value = null
  dialogVisible.value = true
}

const openEditDialog = (row) => {
  isEdit.value = true
  editRow.value = row
  dialogVisible.value = true
}

// @open 时初始化：编辑预填行数据（密码永不回显，恒为空 = 不修改）
const initForm = () => {
  clearFieldErrors()
  formRef.value?.clearValidate()
  if (isEdit.value && editRow.value) {
    Object.assign(form, {
      name: editRow.value.name,
      host: editRow.value.host,
      port: editRow.value.port,
      security_mode: editRow.value.security_mode,
      username: editRow.value.username,
      password: '',
      from_name: editRow.value.from_name || '',
      is_active: editRow.value.is_active
    })
  } else {
    Object.assign(form, {
      name: '',
      host: '',
      port: 465,
      security_mode: 'ssl',
      username: '',
      password: '',
      from_name: '',
      is_active: true
    })
  }
}

const handleSave = async () => {
  if (!formRef.value) return
  try {
    await formRef.value.validate()
  } catch (error) {
    console.error('SMTP 配置表单校验失败:', error)
    return
  }
  submitLoading.value = true
  try {
    if (isEdit.value) {
      // 部分更新：password 仅在填写时携带（空串后端也会忽略，双保险不传）；
      // from_name 显式传值，空串 = 清空显示名（后端按 null 处理）
      const payload = {
        name: form.name.trim(),
        host: form.host.trim(),
        port: form.port,
        security_mode: form.security_mode,
        username: form.username.trim(),
        from_name: form.from_name.trim(),
        is_active: form.is_active
      }
      if (form.password) payload.password = form.password
      await smtpApi.updateSetting(editRow.value.id, payload)
      ElMessage.success('发信配置已更新')
    } else {
      const payload = {
        name: form.name.trim(),
        host: form.host.trim(),
        port: form.port,
        security_mode: form.security_mode,
        username: form.username.trim(),
        password: form.password,
        is_active: form.is_active
      }
      if (form.from_name.trim()) payload.from_name = form.from_name.trim()
      await smtpApi.createSetting(payload)
      ElMessage.success('发信配置已创建')
    }
    dialogVisible.value = false
    fetchSettings()
  } catch (error) {
    // 提示已由拦截器弹出（400 校验/业务错透传中文 message）；保持弹窗供修改重试
    applyApiError(error)
    console.error('保存 SMTP 发信配置失败:', error)
  } finally {
    submitLoading.value = false
  }
}

// 行内启用开关：单字段 PUT，成功后 reload（选取规则依赖 id 序，列表要刷新 updated_at）
const handleToggleActive = async (row, val) => {
  try {
    await smtpApi.updateSetting(row.id, { is_active: val })
    ElMessage.success(val ? '已启用' : '已停用')
  } catch (error) {
    console.error('切换启用状态失败:', error)
  } finally {
    // 成功刷新数据，失败 reload 回滚开关显示（非受控写法）
    fetchSettings()
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(
      `确定删除发信配置「${row.name}」吗？硬删除不可恢复；若它是当前生效配置，凭据邮件将改用下一条启用的配置（无则停发）。`,
      '确认删除',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    )
    await smtpApi.deleteSetting(row.id)
    ElMessage.success('已删除')
    fetchSettings()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除 SMTP 发信配置失败:', error)
    }
  }
}

// ---- 测试发信 ----
const testVisible = ref(false)
const testRow = ref(null)
const testLoading = ref(false)
const testFormRef = ref()
const testForm = reactive({ to: '', subject: '', content: '' })

const testRules = {
  to: [
    { required: true, message: '请输入收件邮箱', trigger: 'blur' },
    { type: 'email', message: '收件邮箱格式不正确', trigger: 'blur' }
  ]
}

const openTestDialog = (row) => {
  testRow.value = row
  testVisible.value = true
}

const initTestForm = () => {
  clearTestErrors()
  testFormRef.value?.clearValidate()
  Object.assign(testForm, { to: '', subject: '', content: '' })
}

const handleTest = async () => {
  if (!testFormRef.value) return
  try {
    await testFormRef.value.validate()
  } catch (error) {
    console.error('测试发信表单校验失败:', error)
    return
  }
  testLoading.value = true
  try {
    const payload = { to: testForm.to.trim() }
    if (testForm.subject.trim()) payload.subject = testForm.subject.trim()
    if (testForm.content.trim()) payload.content = testForm.content.trim()
    const res = await smtpApi.testSetting(testRow.value.id, payload)
    ElMessage.success(`测试邮件已发送至 ${res.data?.to || payload.to}`)
    testVisible.value = false
  } catch (error) {
    // 失败 400 的中文原因（认证失败/被拒/超时/无法连接）已由拦截器 toast；保持弹窗供修改重试
    applyTestError(error)
    console.error('测试发信失败:', error)
  } finally {
    testLoading.value = false
  }
}

onMounted(fetchSettings)
</script>

<style scoped>
.page-tip {
  margin-bottom: var(--it-space-md);
}

.table-section {
  background: var(--it-bg-card);
  border: 1px solid var(--it-border-lighter);
  border-radius: var(--it-radius-base);
  box-shadow: var(--it-shadow-card);
  padding: var(--it-space-lg);
}

.pagination-bar {
  display: flex;
  justify-content: flex-end;
  margin-top: var(--it-space-md);
}
</style>
