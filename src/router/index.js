import { createRouter, createWebHistory } from 'vue-router'

// 导入各个功能模块组件
import Dashboard from '../components/Dashboard.vue'
import SharedBandwidth from '../components/SharedBandwidth.vue'
import PublicIP from '../components/PublicIP.vue'
import EmailMonitor from '../components/EmailMonitor.vue'
import GroupManagement from '../components/GroupManagement.vue'
import HostsManagement from '../components/HostsManagement.vue'
import UserProfile from '../components/UserProfile.vue'
import UserManagement from '../components/UserManagement.vue'
import PasswordGenerator from '../components/PasswordGenerator.vue'
import OPQuery from '../components/OPQuery.vue'
import CloudAccountManagement from '../components/CloudAccountManagement.vue'
import RamUserQuery from '../components/RamUserQuery.vue'
import CloudResourceManagement from '../components/CloudResourceManagement.vue'
import SmtpSettingsManagement from '../components/SmtpSettingsManagement.vue'
import NotFound from '../components/NotFound.vue'

// 路由配置
const routes = [
  {
    path: '/',
    redirect: '/dashboard'
  },
  {
    path: '/dashboard',
    name: 'Dashboard',
    component: Dashboard,
    meta: { title: '仪表盘' }
  },
  {
    path: '/shared-bandwidth',
    name: 'SharedBandwidth',
    component: SharedBandwidth,
    meta: { title: '共享带宽' }
  },
  {
    path: '/public-ip',
    name: 'PublicIP',
    component: PublicIP,
    meta: { title: '公网IP查询' }
  },
  {
    path: '/email-monitor',
    name: 'EmailMonitor',
    component: EmailMonitor,
    meta: { title: '邮件监控' }
  },
  {
    path: '/group-management',
    name: 'GroupManagement',
    component: GroupManagement,
    meta: { title: '分组管理' }
  },
  {
    path: '/hosts-management',
    name: 'HostsManagement',
    component: HostsManagement,
    meta: { title: 'Hosts管理' }
  },
  {
    path: '/user-profile',
    name: 'UserProfile',
    component: UserProfile,
    meta: { title: '个人信息' }
  },
  {
    path: '/user-management',
    name: 'UserManagement',
    component: UserManagement,
    meta: { title: '用户管理' }
  },
  {
    path: '/password-generator',
    name: 'PasswordGenerator',
    component: PasswordGenerator,
    meta: { title: '密码生成器' }
  },
  {
    path: '/op-query',
    name: 'OPQuery',
    component: OPQuery,
    meta: { title: 'OP查询' }
  },
  {
    path: '/cloud-account-management',
    name: 'CloudAccountManagement',
    component: CloudAccountManagement,
    meta: { title: '云账号管理' }
  },
  {
    path: '/ram-user-query',
    name: 'RamUserQuery',
    component: RamUserQuery,
    meta: { title: '子用户查询' }
  },
  {
    path: '/cloud-resources',
    name: 'CloudResourceManagement',
    component: CloudResourceManagement,
    meta: { title: '云资源管理' }
  },
  {
    path: '/smtp-settings',
    name: 'SmtpSettingsManagement',
    component: SmtpSettingsManagement,
    meta: { title: 'SMTP 发信配置' }
  },
  // 404路由，放在最后
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: NotFound,
    meta: { title: '页面未找到' }
  }
]

// 创建路由实例
const router = createRouter({
  history: createWebHistory(),
  routes
})

// 路由守卫 - 可选：添加页面标题切换
router.beforeEach((to, from, next) => {
  if (to.meta.title) {
    document.title = `InteTool - ${to.meta.title}`
  }
  next()
})

export default router
