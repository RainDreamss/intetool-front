<template>
  <el-container class="layout-container">
    <!-- 左侧侧边栏 -->
    <!-- 折叠宽 65px = 64px 内容 + 1px 右边框：el-aside 是 border-box，写 64 会让内容盒只剩 63，
         而 element-plus 折叠菜单恒 64 宽，多出的 1px 把 el-aside 的 overflow:auto 撑出横向滚动条 -->
    <el-aside :width="isCollapsed ? '65px' : '220px'" class="sidebar" :class="{ 'is-collapsed': isCollapsed }">
      <!-- Logo区域：折叠按钮常驻此行（展开靠右、折叠后居中），底部只留用户区 -->
      <div class="sidebar-header">
        <img v-show="!isCollapsed" class="logo-icon" src="@/assets/logo.png" alt="InteTool" />
        <span v-show="!isCollapsed" class="logo-text">InteTool</span>
        <div
          class="collapse-btn header-collapse"
          :title="isCollapsed ? '展开侧边栏' : '折叠侧边栏'"
          @click="toggleSidebar"
        >
          <el-icon>
            <Fold v-if="!isCollapsed" />
            <Expand v-else />
          </el-icon>
        </div>
      </div>

      <!-- 导航菜单 -->
      <el-menu
        :default-active="activeMenu"
        :default-openeds="defaultOpeneds"
        class="sidebar-menu"
        :collapse="isCollapsed"
        :collapse-transition="false"
        @select="handleMenuSelect"
      >
        <el-menu-item index="dashboard" @click="navigateToRoute('/dashboard')">
          <el-icon><DataAnalysis /></el-icon>
          <template #title>仪表盘</template>
        </el-menu-item>

        <!-- 云资源管理（全角色可见；页内写操作按角色与厂商禁用，配置管理仅 admin） -->
        <el-menu-item index="cloudResources" @click="navigateToRoute('/cloud-resources')">
          <el-icon><Box /></el-icon>
          <template #title>云资源管理</template>
        </el-menu-item>

        <!-- 一级菜单：监控工具（默认展开） -->
        <el-sub-menu index="monitorTools">
          <template #title>
            <el-icon><Monitor /></el-icon>
            <span>监控工具</span>
          </template>
          <!-- 共享带宽 -->
          <el-menu-item index="sharedBandwidth" @click="navigateToRoute('/shared-bandwidth')">
            <el-icon><Connection /></el-icon>
            <template #title>共享带宽</template>
          </el-menu-item>
          <!-- 邮件监控 -->
          <el-menu-item index="emailMonitor" @click="navigateToRoute('/email-monitor')">
            <el-icon><Message /></el-icon>
            <template #title>邮件监控</template>
          </el-menu-item>
        </el-sub-menu>

        <!-- 一级菜单：OP系统（对所有用户可见，内部Hosts管理再单独控制） -->
        <el-sub-menu index="opSystem">
          <template #title>
            <el-icon><Operation /></el-icon>
            <span>OP系统</span>
          </template>
          <!-- OP查询（普通用户可见） -->
          <el-menu-item index="opQuery" @click="navigateToRoute('/op-query')">
            <el-icon><Search /></el-icon>
            <template #title>OP查询</template>
          </el-menu-item>
          <!-- Hosts管理（仅非普通用户可见） -->
          <el-menu-item v-if="!isNormalUser && !isRestrictedUser" index="hostsManagement" @click="navigateToRoute('/hosts-management')">
            <el-icon><EditPen /></el-icon>
            <template #title>Hosts管理</template>
          </el-menu-item>
        </el-sub-menu>

        <!-- 一级菜单：云工具（仅管理员/运营可见） -->
        <el-sub-menu v-if="!isNormalUser && !isRestrictedUser" index="cloudTools">
          <template #title>
            <el-icon><Tools /></el-icon>
            <span>云工具</span>
          </template>
          <!-- 公网IP查询 -->
          <el-menu-item index="publicIP" @click="navigateToRoute('/public-ip')">
            <el-icon><Iphone /></el-icon>
            <template #title>公网IP查询</template>
          </el-menu-item>
          <!-- 子用户查询 -->
          <el-menu-item index="ramUserQuery" @click="navigateToRoute('/ram-user-query')">
            <el-icon><User /></el-icon>
            <template #title>子用户查询</template>
          </el-menu-item>
        </el-sub-menu>

        <!-- 其他菜单（仅非普通用户可见） -->
        <el-menu-item v-if="!isNormalUser && !isRestrictedUser" index="passwordGenerator" @click="navigateToRoute('/password-generator')">
          <el-icon><Lock /></el-icon>
          <template #title>密码生成器</template>
        </el-menu-item>
      </el-menu>

      <!-- 底部区域：仅用户入口；主题切换登录态收进头像下拉菜单 -->
      <div class="sidebar-footer">
        <!-- 用户信息 -->
        <el-dropdown v-if="isLoggedIn" v-model="dropdownVisible" trigger="click" @command="handleUserCommand">
          <div class="user-card">
            <el-avatar :size="32" :src="userAvatar">{{ (userName && userName.charAt(0)) || '未' }}</el-avatar>
            <div v-show="!isCollapsed" class="user-info">
              <span class="user-name">{{ userName }}</span>
              <span class="user-role">{{ isAdmin ? '管理员' : isOperator ? '运营' : '用户' }}</span>
            </div>
          </div>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="profile">个人信息</el-dropdown-item>
              <el-dropdown-item v-if="isAdmin || isOperator" command="userManagement">用户管理</el-dropdown-item>
              <el-dropdown-item v-if="isAdmin || isOperator" command="cloudAccountManagement">云账号管理</el-dropdown-item>
              <el-dropdown-item v-if="isAdmin || isOperator" command="groupManagement">分组管理</el-dropdown-item>
              <!-- SMTP 发信配置比其余后台项更严：仅 admin（后端 5 端点也全部仅 admin） -->
              <el-dropdown-item v-if="isAdmin" command="smtpSettings">SMTP 发信配置</el-dropdown-item>
              <!-- 主题切换：dark class 挂 html，token 表见 src/styles/theme.css -->
              <el-dropdown-item command="theme" divided>
                {{ themeState.mode === 'dark' ? '切换浅色模式' : '切换深色模式' }}
              </el-dropdown-item>
              <el-dropdown-item command="logout" divided>退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <div v-else class="user-card login-card" @click="handleShowLogin">
          <el-avatar :size="32">未</el-avatar>
          <div v-show="!isCollapsed" class="user-info">
            <span class="user-name">未登录</span>
            <span class="user-role">点击登录</span>
          </div>
        </div>
        <!-- 未登录没有用户菜单，主题切换保留独立按钮 -->
        <div
          v-if="!isLoggedIn"
          class="collapse-btn theme-btn"
          :title="themeState.mode === 'dark' ? '切换浅色模式' : '切换深色模式'"
          @click="toggleTheme"
        >
          <el-icon>
            <Sunny v-if="themeState.mode === 'dark'" />
            <Moon v-else />
          </el-icon>
        </div>
      </div>
    </el-aside>

    <!-- 主内容区域 -->
    <el-main class="main-content">
      <router-view />
    </el-main>
  </el-container>

  <!-- 登录弹窗 -->
  <LoginDialog v-model:visible="showLoginDialog" @login-success="handleLoginSuccess" />
</template>

<script setup>
import { ref, onMounted, onUnmounted, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { DataAnalysis, Monitor, Iphone, Message, EditPen, Connection, Lock, Search, User, Fold, Expand, Operation, Tools, Sunny, Moon, Box } from '@element-plus/icons-vue'
import { themeState, toggleTheme } from './utils/theme'
import { ElMessage } from 'element-plus'

import LoginDialog from './components/LoginDialog.vue'
import { useUserStore } from './stores/userStore'

const dropdownVisible = ref(false)
const showLoginDialog = ref(false)
const isCollapsed = ref(false)

const toggleSidebar = () => {
  isCollapsed.value = !isCollapsed.value
}

const userStore = useUserStore()

const isAdmin = computed(() => userStore.isAdmin)
const isOperator = computed(() => userStore.isOperator)
const isLoggedIn = computed(() => userStore.isAuthenticated)

const userName = computed(() => userStore.userInfo?.name || userStore.userName || '未登录')
const userAvatar = computed(() => userStore.userInfo?.avatar || '')

// 受限用户：未登录访客。可见范围与普通用户一致（仅监控工具 + OP查询）
// 原先这里还硬编码了指定用户名与用户 ID 的白名单，属公司特有逻辑，已移除。
// 如需按账号限制可见范围，应改为读取后端下发的权限字段，不要再写死账号。
const isRestrictedUser = computed(() => !isLoggedIn.value)

// 普通用户判断：已登录 + 非管理员 + 非运营 + 非受限用户
// 普通用户只开放：监控工具和OP查询
const isNormalUser = computed(() => {
  if (!isLoggedIn.value) return false
  if (isRestrictedUser.value) return false
  if (isAdmin.value || isOperator.value) return false
  return true
})

// 默认展开的子菜单
const defaultOpeneds = ['monitorTools', 'opSystem']

// 受限用户允许访问的路由白名单（与普通用户权限一致：监控工具 + OP查询 + 云资源管理）
// 云资源管理查询类接口全角色可用；未登录进入时接口 401 由拦截器统一弹登录框
const RESTRICTED_ALLOWED_PATHS = [
  '/shared-bandwidth',
  '/email-monitor',
  '/op-query',
  '/cloud-resources'
]

// 普通用户允许访问的路由白名单：监控工具 + OP查询 + 云资源管理
const NORMAL_USER_ALLOWED_PATHS = [
  '/shared-bandwidth',
  '/email-monitor',
  '/op-query',
  '/cloud-resources'
]

const route = useRoute()
const router = useRouter()

const activeMenu = ref('dashboard')

const getMenuIndexFromPath = (path) => {
  const pathToMenuMap = {
    '/dashboard': 'dashboard',
    '/shared-bandwidth': 'sharedBandwidth',
    '/public-ip': 'publicIP',
    '/email-monitor': 'emailMonitor',
    '/group-management': 'groupManagement',
    '/hosts-management': 'hostsManagement',
    '/password-generator': 'passwordGenerator',
    '/op-query': 'opQuery',
    '/cloud-account-management': 'cloudAccountManagement',
    '/ram-user-query': 'ramUserQuery',
    '/cloud-resources': 'cloudResources'
  }
  if (path === '/user-profile' || path === '/user-management' || path === '/smtp-settings') {
    return ''
  }
  return pathToMenuMap[path] || 'dashboard'
}

const navigateToRoute = (path) => {
  router.push(path)
}

const handleMenuSelect = (index) => {
  activeMenu.value = index
}

const handleUserCommand = (command) => {
  switch (command) {
    case 'profile':
      router.push('/user-profile')
      dropdownVisible.value = false
      break
    case 'userManagement':
      router.push('/user-management')
      dropdownVisible.value = false
      break
    case 'cloudAccountManagement':
      router.push('/cloud-account-management')
      dropdownVisible.value = false
      break
    case 'groupManagement':
      router.push('/group-management')
      dropdownVisible.value = false
      break
    case 'smtpSettings':
      router.push('/smtp-settings')
      dropdownVisible.value = false
      break
    case 'theme':
      toggleTheme()
      dropdownVisible.value = false
      break
    case 'logout':
      handleLogout()
      break
  }
}

const handleLogout = () => {
  ElMessage('已退出登录')
  userStore.clearUser()
  localStorage.removeItem('authToken')
  localStorage.removeItem('currentUser')
  document.cookie = 'token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;'
  document.cookie = 'userName=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;'
  dropdownVisible.value = false
  const currentPath = route.path
  if (currentPath === '/user-management' || currentPath === '/user-profile') {
    router.push('/dashboard')
  }
}

const handleLoginSuccess = (userInfo) => {
  console.log('handleLoginSuccess 被调用', userInfo)
  userStore.setUser(userInfo)
  if (userInfo.token) {
    localStorage.setItem('authToken', userInfo.token)
    localStorage.setItem('currentUser', JSON.stringify(userInfo))
  }
  const token = userInfo.token || localStorage.getItem('authToken')
  if (token) {
    const expirationDays = 7
    const expirationDate = new Date()
    expirationDate.setTime(expirationDate.getTime() + (expirationDays * 24 * 60 * 60 * 1000))
    document.cookie = `token=${token}; expires=${expirationDate.toUTCString()}; path=/`
    document.cookie = `userName=${userInfo.name}; expires=${expirationDate.toUTCString()}; path=/`
  }
  ElMessage.success('登录成功')
  window.dispatchEvent(new CustomEvent('login-success', { detail: userInfo }))
  // 登录成功后立即检查受限路由
  setTimeout(() => ensureRestrictedRoute(), 0)
}

const handleShowLogin = () => {
  if (!isLoggedIn.value) {
    showLoginDialog.value = true
  }
}

const handleShowLoginDialog = () => {
  showLoginDialog.value = true
}

onMounted(() => {
  checkLoginStatus()
  const initialMenu = getMenuIndexFromPath(route.path)
  activeMenu.value = initialMenu
  window.addEventListener('show-login-dialog', handleShowLoginDialog)
})

onUnmounted(() => {
  window.removeEventListener('show-login-dialog', handleShowLoginDialog)
})

watch(() => route.path, (newPath) => {
  const newMenu = getMenuIndexFromPath(newPath)
  activeMenu.value = newMenu
  if (!isLoggedIn.value && (newPath === '/user-management' || newPath === '/user-profile' || newPath === '/smtp-settings')) {
    showLoginDialog.value = true
    return
  }
  // 路由切换时受限用户也必须在白名单内
  ensureRestrictedRoute()
})

// 确保受限用户和普通用户停留在各自允许的路由内
const ensureRestrictedRoute = () => {
  const currentPath = route.path
  const dashboardAllowed = ['/dashboard', '/user-profile']
  
  // 受限用户路由检查
  if (isRestrictedUser.value) {
    const allowed = [...RESTRICTED_ALLOWED_PATHS, '/user-profile']
    if (!allowed.includes(currentPath) && !dashboardAllowed.includes(currentPath)) {
      router.replace(RESTRICTED_ALLOWED_PATHS[0])
    }
    return
  }
  
  // 普通用户路由检查
  if (isNormalUser.value) {
    const allowed = [...NORMAL_USER_ALLOWED_PATHS, '/user-profile']
    if (!allowed.includes(currentPath) && !dashboardAllowed.includes(currentPath)) {
      router.replace(NORMAL_USER_ALLOWED_PATHS[0])
    }
  }
}

const checkLoginStatus = () => {
  userStore.initUser()
  // 初始化后检查一次受限路由
  ensureRestrictedRoute()
}
</script>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html,
body,
#app {
  height: 100%;
}

.layout-container {
  height: 100vh;
  background-color: var(--it-bg-page);
}

/* 侧边栏 */
.sidebar {
  background-color: var(--it-bg-card);
  border-right: 1px solid var(--it-border-light);
  transition: width 0.28s ease;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* Logo区域 */
.sidebar-header {
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border-bottom: 1px solid var(--it-border-lighter);
  padding: 0 16px;
}

/* 品牌云朵图标：256px 透明底 PNG 缩放显示，见 src/assets/logo.png */
.logo-icon {
  width: 28px;
  height: 28px;
  flex-shrink: 0;
}

.logo-text {
  font-size: 18px;
  font-weight: 600;
  color: var(--it-text-primary);
  white-space: nowrap;
}

/* 导航菜单。边框与底色走 element-plus 官方变量，不用 !important 压组件库；
   --el-menu-level-padding 让二级菜单项缩进到 50px（20 基础 + 30 每级），取代写死 padding */
.sidebar-menu {
  flex: 1;
  border-right: none;
  padding: 8px;
  --el-menu-border-color: transparent;
  --el-menu-bg-color: transparent;
  --el-menu-level-padding: 30px;
}

.sidebar-menu .el-menu-item,
.sidebar-menu .el-sub-menu .el-sub-menu__title {
  height: 44px;
  line-height: 44px;
  margin: 4px 0;
  border-radius: 6px;
  color: var(--it-text-regular);
  font-size: 14px;
}

.sidebar-menu .el-menu-item .el-icon,
.sidebar-menu .el-sub-menu .el-sub-menu__title .el-icon {
  margin-right: 10px;
  font-size: 18px;
  width: 18px;
  height: 18px;
  flex-shrink: 0;
}

/* 悬停效果 */
.sidebar-menu .el-menu-item:hover,
.sidebar-menu .el-sub-menu .el-sub-menu__title:hover {
  background-color: var(--it-bg-hover);
  color: var(--it-color-primary);
}

/* 激活状态 */
.sidebar-menu .el-menu-item.is-active {
  background-color: var(--it-color-primary-soft);
  color: var(--it-color-primary);
  font-weight: 500;
  border-left: 3px solid var(--it-color-primary);
}

/* 折叠时激活状态 */
.sidebar-menu:not(.el-menu--collapse) .el-menu-item.is-active {
  border-left: 3px solid var(--it-color-primary);
}

/* ============================================
   折叠态（65px 外宽 = 64px 内容盒）菜单图标 —— 绝对居中方案
   解决 el-sub-menu 与 el-menu-item 因内部结构不同导致的偏移
   ============================================ */

/* 1. 菜单项容器：统一宽高，子节点居中，并清除Element Plus默认padding */
/* 以下折叠态规则的特异性（0-3-0 起）已高于 element-plus 对应规则（最高 0-2-0），
   正常层叠即可取胜，不再需要 !important */
.sidebar-menu.el-menu--collapse .el-menu-item,
.sidebar-menu.el-menu--collapse .el-sub-menu .el-sub-menu__title {
  width: 48px;
  height: 44px;
  margin: 4px 8px;
  padding: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  position: relative;
}

/* 2. 深度穿透：清除Element Plus内部tooltip trigger wrapper的padding */
.sidebar-menu.el-menu--collapse .el-menu-tooltip__trigger,
.sidebar-menu.el-menu--collapse .el-sub-menu__title .el-menu-tooltip__trigger,
.sidebar-menu.el-menu--collapse .el-sub-menu__title > * {
  padding: 0;
  margin: 0;
  width: 100%;
  height: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
}

/* 3. 图标：绝对居中，不受父级padding影响 */
.sidebar-menu.el-menu--collapse .el-menu-item .el-icon,
.sidebar-menu.el-menu--collapse .el-sub-menu .el-sub-menu__title .el-icon {
  margin: 0;
  padding: 0;
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
}

/* 4. 折叠态隐藏文字节点和右侧展开箭头，消除占位挤压 */
/* 箭头选择器带上 .el-menu-item / .el-sub-menu__title 祖先，特异性（0-4-0）压过
   element-plus 折叠态的 display 规则（0-3-0），不需要 !important */
.sidebar-menu.el-menu--collapse .el-menu-item span,
.sidebar-menu.el-menu--collapse .el-menu-item template,
.sidebar-menu.el-menu--collapse .el-sub-menu__title > span,
.sidebar-menu.el-menu--collapse .el-sub-menu__title span:not(:has(.el-icon)),
.sidebar-menu.el-menu--collapse .el-menu-item .el-sub-menu__icon-arrow,
.sidebar-menu.el-menu--collapse .el-sub-menu__title .el-sub-menu__icon-arrow {
  display: none;
}

/* 子菜单样式：缩进由 .sidebar-menu 上的 --el-menu-level-padding 驱动 */
.sidebar-menu .el-sub-menu .el-menu-item {
  height: 40px;
  line-height: 40px;
  font-size: 13px;
}

/* 底部区域 */
.sidebar-footer {
  border-top: 1px solid var(--it-border-lighter);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* Logo 行的折叠按钮：展开态靠右、折叠态居中 */
.header-collapse {
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  margin-left: auto;
}

/* 折叠态：底部收窄、头像居中，消除横向溢出滚动条 */
.sidebar.is-collapsed .header-collapse {
  margin-left: auto;
  margin-right: auto;
}

.sidebar.is-collapsed .sidebar-footer {
  padding: 8px 6px;
  align-items: center;
}

.sidebar.is-collapsed .user-card {
  justify-content: center;
  padding: 4px;
}

/* 折叠按钮 */
.collapse-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  border-radius: 6px;
  cursor: pointer;
  color: var(--it-text-secondary);
  transition: all 0.2s ease;
}

.collapse-btn:hover {
  background-color: var(--it-bg-hover);
  color: var(--it-color-primary);
}

.collapse-btn .el-icon {
  font-size: 16px;
}

/* 用户信息 */
.user-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.user-card:hover {
  background-color: var(--it-bg-hover);
}

.login-card:hover {
  background-color: var(--it-color-primary-soft);
}

.user-info {
  flex: 1;
  min-width: 0;
  overflow: hidden;
}

.user-name {
  display: block;
  font-size: 13px;
  font-weight: 500;
  color: var(--it-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-role {
  display: block;
  font-size: 12px;
  color: var(--it-text-secondary);
  margin-top: 2px;
}

/* 主内容区域 */
.main-content {
  padding: 20px;
  background-color: var(--it-bg-page);
  overflow-y: auto;
}

/* 响应式 */
@media (max-width: 768px) {
  .main-content {
    padding: 12px;
  }
}

/* 5xx 报障弹框（api.js showServerErrorDialog，customClass=api-error-dialog）：
   无状态图标的 flex 布局下 element-plus 内容包装层会缩成文字宽度，
   弹内诊断卡片怎么撑都对不齐底部按钮右缘；这里把包装层强制满宽，
   使卡片左右缘分别与标题、按钮同轴 */
.api-error-dialog .el-message-box__container,
.api-error-dialog .el-message-box__message {
  width: 100%;
  display: block;
}

/* 弹框四周留白：element-plus 的水平内边距集中在根节点的单一变量上
   （header/content/btns 都从它派生），按段覆盖 padding 会漏掉按钮容器导致错位；
   改变量是唯一能保持标题/卡片/按钮同轴的加宽方式。
   两个坑（2026-11-29 实测）：① 按段覆盖 padding 漏按钮容器；② App.vue 样式先于
   element-plus css 注入，单类名同优先级会被后加载的 element-plus 盖回 12px，
   必须双类名提优先级才生效 */
.el-message-box.api-error-dialog {
  --el-messagebox-padding-primary: 16px;
}
</style>