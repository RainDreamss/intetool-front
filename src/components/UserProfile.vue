<template>
  <div class="it-page user-profile">
    <div class="it-page-header">
      <h2 class="it-page-title">个人信息</h2>
      <p class="it-page-subtitle">管理您的个人信息和安全设置</p>
    </div>

    <div class="profile-content">
      <!-- 个人信息表单 -->
      <div class="profile-section">
        <h3>基本信息</h3>
        <el-form
          ref="profileFormRef"
          :model="profileForm"
          :rules="profileRules"
          label-width="100px"
          class="profile-form"
        >
          <el-form-item label="用户名" prop="username">
            <el-input 
              v-model="profileForm.username" 
              disabled
              placeholder="用户名不可修改"
            />
          </el-form-item>
          
          <el-form-item label="昵称" prop="usernick" :error="profileErrors.usernick">
            <el-input 
              v-model="profileForm.usernick" 
              placeholder="请输入昵称"
            />
          </el-form-item>
          
          <el-form-item label="邮箱" prop="email" :error="profileErrors.email">
            <el-input 
              v-model="profileForm.email" 
              placeholder="请输入邮箱地址"
            />
          </el-form-item>
          
          <el-form-item label="描述" :error="profileErrors.descript">
            <el-input
              v-model="profileForm.descript"
              type="textarea"
              :rows="3"
              placeholder="请输入个人描述"
              maxlength="200"
              show-word-limit
            />
          </el-form-item>
          
          <el-form-item>
            <el-button 
              type="primary" 
              :loading="profileLoading" 
              @click="updateProfile"
            >
              保存修改
            </el-button>
            <el-button @click="resetProfile">重置</el-button>
          </el-form-item>
        </el-form>
      </div>

      <!-- 密码修改表单 -->
      <div class="profile-section">
        <h3>修改密码</h3>
        <el-form
          ref="passwordFormRef"
          :model="passwordForm"
          :rules="passwordRules"
          label-width="100px"
          class="password-form"
        >
          <el-form-item label="当前密码" prop="old_password" :error="passwordErrors.old_password">
            <el-input
              v-model="passwordForm.old_password"
              type="password"
              placeholder="请输入当前密码"
              show-password
            />
          </el-form-item>
          
          <el-form-item label="新密码" prop="new_password" :error="passwordErrors.new_password">
            <el-input
              v-model="passwordForm.new_password"
              type="password"
              placeholder="请输入新密码"
              show-password
            />
          </el-form-item>
          
          <el-form-item label="确认密码" prop="confirm_password">
            <el-input
              v-model="passwordForm.confirm_password"
              type="password"
              placeholder="请再次输入新密码"
              show-password
            />
          </el-form-item>
          
          <el-form-item>
            <el-button 
              type="primary" 
              :loading="passwordLoading" 
              @click="changePassword"
            >
              修改密码
            </el-button>
            <el-button @click="resetPassword">重置</el-button>
          </el-form-item>
        </el-form>
      </div>
    </div>
  </div>
</template>

<script setup>
// eslint-disable-next-line no-unused-vars
import { ref, reactive, onMounted, computed } from 'vue'
// eslint-disable-next-line no-unused-vars
import { ElMessage, ElMessageBox } from 'element-plus'
import userApi from '../services/userApi'
import { useUserStore } from '../stores/userStore'
import { useFieldErrors } from '../utils/formErrors'

// Phase 3：两个表单各持一份字段错误映射（基本信息 / 修改密码）
const { fieldErrors: profileErrors, applyApiError: applyProfileError, clearFieldErrors: clearProfileErrors } = useFieldErrors()
const { fieldErrors: passwordErrors, applyApiError: applyPasswordError, clearFieldErrors: clearPasswordErrors } = useFieldErrors()

// 表单引用
const profileFormRef = ref()
const passwordFormRef = ref()

// 加载状态
const profileLoading = ref(false)
const passwordLoading = ref(false)

// 全局用户store
const userStore = useUserStore()

// 从全局store获取用户信息的计算属性
const currentUserInfo = computed(() => userStore.userInfo)

// 个人信息表单
const profileForm = reactive({
  username: '',
  usernick: '',
  email: '',
  descript: ''
})

// 密码表单
const passwordForm = reactive({
  old_password: '',
  new_password: '',
  confirm_password: ''
})

// 表单验证规则
const profileRules = {
  usernick: [
    { required: true, message: '请输入昵称', trigger: 'blur' },
    { min: 2, max: 20, message: '昵称长度在 2 到 20 个字符', trigger: 'blur' }
  ],
  email: [
    { required: true, message: '请输入邮箱地址', trigger: 'blur' },
    { type: 'email', message: '请输入正确的邮箱地址', trigger: 'blur' }
  ]
}

const passwordRules = {
  old_password: [
    { required: true, message: '请输入当前密码', trigger: 'blur' }
  ],
  new_password: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 8, max: 20, message: '密码长度在 8 到 20 个字符', trigger: 'blur' },
    { 
      pattern: /^(?=.*[a-z])(?=.*[A-Z])|(?=.*[a-z])(?=.*\d)|(?=.*[a-z])(?=.*[!@#$%^&*(),.?":{}|<>])|(?=.*[A-Z])(?=.*\d)|(?=.*[A-Z])(?=.*[!@#$%^&*(),.?":{}|<>])|(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>])/, 
      message: '密码必须包含大写、小写、数字、符号中的任意两种', 
      trigger: 'blur' 
    }
  ],
  confirm_password: [
    { required: true, message: '请确认新密码', trigger: 'blur' },
    {
      validator: (rule, value, callback) => {
        if (value !== passwordForm.new_password) {
          callback(new Error('两次输入密码不一致'))
        } else {
          callback()
        }
      },
      trigger: 'blur'
    }
  ]
}

// 加载用户信息
const loadUserInfo = async () => {
  try {
    // 优先从全局store获取用户信息
    if (currentUserInfo.value) {
      console.log('从全局store获取用户信息:', currentUserInfo.value)
      const userInfo = currentUserInfo.value
      profileForm.username = userInfo.username || ''
      profileForm.usernick = userInfo.name || userInfo.usernick || ''
      profileForm.email = userInfo.email || ''
      profileForm.descript = userInfo.descript || ''
      return
    }
    
    // 如果全局store中没有用户信息，则调用API获取
    console.log('全局store中无用户信息，调用API获取')
    const response = await userApi.getUserInfo()
    console.log('获取用户信息成功:', response)
    
    if (response.data) {
      profileForm.username = response.data.username || ''
      profileForm.usernick = response.data.usernick || ''
      profileForm.email = response.data.email || ''
      profileForm.descript = response.data.descript || ''
      
      // 将API返回的用户信息更新到全局store
      if (response.data.id) {
        userStore.updateUser(response.data)
      }
    }
  } catch (error) {
    console.error('获取用户信息失败:', error)
  }
}

// 更新个人信息
const updateProfile = async () => {
  if (!profileFormRef.value) return
  
  try {
    await profileFormRef.value.validate()
    
    profileLoading.value = true
    
    const response = await userApi.updateProfile({
      usernick: profileForm.usernick,
      email: profileForm.email,
      descript: profileForm.descript
    })
    
    console.log('更新个人信息成功:', response)
    ElMessage.success('个人信息更新成功')
    
    // 更新全局store中的用户信息
    if (response.data) {
      userStore.updateUser({
        ...currentUserInfo.value,
        usernick: profileForm.usernick,
        email: profileForm.email,
        descript: profileForm.descript
      })
    }
    
    // 刷新本地表单数据
    await loadUserInfo()
    
  } catch (error) {
    // validate 与接口共用 try：仅 ApiError 才提取字段错误
    if (error?.name === 'ApiError') applyProfileError(error)
    console.error('更新个人信息失败:', error)
  } finally {
    profileLoading.value = false
  }
}

// 重置个人信息表单
const resetProfile = () => {
  clearProfileErrors()
  if (profileFormRef.value) {
    profileFormRef.value.resetFields()
  }
  loadUserInfo()
}

// 修改密码
const changePassword = async () => {
  if (!passwordFormRef.value) return
  
  try {
    await passwordFormRef.value.validate()
    
    passwordLoading.value = true
    
    const response = await userApi.changePassword({
      old_password: passwordForm.old_password,
      new_password: passwordForm.new_password
    })
    
    console.log('修改密码成功:', response)
    ElMessage.success('密码修改成功，请重新登录')
    
    // 密码修改成功后，清除密码表单
    resetPassword()
    
    // 可选：提示用户重新登录
    setTimeout(() => {
      ElMessageBox.confirm(
        '密码修改成功，是否需要重新登录？',
        '提示',
        {
          confirmButtonText: '重新登录',
          cancelButtonText: '稍后',
          type: 'info'
        }
      ).then(() => {
        // 触发重新登录事件
        // 这里可以发送全局事件或重定向到登录页
        window.location.reload()
      })
    }, 1000)
    
  } catch (error) {
    // validate 与接口共用 try：仅 ApiError 才提取字段错误
    if (error?.name === 'ApiError') applyPasswordError(error)
    console.error('修改密码失败:', error)
  } finally {
    passwordLoading.value = false
  }
}

// 重置密码表单
const resetPassword = () => {
  clearPasswordErrors()
  if (passwordFormRef.value) {
    passwordFormRef.value.resetFields()
  }
}

// 组件挂载时加载用户信息
onMounted(() => {
  loadUserInfo()
})
</script>

<style scoped>
/* 表单页有意居中限宽：输入区在宽屏上不拉散，与骨架的全宽卡片页不同 */
.user-profile {
  max-width: 800px;
  margin: 0 auto;
}

.profile-content {
  display: flex;
  flex-direction: column;
  gap: 40px;
}

.profile-section {
  background: var(--it-bg-card);
  border-radius: 8px;
  padding: 24px;
  box-shadow: 0 2px 12px 0 rgba(0, 0, 0, 0.05);
}

.profile-section h3 {
  margin: 0 0 24px 0;
  color: var(--it-text-primary);
  font-size: 16px;
  font-weight: 600;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--it-border-lighter);
}

.profile-form,
.password-form {
  max-width: 500px;
}

:deep(.el-form-item__label) {
  font-weight: 500;
}

:deep(.el-input.is-disabled .el-input__wrapper) {
  background-color: var(--it-bg-soft);
}

@media (max-width: 768px) {
  .profile-section {
    padding: 16px;
  }
  
  .profile-form,
  .password-form {
    max-width: 100%;
  }
}
</style>