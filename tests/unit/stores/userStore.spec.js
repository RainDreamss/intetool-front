import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useUserStore } from '@/stores/userStore'

// src/stores/userStore.js 是唯一 pinia store，App.vue 的菜单显隐与路由白名单全靠它的
// isAdmin / isOperator / isAuthenticated 判定，属纯逻辑层。
describe('stores/userStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('初始为未登录、无用户', () => {
    const store = useUserStore()
    expect(store.isAuthenticated).toBe(false)
    expect(store.currentUser).toBeNull()
    expect(store.userName).toBe('')
    expect(store.userRole).toBe('')
  })

  it('setUser 置为已登录，并同步写入 localStorage', () => {
    const store = useUserStore()
    store.setUser({ id: 1, name: 'admin', role: 'admin' })

    expect(store.isAuthenticated).toBe(true)
    expect(store.userName).toBe('admin')
    expect(store.userInfo).toMatchObject({ id: 1 })
    expect(JSON.parse(localStorage.getItem('currentUser'))).toMatchObject({ id: 1, name: 'admin' })
  })

  it.each(['admin', 'administrator', 'super_admin'])('角色 %s 判定为管理员', (role) => {
    const store = useUserStore()
    store.setUser({ role })
    expect(store.isAdmin).toBe(true)
    expect(store.isOperator).toBe(false)
  })

  it.each(['oper', 'operator'])('角色 %s 判定为运营', (role) => {
    const store = useUserStore()
    store.setUser({ role })
    expect(store.isOperator).toBe(true)
    expect(store.isAdmin).toBe(false)
  })

  it.each(['user', 'guest', ''])('角色 %s 既非管理员也非运营', (role) => {
    const store = useUserStore()
    store.setUser({ role })
    expect(store.isAdmin).toBe(false)
    expect(store.isOperator).toBe(false)
  })

  it('updateUser 合并字段而不是整体替换', () => {
    const store = useUserStore()
    store.setUser({ id: 1, name: 'admin', role: 'admin' })
    store.updateUser({ name: 'admin2' })

    expect(store.currentUser).toMatchObject({ id: 1, role: 'admin', name: 'admin2' })
    expect(JSON.parse(localStorage.getItem('currentUser')).name).toBe('admin2')
  })

  it('未登录时 updateUser 不会凭空造出用户', () => {
    const store = useUserStore()
    store.updateUser({ name: 'ghost' })
    expect(store.currentUser).toBeNull()
    expect(store.isAuthenticated).toBe(false)
  })

  it('clearUser 清空状态与 localStorage', () => {
    const store = useUserStore()
    store.setUser({ id: 1, name: 'admin', role: 'admin' })
    store.clearUser()

    expect(store.isAuthenticated).toBe(false)
    expect(store.currentUser).toBeNull()
    expect(localStorage.getItem('currentUser')).toBeNull()
  })

  it('initUser 从 localStorage 恢复登录态', () => {
    localStorage.setItem('currentUser', JSON.stringify({ id: 7, name: 'restored', role: 'oper' }))
    const store = useUserStore()
    store.initUser()

    expect(store.isAuthenticated).toBe(true)
    expect(store.userName).toBe('restored')
    expect(store.isOperator).toBe(true)
  })

  it('initUser 遇到脏数据不抛异常，而是清空登录态', () => {
    localStorage.setItem('currentUser', '{ 这不是合法 JSON')
    const store = useUserStore()

    expect(() => store.initUser()).not.toThrow()
    expect(store.isAuthenticated).toBe(false)
    expect(store.currentUser).toBeNull()
  })

  it('initUser 在 localStorage 为空时保持未登录', () => {
    const store = useUserStore()
    store.initUser()
    expect(store.isAuthenticated).toBe(false)
  })
})
