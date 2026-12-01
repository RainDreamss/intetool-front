import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export const useUserStore = defineStore('user', () => {
  // 状态
  const currentUser = ref(null)
  const isAuthenticated = ref(false)

  // 计算属性
  const userInfo = computed(() => currentUser.value)
  
  const userRole = computed(() => {
    return currentUser.value?.role || ''
  })
  
  const isAdmin = computed(() => {
    const role = userRole.value
    return role === 'admin' || role === 'administrator' || role === 'super_admin'
  })
  
  const isOperator = computed(() => {
    const role = userRole.value
    return role === 'operator' || role === 'oper'
  })
  
  const userName = computed(() => {
    return currentUser.value?.name || currentUser.value?.username || ''
  })
  
  const userAvatar = computed(() => {
    // 如果有头像URL就使用，否则使用默认头像
    return currentUser.value?.avatar || ''
  })

  // 方法
  const setUser = (userInfo) => {
    currentUser.value = userInfo
    isAuthenticated.value = true
    
    // 同步保存到localStorage
    if (userInfo) {
      localStorage.setItem('currentUser', JSON.stringify(userInfo))
    }
  }

  const clearUser = () => {
    currentUser.value = null
    isAuthenticated.value = false
    localStorage.removeItem('currentUser')
  }

  const updateUser = (userInfo) => {
    if (currentUser.value) {
      currentUser.value = { ...currentUser.value, ...userInfo }
      localStorage.setItem('currentUser', JSON.stringify(currentUser.value))
    }
  }

  const initUser = () => {
    try {
      const savedUser = localStorage.getItem('currentUser')
      if (savedUser) {
        const userInfo = JSON.parse(savedUser)
        setUser(userInfo)
      }
    } catch (error) {
      console.error('初始化用户信息失败:', error)
      clearUser()
    }
  }

  return {
    // 状态
    currentUser,
    isAuthenticated,
    
    // 计算属性
    userInfo,
    userRole,
    isAdmin,
    isOperator,
    // 其他属性...
    userName,
    userAvatar,
    
    // 方法
    setUser,
    clearUser,
    updateUser,
    initUser
  }
})