import { createApp } from 'vue'
import App from './App.vue'
import router from './router'  // 导入路由配置

import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import zhCn from 'element-plus/dist/locale/zh-cn.mjs'
// element-plus 暗色变量（html.dark 下生效），须早于 theme.css 以便 token 覆盖取胜
import 'element-plus/theme-chalk/dark/css-vars.css'
// 设计语言 token 与全局卡片/页面骨架样式，须晚于 element-plus 样式导入以覆盖默认值
import './styles/theme.css'
import { applyStoredTheme } from './utils/theme'

// 挂载前应用持久化主题，避免首屏闪烁
applyStoredTheme()

// 创建Vue应用实例
const app = createApp(App)

// 创建和安装Pinia
const pinia = createPinia()
app.use(pinia)

// 配置路由
app.use(router)

// 配置ElementPlus（zh-cn 语言包：分页器等组件文案中文化）
app.use(ElementPlus, { locale: zhCn })

// 设置全局属性
app.config.globalProperties.$apiBaseUrl = process.env.VUE_APP_BASE_API || '/api'

// 创建模拟数据服务（用于开发环境）
if (process.env.NODE_ENV === 'development') {
  // 注册全局错误处理器
  app.config.errorHandler = (err, vm, info) => {
    console.error('Vue应用错误:', err)
    console.error('错误位置:', info)
  }
}

// 挂载应用
app.mount('#app')