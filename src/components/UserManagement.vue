<template>
  <div class="it-page">
    <div class="it-page-header">
      <h2 class="it-page-title">用户管理</h2>
      <div class="it-card-actions">
        <el-button type="primary" @click="showCreateDialog = true">
          <el-icon><Plus /></el-icon>
          创建用户
        </el-button>
      </div>
    </div>

    <!-- 搜索和筛选 -->
    <div class="search-section">
      <el-input
        v-model="searchForm.username"
        placeholder="搜索用户名"
        clearable
        @input="handleSearch"
        style="width: 200px; margin-right: 16px;"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>

      <el-input
        v-model="searchForm.usernick"
        placeholder="搜索用户昵称"
        clearable
        @input="handleSearch"
        style="width: 200px; margin-right: 16px;"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>
      
      <el-select
        v-model="searchForm.role"
        placeholder="角色筛选"
        filterable
        clearable
        @change="handleSearch"
        style="width: 150px; margin-right: 16px;"
      >
        <el-option label="全部角色" value="" />
        <el-option label="普通用户" value="user" />
        <el-option label="操作员" value="oper" />
        <el-option label="管理员" value="admin" />
      </el-select>
      
      <el-select
        v-model="searchForm.is_active"
        placeholder="状态筛选"
        filterable
        clearable
        @change="handleSearch"
        style="width: 150px;"
      >
        <el-option label="全部状态" value="" />
        <el-option label="正常" :value="true" />
        <el-option label="禁用" :value="false" />
      </el-select>
    </div>

    <!-- 用户列表 -->
    <div class="table-section">
      <el-table
        v-loading="loading"
        :data="userList"
        style="width: 100%"
        :row-class-name="getRowClassName"
      >
        <el-table-column type="index" label="序号" width="80" />
        <el-table-column prop="username" label="用户名" width="120" />
        <el-table-column prop="usernick" label="昵称" width="120" />
        <el-table-column prop="email" label="邮箱" min-width="150" />
        <el-table-column label="角色" width="100">
          <template #default="{ row }">
            <el-tag :type="getRoleTagType(row.role)">
              {{ getRoleText(row.role) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.is_active ? 'success' : 'danger'">
              {{ row.is_active ? '正常' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="descript" label="描述" min-width="120" />
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button 
              size="small" 
              @click="handleEditUser(row)"
            >
              编辑
            </el-button>
            <el-button 
              size="small" 
              type="warning"
              @click="handleResetPassword(row)"
            >
              重置密码
            </el-button>
            <el-dropdown @command="(command) => handleMoreActions(command, row)">
              <el-button size="small">
                更多
                <el-icon class="el-icon--right"><ArrowDown /></el-icon>
              </el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="toggle-status">
                    {{ row.is_active ? '禁用' : '启用' }}
                  </el-dropdown-item>
                  <el-dropdown-item command="delete" divided>
                    删除用户
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </template>
        </el-table-column>
      </el-table>

      <!-- 分页 -->
      <div class="pagination-section">
        <el-pagination
          v-model:current-page="pagination.current"
          v-model:page-size="pagination.size"
          :page-sizes="[10, 20, 50, 100]"
          :small="false"
          :disabled="loading"
          :background="true"
          layout="total, sizes, prev, pager, next, jumper"
          :total="pagination.total"
          @size-change="handleSizeChange"
          @current-change="handleCurrentChange"
        />
      </div>
    </div>

    <!-- 创建/编辑用户对话框 -->
    <el-dialog
      v-model="showCreateDialog"
      :title="isEditMode ? '编辑用户' : '创建用户'"
      width="600px"
      :before-close="handleCloseDialog"
    >
      <el-form
        ref="userFormRef"
        :model="userForm"
        :rules="userRules"
        label-width="100px"
      >
        <el-form-item label="用户名" prop="username" :error="fieldErrors.username">
          <el-input
            v-model="userForm.username"
            :disabled="isEditMode"
            placeholder="请输入用户名"
          />
        </el-form-item>
        
        <el-form-item label="昵称" prop="usernick" :error="fieldErrors.usernick">
          <el-input
            v-model="userForm.usernick"
            placeholder="请输入昵称"
          />
        </el-form-item>
        
        <el-form-item label="邮箱" prop="email" :error="fieldErrors.email">
          <el-input
            v-model="userForm.email"
            placeholder="请输入邮箱地址"
          />
        </el-form-item>
        
        <el-form-item label="角色" prop="role" :error="fieldErrors.role">
          <el-select v-model="userForm.role" placeholder="请选择角色" style="width: 100%;">
            <el-option label="普通用户" value="user" />
            <el-option label="操作员" value="oper" />
            <el-option label="管理员" value="admin" />
          </el-select>
        </el-form-item>
        
        <el-form-item label="描述" :error="fieldErrors.descript">
          <el-input
            v-model="userForm.descript"
            type="textarea"
            :rows="3"
            placeholder="请输入用户描述"
            maxlength="200"
            show-word-limit
          />
        </el-form-item>
        
        <el-form-item
          v-if="!isEditMode"
          label="密码"
          prop="password"
          :error="fieldErrors.password"
        >
          <div style="display: flex; gap: 10px;">
            <el-input
              v-model="userForm.password"
              type="password"
              placeholder="请输入密码或点击生成"
              show-password
              style="flex: 1;"
            />
            <el-button type="primary" @click="handleGeneratePassword">
              自动生成
            </el-button>
          </div>
        </el-form-item>
        
        <!-- 凭据邮件通知（后端 0d334c1）：默认不勾选，勾选偏好由 localStorage 记忆 -->
        <el-form-item v-if="!isEditMode" label="邮件通知">
          <el-checkbox
            v-model="notifyEmailCreate"
            :disabled="!userForm.email"
            @change="persistNotifyPref"
          >
            将账号与初始密码发送到用户邮箱
          </el-checkbox>
          <div class="notify-hint">
            {{ userForm.email ? '使用「SMTP 发信配置」中第一条启用的发信账号发送' : '需先填写邮箱地址' }}
          </div>
        </el-form-item>

        <!-- <el-form-item label="状态" prop="is_active">
          <el-switch
            v-model="userForm.is_active"
            active-text="启用"
            inactive-text="禁用"
          />
        </el-form-item> -->
      </el-form>
      
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="handleCloseDialog">取消</el-button>
          <el-button 
            type="primary" 
            :loading="dialogLoading" 
            @click="handleSaveUser"
          >
            {{ isEditMode ? '更新' : '创建' }}
          </el-button>
        </span>
      </template>
    </el-dialog>

    <!-- 重置密码对话框 -->
    <el-dialog
      v-model="showResetPasswordDialog"
      title="重置用户密码"
      width="500px"
    >
      <p>确定要重置用户 <strong>{{ selectedUser?.username }}</strong> 的密码吗？</p>
      <p>新密码将通过系统安全策略自动生成。</p>
      <!-- 凭据邮件通知（后端 0d334c1）：默认不勾选，勾选偏好由 localStorage 记忆 -->
      <el-checkbox
        v-model="notifyEmailReset"
        :disabled="!selectedUser?.email"
        class="notify-checkbox"
        @change="persistNotifyPref"
      >
        将新密码发送到用户邮箱
      </el-checkbox>
      <p class="notify-hint">
        {{ selectedUser?.email ? '使用「SMTP 发信配置」中第一条启用的发信账号发送' : '该用户未配置邮箱，无法发送凭据邮件' }}
      </p>
      
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="showResetPasswordDialog = false">取消</el-button>
          <el-button 
            type="warning" 
            :loading="resetLoading" 
            @click="confirmResetPassword"
          >
            确认重置
          </el-button>
        </span>
      </template>
    </el-dialog>

    <!-- 重置密码成功对话框 -->
    <el-dialog
      v-model="showResetSuccessDialog"
      title="密码重置成功"
      width="500px"
    >
      <div class="password-result">
        <p><strong>地址：</strong>{{ resetResult.address }}</p>
        <p><strong>账号：</strong>{{ resetResult.username }}</p>
        <p><strong>密码：</strong>{{ resetResult.password }}</p>
        <p><strong>邮箱：</strong>{{ resetResult.email }}</p>
      </div>
      
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="showResetSuccessDialog = false">关闭</el-button>
          <el-button type="primary" @click="copyResetResult">
            <el-icon><DocumentCopy /></el-icon>
            一键复制
          </el-button>
        </span>
      </template>
    </el-dialog>

    <!-- 创建用户成功对话框 -->
    <el-dialog
      v-model="showCreateSuccessDialog"
      title="用户创建成功"
      width="500px"
    >
      <div class="password-result">
        <p><strong>地址：</strong>{{ createResult.address }}</p>
        <p><strong>账号：</strong>{{ createResult.username }}</p>
        <p><strong>密码：</strong>{{ createResult.password }}</p>
        <p><strong>邮箱：</strong>{{ createResult.email }}</p>
      </div>
      
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="showCreateSuccessDialog = false">关闭</el-button>
          <el-button type="primary" @click="copyCreateResult">
            <el-icon><DocumentCopy /></el-icon>
            一键复制
          </el-button>
        </span>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
// eslint-disable-next-line no-unused-vars
import { ref, reactive, onMounted, onBeforeUnmount } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Search, ArrowDown, DocumentCopy } from '@element-plus/icons-vue'
import userApi from '../services/userApi'
import { useFieldErrors } from '../utils/formErrors'

// Phase 3：后端 Validation_Error 字段级标红（:error 绑到 el-form-item）
const { fieldErrors, applyApiError, clearFieldErrors } = useFieldErrors()

// 响应式数据
const loading = ref(false)
const dialogLoading = ref(false)
const resetLoading = ref(false)

// 对话框状态
const showCreateDialog = ref(false)
const showResetPasswordDialog = ref(false)
const showResetSuccessDialog = ref(false)
const showCreateSuccessDialog = ref(false)
const isEditMode = ref(false)
const selectedUser = ref(null)

// ---- 凭据邮件通知（后端 0d334c1：notify_email 默认 false，偏好由前端记忆）----
// 用户第一次手动勾选/取消后写 localStorage，下次打开表单沿用；读不到保持默认关。
// @change 只在手动交互时触发，程序性赋值（打开重置框时按有无邮箱修正初值）不会污染已存偏好
const NOTIFY_PREF_KEY = 'intetool_notify_email_pref'
const loadNotifyPref = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(NOTIFY_PREF_KEY))
    return { create: !!raw?.create, reset: !!raw?.reset }
  } catch {
    return { create: false, reset: false }
  }
}
const notifyPref = loadNotifyPref()
const notifyEmailCreate = ref(notifyPref.create)
const notifyEmailReset = ref(notifyPref.reset)
const persistNotifyPref = () => {
  notifyPref.create = notifyEmailCreate.value
  notifyPref.reset = notifyEmailReset.value
  try {
    localStorage.setItem(NOTIFY_PREF_KEY, JSON.stringify(notifyPref))
  } catch (error) {
    // 存储不可用（隐私模式等）时降级为仅本次会话内记忆
    console.error('保存邮件通知偏好失败:', error)
  }
}

// email_notification 仅在 notify_email=true 时出现；sent/skipped/failed 三种结果下
// 用户创建/密码重置本身都已成功（HTTP 201/200），failed 绝不能当接口失败处理
const showEmailNotifyResult = (notification) => {
  if (!notification) return
  if (notification.status === 'sent') {
    ElMessage.success('凭据邮件已发送')
  } else if (notification.status === 'skipped') {
    ElMessage.warning(`凭据邮件未发送：${notification.reason || '未知原因'}`)
  } else if (notification.status === 'failed') {
    ElMessage.warning(`凭据邮件发送失败：${notification.reason || '未知原因'}（用户操作本身已成功）`)
  }
}

// 重置密码和创建用户的结果
const resetResult = reactive({
  // 访问地址取当前站点 origin，不硬编码任何环境地址
  address: window.location.origin,
  username: '',
  password: '',
  email: ''
})

const createResult = reactive({
  // 访问地址取当前站点 origin，不硬编码任何环境地址
  address: window.location.origin,
  username: '',
  password: '',
  email: ''
})

// 表单引用
const userFormRef = ref()

// 用户列表数据
const userList = ref([])
const searchForm = reactive({
  username: '',
  usernick: '',
  role: '',
  is_active: ''
})

// 分页数据
const pagination = reactive({
  current: 1,
  size: 20,
  total: 0
})

// 用户表单数据
const userForm = reactive({
  username: '',
  usernick: '',
  email: '',
  role: 'user',
  descript: '',
  password: ''
})

// 表单验证规则
const userRules = {
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { min: 3, max: 20, message: '用户名长度在 3 到 20 个字符', trigger: 'blur' },
    { pattern: /^[a-zA-Z][a-zA-Z0-9_]*$/, message: '用户名须以字母开头，只能包含字母、数字和下划线', trigger: 'blur' }
  ],
  usernick: [
    { required: true, message: '请输入昵称', trigger: 'blur' },
    { min: 2, max: 20, message: '昵称长度在 2 到 20 个字符', trigger: 'blur' }
  ],
  email: [
    { required: true, message: '请输入邮箱地址', trigger: 'blur' },
    { type: 'email', message: '请输入正确的邮箱地址', trigger: 'blur' }
  ],
  role: [
    { required: true, message: '请选择角色', trigger: 'change' }
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 8, max: 20, message: '密码长度在 8 到 20 个字符', trigger: 'blur' },
    { 
      pattern: /^(?=.*[a-z])(?=.*[A-Z])|(?=.*[a-z])(?=.*\d)|(?=.*[a-z])(?=.*[!@#$%^&*(),.?":{}|<>])|(?=.*[A-Z])(?=.*\d)|(?=.*[A-Z])(?=.*[!@#$%^&*(),.?":{}|<>])|(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>])/, 
      message: '密码必须包含大写、小写、数字、符号中的任意两种', 
      trigger: 'blur' 
    }
  ]
}

// 加载用户列表
const loadUserList = async () => {
  try {
    loading.value = true

    const params = {
      page: pagination.current,
      per_page: pagination.size,
      username: searchForm.username.trim(),
      usernick: searchForm.usernick.trim(),
      role: searchForm.role
    }

    // 状态值非空才传，空值会被后端 400 Invalid_Params
    if (searchForm.is_active !== '' && searchForm.is_active !== null && searchForm.is_active !== undefined) {
      params.is_active = searchForm.is_active
    }
    
    const response = await userApi.getUsers(params)
    console.log('获取用户列表成功:', response)
    
    if (response.data && response.data.items) {
      userList.value = response.data.items || []
      pagination.total = response.data.pagination.total || 0
    }
  } catch (error) {
    console.error('获取用户列表失败:', error)
  } finally {
    loading.value = false
  }
}

// 搜索处理
const handleSearch = () => {
  pagination.current = 1
  loadUserList()
}

// 分页处理
const handleSizeChange = (size) => {
  pagination.size = size
  loadUserList()
}

const handleCurrentChange = (current) => {
  pagination.current = current
  loadUserList()
}

// 获取行样式类名
const getRowClassName = ({ row }) => {
  return row.is_active ? '' : 'disabled-row'
}

// 获取角色标签类型
const getRoleTagType = (role) => {
  switch (role) {
    case 'admin': return 'danger'
    case 'oper': return 'warning'
    case 'user': return 'info'
    default: return 'info'
  }
}

// 获取角色文本
const getRoleText = (role) => {
  switch (role) {
    case 'admin': return '管理员'
    case 'oper': return '操作员'
    case 'user': return '普通用户'
    default: return '未知'
  }
}

// 编辑用户
const handleEditUser = (user) => {
  selectedUser.value = user
  isEditMode.value = true
  clearFieldErrors()
  
  // 填充表单数据
  userForm.username = user.username
  userForm.usernick = user.usernick
  userForm.email = user.email
  userForm.role = user.role
  userForm.descript = user.descript || ''
  userForm.is_active = user.is_active
  
  showCreateDialog.value = true
}

// 重置密码
const handleResetPassword = (user) => {
  selectedUser.value = user
  // 初值 = 记忆偏好 && 该用户有邮箱（无邮箱时勾选框禁用，不展示「已勾选但不可用」的迷惑态）
  notifyEmailReset.value = notifyPref.reset && !!user.email
  showResetPasswordDialog.value = true
}

// 更多操作
const handleMoreActions = (command, user) => {
  selectedUser.value = user
  
  switch (command) {
    case 'toggle-status':
      handleToggleStatus(user)
      break
    case 'delete':
      handleDeleteUser(user)
      break
  }
}

// 切换用户状态
const handleToggleStatus = async (user) => {
  try {
    await ElMessageBox.confirm(
      `确定要${user.is_active ? '禁用' : '启用'}用户 ${user.username} 吗？`,
      '确认操作',
      {
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
    
    const response = await userApi.updateUser(user.id, {
      is_active: !user.is_active
    })
    
    console.log('切换用户状态成功:', response)
    ElMessage.success(`用户已${user.is_active ? '禁用' : '启用'}`)
    loadUserList()
    
  } catch (error) {
    if (error !== 'cancel') {
      console.error('切换用户状态失败:', error)
    }
  }
}

// 删除用户
const handleDeleteUser = async (user) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除用户 ${user.username} 吗？此操作不可恢复！`,
      '危险操作',
      {
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        type: 'error'
      }
    )
    
    const response = await userApi.deleteUser(user.id)
    
    console.log('删除用户成功:', response)
    ElMessage.success('用户已删除')
    loadUserList()
    
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除用户失败:', error)
    }
  }
}

// 保存用户
const handleSaveUser = async () => {
  if (!userFormRef.value) return
  try {
    await userFormRef.value.validate()
  } catch (error) {
    console.error('表单验证失败:', error)
    ElMessage.error('请填写正确的信息')
    return
  }

  try {
    // await userFormRef.value.validate()
    
    dialogLoading.value = true
    
    if (isEditMode.value) {
      // 编辑用户
      const response = await userApi.updateUser(selectedUser.value.id, {
        usernick: userForm.usernick,
        email: userForm.email,
        role: userForm.role,
        descript: userForm.descript,
        is_active: userForm.is_active
      })
      
      console.log('更新用户成功:', response)
      ElMessage.success('用户信息更新成功')
    } else {
      // 创建用户（notify_email=false 时后端行为与既往完全一致，响应不含 email_notification）
      const response = await userApi.createUser({
        username: userForm.username,
        password: userForm.password,
        usernick: userForm.usernick,
        email: userForm.email,
        role: userForm.role,
        descript: userForm.descript,
        notify_email: notifyEmailCreate.value
      })

      console.log('创建用户成功:', response)
      showEmailNotifyResult(response.data?.email_notification)

      // 设置创建结果
      createResult.username = userForm.username
      createResult.password = userForm.password
      createResult.email = userForm.email
      
      // 显示创建成功对话框
      showCreateSuccessDialog.value = true
    }
    
    handleCloseDialog()
    loadUserList()
    
  } catch (error) {
    applyApiError(error)
    console.error('保存用户失败:', error)
  } finally {
    dialogLoading.value = false
  }
}

// 确认重置密码
const confirmResetPassword = async () => {
  if (!selectedUser.value) return
  
  try {
    resetLoading.value = true
    
    // 生成随机密码
    const newPassword = generateRandomPassword()
    console.log('新密码:', newPassword)
    const response = await userApi.resetPassword(selectedUser.value.id, {
      new_password: newPassword,
      notify_email: notifyEmailReset.value
    })

    console.log('重置密码成功:', response)
    showEmailNotifyResult(response.data?.email_notification)
    
    // 设置重置结果
    resetResult.username = selectedUser.value.username
    resetResult.password = newPassword
    resetResult.email = selectedUser.value.email
    
    // 显示重置成功对话框
    showResetPasswordDialog.value = false
    showResetSuccessDialog.value = true
    
  } catch (error) {
    console.error('重置密码失败:', error)
  } finally {
    resetLoading.value = false
  }
}

// 复制重置密码结果
const copyResetResult = () => {
  const text = `地址：${resetResult.address}\n账号：${resetResult.username}\n密码：${resetResult.password}\n邮箱：${resetResult.email}`
  
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      ElMessage.success('复制成功')
    }).catch(() => {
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
      ElMessage.error('复制失败')
    } finally {
      document.body.removeChild(textarea)
    }
  }
}

// 复制创建用户结果
const copyCreateResult = () => {
  const text = `地址：${createResult.address}\n账号：${createResult.username}\n密码：${createResult.password}\n邮箱：${createResult.email}`
  
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      ElMessage.success('复制成功')
    }).catch(() => {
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
      ElMessage.error('复制失败')
    } finally {
      document.body.removeChild(textarea)
    }
  }
}

// 关闭对话框
const handleCloseDialog = () => {
  showCreateDialog.value = false
  isEditMode.value = false
  selectedUser.value = null
  clearFieldErrors()
  
  // 重置表单
  if (userFormRef.value) {
    userFormRef.value.resetFields()
  }
  
  // 清空表单数据
  Object.assign(userForm, {
    username: '',
    usernick: '',
    email: '',
    role: 'user',
    descript: '',
    password: '',
    is_active: true
  })
}

// 生成随机密码
const generateRandomPassword = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*'
  let password = ''
  for (let i = 0; i < 12; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return password
}

// 自动生成密码
const handleGeneratePassword = () => {
  userForm.password = generateRandomPassword()
  ElMessage.success('密码已自动生成')
}

// 组件挂载时加载数据
onMounted(() => {
  loadUserList()
  
  // 监听登录成功事件，重新获取数据
  window.addEventListener('login-success', handleLoginSuccess)
})

onBeforeUnmount(() => {
  // 移除登录成功事件监听
  window.removeEventListener('login-success', handleLoginSuccess)
})

// 处理登录成功事件
const handleLoginSuccess = () => {
  loadUserList()
}
</script>

<style scoped>
/* 页头全局类是「标题 + 说明」左对齐布局，这里覆盖为两端对齐以承载右侧「创建用户」按钮 */
.it-page-header {
  justify-content: space-between;
  align-items: center;
}

.search-section {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  padding: 20px;
  background-color: var(--it-bg-soft);
  border-radius: 8px;
}

.table-section {
  background-color: var(--it-bg-card);
  border-radius: 8px;
  padding: 20px;
  box-shadow: 0 2px 12px 0 rgba(0, 0, 0, 0.05);
}

.pagination-section {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.password-result {
  padding: 20px;
  background-color: var(--it-bg-soft);
  border-radius: 8px;
  line-height: 2;
}

/* 凭据邮件通知勾选框与提示（创建/重置两个对话框共用） */
.notify-checkbox {
  margin-top: 12px;
}

.notify-hint {
  font-size: var(--it-font-caption, 12px);
  color: var(--it-text-secondary);
  line-height: 1.5;
  margin-top: 4px;
}

.password-result p {
  margin: 8px 0;
}

:deep(.disabled-row) {
  background-color: var(--it-bg-soft);
  color: var(--it-text-placeholder);
}

:deep(.el-table__row) {
  cursor: pointer;
}

:deep(.el-dialog__body) {
  padding: 20px;
}
</style>