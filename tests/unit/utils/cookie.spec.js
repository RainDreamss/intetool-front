import { describe, it, expect, beforeEach } from 'vitest'
import cookie from '@/utils/cookie'

// src/utils/cookie.js 是全仓库 token 读写的唯一入口（api.js 拦截器、App.vue 登录/登出都依赖它），
// 属纯逻辑层，零 mock、零网络。
describe('utils/cookie', () => {
  beforeEach(() => {
    cookie.clearAll()
  })

  it('set 后 get 能取回原值', () => {
    cookie.set('token', 'abc123')
    expect(cookie.get('token')).toBe('abc123')
  })

  it('含 = & 空格 与非 ASCII 的值经编解码往返不丢', () => {
    const raw = '张三 a=b&c d'
    cookie.set('userName', raw)
    expect(cookie.get('userName')).toBe(raw)
  })

  it('get 不存在的键返回 null 而非空串', () => {
    expect(cookie.get('not-set')).toBeNull()
  })

  it('exists 对已设置与未设置的键分别返回 true / false', () => {
    cookie.set('k', 'v')
    expect(cookie.exists('k')).toBe(true)
    expect(cookie.exists('other')).toBe(false)
  })

  it('remove 后 get 返回 null，且不影响其它键', () => {
    cookie.set('token', 'abc')
    cookie.set('userName', 'admin')
    cookie.remove('token')
    expect(cookie.get('token')).toBeNull()
    expect(cookie.get('userName')).toBe('admin')
  })

  it('clearAll 清空全部键', () => {
    cookie.set('token', 'abc')
    cookie.set('userName', 'admin')
    cookie.clearAll()
    expect(cookie.get('token')).toBeNull()
    expect(cookie.get('userName')).toBeNull()
  })

  it('前缀相同的键不会被误读（token 与 tokenRefresh）', () => {
    cookie.set('token', 'a')
    cookie.set('tokenRefresh', 'b')
    expect(cookie.get('token')).toBe('a')
    expect(cookie.get('tokenRefresh')).toBe('b')
  })
})
