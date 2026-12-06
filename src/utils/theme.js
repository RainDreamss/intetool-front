// 主题开关：light / dark 双态，持久化到 localStorage。
// 不用 pinia（项目约定 userStore 为唯一 store），以 reactive 模块承载；
// 组件 import themeState 即可响应式读当前模式（图表配色等场景）。
import { reactive } from 'vue'

const STORAGE_KEY = 'intetool-theme'

export const themeState = reactive({ mode: 'light' })

export const applyTheme = (mode) => {
  themeState.mode = mode
  document.documentElement.classList.toggle('dark', mode === 'dark')
  try {
    localStorage.setItem(STORAGE_KEY, mode)
  } catch {
    // localStorage 不可用（隐私模式等）时仅本次会话生效
  }
}

// 挂载前调用，避免首屏闪浅色
export const applyStoredTheme = () => {
  let mode = 'light'
  try {
    if (localStorage.getItem(STORAGE_KEY) === 'dark') mode = 'dark'
  } catch {
    // 同上，读不到就用默认浅色
  }
  applyTheme(mode)
}

export const toggleTheme = () => {
  applyTheme(themeState.mode === 'dark' ? 'light' : 'dark')
}
