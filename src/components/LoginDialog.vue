<template>
  <el-dialog
    v-model="dialogVisible"
    title="用户登录"
    width="400px"
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    @keyup.enter="handleLogin"
  >
    <el-form ref="loginFormRef" :model="loginForm" :rules="rules" label-width="80px" @submit.prevent>
      <el-form-item label="用户名" prop="username">
        <el-input 
          v-model="loginForm.username" 
          placeholder="请输入用户名" 
          prefix-icon="el-icon-user"
          @keyup.enter="handleLogin"
        />
      </el-form-item>
      <el-form-item label="密码" prop="password">
        <el-input 
          v-model="loginForm.password" 
          type="password" 
          placeholder="请输入密码" 
          prefix-icon="el-icon-lock"
          show-password
          @keyup.enter="handleLogin"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" @click="handleLogin" :loading="loading">
          登录
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
// eslint-disable-next-line no-unused-vars
import { ref, reactive, computed } from 'vue'
import { ElMessage } from 'element-plus'
import userApi from '../services/userApi'
import { useUserStore } from '../stores/userStore'



// Props
// eslint-disable-next-line no-undef
const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  }
})

// Emits
// eslint-disable-next-line no-undef
const emit = defineEmits(['update:visible', 'login-success'])

// 全局用户store
const userStore = useUserStore()

// 响应式数据
const dialogVisible = computed({
  get: () => props.visible,
  set: (val) => emit('update:visible', val)
})

const loginFormRef = ref()
const loading = ref(false)
const loginForm = reactive({
  username: '',
  password: ''
})

const rules = reactive({
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' }
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' }
  ]
})

// 登录方法
const handleLogin = async () => {
  await loginFormRef.value.validate()
  loading.value = true
  
  try {
    // 发起登录请求
    const res = await userApi.login(loginForm)
    console.log('LoginDialog: 登录响应', res)
    
    // 解析API响应格式
    if (res.code !== 'success') {
      console.log('LoginDialog: 登录失败', res)
      throw new Error(res.message || '登录失败')
    }
    
    const { data } = res
    const { access_token, token_type, expires_in, user } = data
    
    // 构建完整的用户信息对象
    const userInfo = {
      id: user.id,
      username: user.username,
      name: user.usernick || user.username, // 优先显示昵称
      email: user.email,
      role: user.role,
      is_active: user.is_active,
      created_at: user.created_at,
      updated_at: user.updated_at,
      descript: user.descript,
      token: access_token,
      token_type: token_type,
      expires_in: expires_in
    }
    
    // 保存到 localStorage
    localStorage.setItem('authToken', access_token)
    localStorage.setItem('currentUser', JSON.stringify(userInfo))
    
    // 设置 cookie，过期时间根据 expires_in 计算
    if (expires_in) {
      const expirationDays = Math.ceil(expires_in / (24 * 60 * 60)) // 转换为天数
      const expirationDate = new Date()
      expirationDate.setTime(expirationDate.getTime() + (expirationDays * 24 * 60 * 60 * 1000))
      
      document.cookie = `token=${access_token}; expires=${expirationDate.toUTCString()}; path=/`
      document.cookie = `userName=${userInfo.name}; expires=${expirationDate.toUTCString()}; path=/`
      console.log(`Token将在 ${expirationDays} 天后过期`)
    } else {
      // 如果没有过期时间，设置默认7天
      const expirationDays = 7
      const expirationDate = new Date()
      expirationDate.setTime(expirationDate.getTime() + (expirationDays * 24 * 60 * 60 * 1000))
      
      document.cookie = `token=${access_token}; expires=${expirationDate.toUTCString()}; path=/`
      document.cookie = `userName=${userInfo.name}; expires=${expirationDate.toUTCString()}; path=/`
    }
    
    console.log('LoginDialog: 登录成功，用户信息已保存', userInfo)
    
    // 保存用户信息到全局store
    userStore.setUser(userInfo)
    
    // 立即关闭对话框并触发成功事件
    dialogVisible.value = false
    emit('login-success', userInfo)
    window.dispatchEvent(new CustomEvent('login-success', { detail: userInfo }))
    loading.value = false
    
  } catch (error) {
    console.error('LoginDialog: 登录失败', error)
    if (error.response?.status === 401) {
      ElMessage.error('用户名或密码错误')
    } else {
      ElMessage.error('登录失败，请重试')
    }
    loading.value = false
  }
}
</script>

<style scoped>
.dialog-footer {
  text-align: center;
}
</style>