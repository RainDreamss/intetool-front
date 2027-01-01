// api.js 共享 axios 实例测试（第 1 层，services 层首个用例）
// 这层是全仓库错误处理的单点（tests/README.md 列为第一优先）：
// 2xx 返回外壳本身、非 2xx 压平成 ApiError、401/403 会话收敛、5xx 弹框、silent 豁免、blob 通道。
// 零网络：通过 service.defaults.adapter 注入自定义适配器模拟响应/网络错误，
// 非 2xx 由 axios 自身的 validateStatus 生成标准 AxiosError（与真实 xhr 适配器同路径）。
// element-plus 整体 mock（ElMessage/ElMessageBox 只断言调用，不渲染弹窗）。
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { AxiosError } from 'axios'
import { createPinia, setActivePinia } from 'pinia'
import cookie from '@/utils/cookie'
import { useUserStore } from '@/stores/userStore'

const { ElMessageMock, ElMessageBoxMock } = vi.hoisted(() => ({
  ElMessageMock: { error: vi.fn(), warning: vi.fn(), success: vi.fn() },
  // 默认模拟「X/ESC 关闭」（close 动作）：弹框 promise 被吞，不触发复制
  ElMessageBoxMock: vi.fn(() => Promise.reject('close'))
}))
vi.mock('element-plus', () => ({
  ElMessage: ElMessageMock,
  ElMessageBox: ElMessageBoxMock
}))

let api
let service

beforeAll(async () => {
  // baseURL 在模块导入时读取，必须先设 env 再动态 import
  process.env.VUE_APP_BASE_API = '/api'
  api = await import('@/services/api')
  service = api.default
})

// ---- 适配器注入助手 ----
// 模拟收到 HTTP 响应。注意：axios 的 validateStatus 拒绝逻辑（settle）在内置 xhr/http
// 适配器内部，自定义适配器必须自己模拟：非 2xx  reject 带 response/config 的 AxiosError，
// 与真实适配器产生的错误对象同构，拦截器 error 分支才能走真实路径。
const respond = (status, data, headers = {}) => {
  service.defaults.adapter = (config) => {
    const response = { data, status, statusText: '', headers, config, request: {} }
    if (status >= 200 && status < 300) return Promise.resolve(response)
    return Promise.reject(new AxiosError(
      `Request failed with status code ${status}`,
      AxiosError.ERR_BAD_REQUEST,
      config,
      null,
      response
    ))
  }
}
// 模拟完全没收到响应（断网/超时）：err.config 手动挂上，与 xhr 适配器行为一致
const rejectNetwork = (err) => {
  service.defaults.adapter = (config) => {
    err.config = config
    return Promise.reject(err)
  }
}

const okShell = (data = null) => ({ code: 'success', message: '成功', data, trace_id: 'trace-fake-001' })
const errShell = (code, message, data = null) => ({ code, message, data, trace_id: 'trace-fake-err' })

// 递归收集 VNode 文本（5xx 弹框 message 是 h() 排版，断言诊断卡片内容用）
const vnodeText = (node) => {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(vnodeText).join('')
  return vnodeText(node.children)
}

let loginEvents = 0
const onLoginDialog = () => { loginEvents += 1 }

beforeEach(() => {
  vi.clearAllMocks()
  ElMessageBoxMock.mockImplementation(() => Promise.reject('close'))
  localStorage.clear()
  cookie.clearAll()
  setActivePinia(createPinia())
  loginEvents = 0
  window.addEventListener('show-login-dialog', onLoginDialog)
})

afterEach(() => {
  window.removeEventListener('show-login-dialog', onLoginDialog)
  delete window.navigator.clipboard
  vi.restoreAllMocks()
})

describe('2xx 成功路径', () => {
  it('resolve 的是后端外壳本身，不是 axios response（组件不要再 .data 一层）', async () => {
    const body = okShell({ items: [1, 2] })
    respond(200, body)
    const res = await api.get('/scans', { page: 1 })
    expect(res).toEqual(body)
    expect(res.code).toBe('success')
  })

  it('请求拦截器：cookie 有 token 时带 Bearer 头（优先于 localStorage）', async () => {
    cookie.set('token', 'cookie-token')
    localStorage.setItem('authToken', 'ls-token')
    let seen
    service.defaults.adapter = (config) => {
      seen = config
      return Promise.resolve({ data: okShell(), status: 200, statusText: '', headers: {}, config, request: {} })
    }
    await api.get('/scans')
    expect(seen.headers['Authorization']).toBe('Bearer cookie-token')
  })

  it('请求拦截器：cookie 无 token 时回退 localStorage；都没有则不带 Authorization', async () => {
    localStorage.setItem('authToken', 'ls-token')
    let seen
    service.defaults.adapter = (config) => {
      seen = config
      return Promise.resolve({ data: okShell(), status: 200, statusText: '', headers: {}, config, request: {} })
    }
    await api.get('/scans')
    expect(seen.headers['Authorization']).toBe('Bearer ls-token')

    localStorage.removeItem('authToken')
    await api.get('/scans')
    expect(seen.headers['Authorization']).toBeUndefined()
  })

  it('Content-Type 终态：post/put 为 application/json，delete 无 body 不带，upload 保留 multipart', async () => {
    // 拦截器先 delete 默认 Content-Type（避免预检），随后 axios transformRequest
    // 对 JSON 对象 body 会重新补上 application/json（浏览器默认值），故适配器看到的
    // 终态是 application/json 而非 undefined；无 body 的 delete 保持删除后的 undefined。
    const seen = []
    service.defaults.adapter = (config) => {
      seen.push(config)
      return Promise.resolve({ data: okShell(), status: 200, statusText: '', headers: {}, config, request: {} })
    }
    await api.post('/auth', { username: 'u' })
    await api.put('/admin/users/1', {})
    await api.del('/admin/users/1')
    expect(seen[0].headers['Content-Type']).toBe('application/json')
    expect(seen[1].headers['Content-Type']).toBe('application/json')
    expect(seen[2].headers['Content-Type']).toBeUndefined()

    await api.upload('/upload', new Blob(['x']), () => {})
    expect(seen[3].headers['Content-Type']).toBe('multipart/form-data')
    expect(seen[3].data).toBeInstanceOf(FormData)
  })

  it('upload：onUploadProgress 按 loaded/total 换算百分比回调', async () => {
    service.defaults.adapter = (config) => {
      config.onUploadProgress({ loaded: 50, total: 200 })
      config.onUploadProgress({ loaded: 0, total: 0 }) // total 缺失不回调
      return Promise.resolve({ data: okShell(), status: 200, statusText: '', headers: {}, config, request: {} })
    }
    const onProgress = vi.fn()
    await api.upload('/upload', new Blob(['x']), onProgress)
    expect(onProgress).toHaveBeenCalledTimes(1)
    expect(onProgress).toHaveBeenCalledWith(25)
  })

  it('blob 响应（文件下载）返回完整 axios response，供 download() 解析 Content-Disposition', async () => {
    const blob = new Blob(['fake-xlsx'])
    respond(200, blob)
    const res = await service({ url: '/scans/1/export', method: 'get', responseType: 'blob' })
    expect(res.status).toBe(200)
    expect(res.data).toBeInstanceOf(Blob)
  })
})

describe('错误压平（ApiError）与 4xx toast', () => {
  it('400 Validation_Error：reject 结构化 ApiError，fieldErrors 保留，toast 透传后端多行 message', async () => {
    const errors = [{ field: 'host', message: '不能为空', type: 'value_error' }]
    respond(400, errShell('Validation_Error', 'host: 不能为空\nport: 必填', { errors }))
    const err = await api.post('/smtp-settings', {}).catch(e => e)
    expect(err).toBeInstanceOf(Error)
    expect(err.name).toBe('ApiError')
    expect(err.httpStatus).toBe(400)
    expect(err.code).toBe('Validation_Error')
    expect(err.message).toBe('host: 不能为空\nport: 必填')
    expect(err.traceId).toBe('trace-fake-err')
    expect(err.fieldErrors).toEqual(errors)
    expect(err.requestInfo).toBe('POST /api/smtp-settings')
    expect(ElMessageMock.error).toHaveBeenCalledWith('host: 不能为空\nport: 必填')
  })

  it('响应体非对象（无 code）：回退 HTTP_<状态码>，message 回退 axios 原文', async () => {
    respond(404, 'plain text body')
    const err = await api.get('/nope').catch(e => e)
    expect(err.code).toBe('HTTP_404')
    expect(err.httpStatus).toBe(404)
    expect(err.fieldErrors).toBeNull()
    expect(ElMessageMock.error).toHaveBeenCalled()
  })

  it('409 Conflict：toast 透传后端中文 message', async () => {
    respond(409, errShell('Conflict_Error', '该账号已存在同名计划'))
    const err = await api.post('/scan-schedules', {}).catch(e => e)
    expect(err.code).toBe('Conflict_Error')
    expect(ElMessageMock.error).toHaveBeenCalledWith('该账号已存在同名计划')
  })

  it('网络错误（无响应）：code=NETWORK_ERROR，toast 网络异常', async () => {
    rejectNetwork(new Error('Network Error'))
    const err = await api.get('/scans').catch(e => e)
    expect(err.httpStatus).toBe(0)
    expect(err.code).toBe('NETWORK_ERROR')
    expect(ElMessageMock.error).toHaveBeenCalledWith('网络异常，请检查网络连接')
  })

  it('超时（ECONNABORTED）：code=TIMEOUT，toast 请求超时', async () => {
    const timeoutErr = new Error('timeout of 60000ms exceeded')
    timeoutErr.code = 'ECONNABORTED'
    rejectNetwork(timeoutErr)
    const err = await api.get('/scans').catch(e => e)
    expect(err.code).toBe('TIMEOUT')
    expect(ElMessageMock.error).toHaveBeenCalledWith('请求超时，请稍后重试')
  })

  it('silent:true 豁免一切提示（4xx/5xx/网络），但仍 reject ApiError 交组件处理', async () => {
    respond(400, errShell('Validation_Error', '字段错误'))
    await expect(service({ url: '/x', method: 'get', silent: true })).rejects.toMatchObject({ name: 'ApiError' })
    respond(500, errShell('Internal_Error', '炸了', { error_id: 'err-fake-001' }))
    await expect(service({ url: '/x', method: 'get', silent: true })).rejects.toMatchObject({ httpStatus: 500 })
    rejectNetwork(new Error('Network Error'))
    await expect(service({ url: '/x', method: 'get', silent: true })).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
    expect(ElMessageMock.error).not.toHaveBeenCalled()
    expect(ElMessageMock.warning).not.toHaveBeenCalled()
    expect(ElMessageBoxMock).not.toHaveBeenCalled()
  })
})

describe('401/403 会话收敛', () => {
  const seedSession = () => {
    cookie.set('token', 't')
    cookie.set('userName', 'u')
    localStorage.setItem('authToken', 't')
    localStorage.setItem('currentUser', JSON.stringify({ username: 'u', role: 'admin' }))
    useUserStore().setUser({ username: 'u', role: 'admin' })
  }

  it('401 Invalid_Token：清会话（cookie+localStorage+pinia）+ 派发登录框事件 + 过期提示', async () => {
    seedSession()
    respond(401, errShell('Invalid_Token', 'Token 已过期'))
    const err = await api.get('/scans').catch(e => e)
    expect(err.code).toBe('Invalid_Token')
    expect(cookie.get('token')).toBeNull()
    expect(cookie.get('userName')).toBeNull()
    expect(localStorage.getItem('authToken')).toBeNull()
    expect(localStorage.getItem('currentUser')).toBeNull()
    expect(useUserStore().isAuthenticated).toBe(false)
    expect(loginEvents).toBe(1)
    expect(ElMessageMock.warning).toHaveBeenCalledWith('登录已过期，请重新登录')
  })

  it('401 Missing_Token：同样收敛，提示「请先登录后再操作」', async () => {
    seedSession()
    respond(401, errShell('Missing_Token', '缺少 token'))
    await api.get('/scans').catch(() => {})
    expect(loginEvents).toBe(1)
    expect(useUserStore().isAuthenticated).toBe(false)
    expect(ElMessageMock.warning).toHaveBeenCalledWith('请先登录后再操作')
  })

  it('401 Login_Failed（登录凭据错误）：不清会话、不弹登录框、不 toast，交还 LoginDialog', async () => {
    seedSession()
    respond(401, errShell('Login_Failed', '账号或密码错误'))
    const err = await api.post('/auth', { username: 'u', password: 'wrong' }).catch(e => e)
    expect(err.code).toBe('Login_Failed')
    expect(cookie.get('token')).toBe('t')
    expect(localStorage.getItem('authToken')).toBe('t')
    expect(useUserStore().isAuthenticated).toBe(true)
    expect(loginEvents).toBe(0)
    expect(ElMessageMock.error).not.toHaveBeenCalled()
    expect(ElMessageMock.warning).not.toHaveBeenCalled()
  })

  it('403 Account_Disabled：清会话 + 弹登录框 + 停用提示', async () => {
    seedSession()
    respond(403, errShell('Account_Disabled', '账号已被停用'))
    const err = await api.get('/scans').catch(e => e)
    expect(err.code).toBe('Account_Disabled')
    expect(useUserStore().isAuthenticated).toBe(false)
    expect(loginEvents).toBe(1)
    expect(ElMessageMock.error).toHaveBeenCalledWith('账号已被停用或删除，请联系管理员')
  })

  it('403 Insufficient_Permissions：透传后端 message，会话不受影响', async () => {
    seedSession()
    respond(403, errShell('Insufficient_Permissions', '需要管理员角色'))
    const err = await api.get('/admin/users').catch(e => e)
    expect(err.code).toBe('Insufficient_Permissions')
    expect(useUserStore().isAuthenticated).toBe(true)
    expect(loginEvents).toBe(0)
    expect(ElMessageMock.error).toHaveBeenCalledWith('需要管理员角色')
  })
})

describe('5xx 弹框', () => {
  const serverError = () => respond(500, errShell('Internal_Error', '服务器内部错误', { error_id: 'err-fake-001' }))

  it('500：弹框（非 toast），诊断卡片含 Error ID / Trace ID / 接口，按钮与关闭区分配置齐全', async () => {
    serverError()
    const err = await api.post('/resources/sync', {}).catch(e => e)
    expect(err.errorId).toBe('err-fake-001')
    expect(ElMessageMock.error).not.toHaveBeenCalled()
    expect(ElMessageBoxMock).toHaveBeenCalledTimes(1)
    const options = ElMessageBoxMock.mock.calls[0][0]
    expect(options.title).toBe('服务器错误')
    expect(options.customClass).toBe('api-error-dialog')
    expect(options.showCancelButton).toBe(true)
    expect(options.cancelButtonText).toBe('复制')
    expect(options.confirmButtonText).toBe('知道了')
    expect(options.distinguishCancelAndClose).toBe(true)
    const text = vnodeText(options.message)
    expect(text).toContain('服务器内部错误')
    expect(text).toContain('err-fake-001')
    expect(text).toContain('trace-fake-err')
    expect(text).toContain('POST /api/resources/sync')
  })

  it('503 无 error_id：弹框仍给出 Trace ID 与接口（唯一排障线索）', async () => {
    respond(503, errShell('Service_Unavailable', '数据库服务暂时不可用，请稍后重试'))
    const err = await api.get('/scans').catch(e => e)
    expect(err.errorId).toBeNull()
    const text = vnodeText(ElMessageBoxMock.mock.calls[0][0].message)
    expect(text).toContain('trace-fake-err')
    expect(text).toContain('GET /api/scans')
    expect(text).not.toContain('Error ID')
  })

  it('点「复制」（cancel 动作）：clipboard 写入全部诊断字段并提示已复制', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(window.navigator, 'clipboard', { value: { writeText }, configurable: true })
    ElMessageBoxMock.mockImplementationOnce(() => Promise.reject('cancel'))
    serverError()
    await api.get('/scans').catch(() => {})
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(writeText).toHaveBeenCalledTimes(1)
    const text = writeText.mock.calls[0][0]
    expect(text).toContain('Error ID: err-fake-001')
    expect(text).toContain('Trace ID: trace-fake-err')
    expect(text).toContain('time: ')
    expect(ElMessageMock.success).toHaveBeenCalledWith('报障信息已复制，可直接粘贴给后端')
  })

  it('clipboard 不可用（局域网 http 非 secure context）：退回 execCommand 复制', async () => {
    document.execCommand = vi.fn(() => true)
    ElMessageBoxMock.mockImplementationOnce(() => Promise.reject('cancel'))
    serverError()
    await api.get('/scans').catch(() => {})
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(document.execCommand).toHaveBeenCalledWith('copy')
    expect(ElMessageMock.success).toHaveBeenCalledWith('报障信息已复制，可直接粘贴给后端')
    delete document.execCommand
  })

  it('X/ESC 关闭（close 动作）：不触发复制，promise 被吞无未处理 rejection', async () => {
    const writeText = vi.fn()
    Object.defineProperty(window.navigator, 'clipboard', { value: { writeText }, configurable: true })
    serverError()
    await api.get('/scans').catch(() => {})
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(writeText).not.toHaveBeenCalled()
  })
})

describe('download() blob 通道', () => {
  let anchors
  let origCreate

  beforeEach(() => {
    anchors = []
    origCreate = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      const el = origCreate(tag)
      if (tag === 'a') anchors.push(el)
      return el
    })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    window.URL.createObjectURL = vi.fn(() => 'blob:fake-url')
    window.URL.revokeObjectURL = vi.fn()
  })

  afterEach(() => {
    delete window.URL.createObjectURL
    delete window.URL.revokeObjectURL
  })

  it('RFC 5987 filename* 优先（中文文件名），触发保存并回收 blob URL', async () => {
    respond(200, new Blob(['fake-xlsx']), {
      'content-disposition': "attachment; filename=\"fallback.xlsx\"; filename*=UTF-8''%E6%89%AB%E6%8F%8F%E7%BB%93%E6%9E%9C.xlsx"
    })
    const filename = await api.download('/scans/1/export', {}, '扫描结果.xlsx')
    expect(filename).toBe('扫描结果.xlsx')
    expect(anchors).toHaveLength(1)
    expect(anchors[0].download).toBe('扫描结果.xlsx')
    expect(anchors[0].click).toHaveBeenCalledTimes(1)
    expect(window.URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake-url')
  })

  it('无 filename* 时取普通 filename；都没有时用 fallbackFilename', async () => {
    respond(200, new Blob(['x']), { 'content-disposition': 'attachment; filename="plain.xlsx"' })
    expect(await api.download('/x')).toBe('plain.xlsx')

    respond(200, new Blob(['x']), {})
    expect(await api.download('/x', {}, '兜底.xlsx')).toBe('兜底.xlsx')
  })

  it('blob 错误体（409 JSON）：还原成外壳后走统一 toast，调用方拿到后端真实 message', async () => {
    const errorBody = errShell('Conflict_Error', '扫描未成功，不允许导出')
    respond(409, new Blob([JSON.stringify(errorBody)], { type: 'application/json' }))
    const err = await api.download('/scans/1/export').catch(e => e)
    expect(err.name).toBe('ApiError')
    expect(err.code).toBe('Conflict_Error')
    expect(err.message).toBe('扫描未成功，不允许导出')
    expect(ElMessageMock.error).toHaveBeenCalledWith('扫描未成功，不允许导出')
    expect(window.URL.createObjectURL).not.toHaveBeenCalled()
  })
})