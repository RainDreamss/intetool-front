import axios from 'axios'
import { h } from 'vue'
import cookie from '../utils/cookie'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useUserStore } from '../stores/userStore'

// 创建axios实例
// 基础 URL 走相对路径（VUE_APP_BASE_API=/api）：开发态由 devServer 代理转发，
// 生产态由 nginx 反代，以此解决 CORS 跨域问题。不得在此写死任何后端地址。
const service = axios.create({
  baseURL: process.env.VUE_APP_BASE_API,
  // 请求超时时间
  timeout: 60000,
  // 携带凭据（cookie）
  withCredentials: true
})

// ==================== 错误处理基础设施（2026-11-28 Phase 1 统一） ====================
//
// 后端契约（intetool-backend，见其 docs/异常架构重构_前端排查对照表.md）：
// - 响应外壳 { code, message, data, trace_id }，body 里没有 status 字段，HTTP 状态码只走响应行
// - 2xx 恒为 code:"success"（不存在「HTTP 200 但业务失败」），因此拦截器 resolve 即成功，
//   所有错误统一走 reject 分支
// - trace_id 全响应携带；error_id 仅 500 Internal_Error 有，位置在 data.error_id
// - 401 code：Missing_Token / Invalid_Token（会话问题）、Login_Failed（登录凭据错误，仅 POST /auth）
// - 403 code：Account_Disabled / Insufficient_Permission(s) / Permission_Not_Configured / Forbidden
// - 400 Validation_Error 附 data.errors[]（{field, message, type} 结构化字段错误，供标红输入框）

// 会话清理唯一入口：cookie + localStorage + pinia 三处必须一起清。
// App.vue 的登录态读 userStore.isAuthenticated，只清存储不清 store 会导致
// 会话过期后界面仍显示已登录（Phase 1 修复的缺陷之一）。
const clearSession = () => {
  cookie.remove('token')
  cookie.remove('userName')
  localStorage.removeItem('authToken')
  localStorage.removeItem('currentUser')
  try {
    useUserStore().clearUser()
  } catch (e) {
    // pinia 未安装时（如单测环境直接 import 本模块）容错，存储清理已生效
    console.warn('clearSession: userStore 不可用', e)
  }
}

const dispatchLoginDialog = () => {
  window.dispatchEvent(new CustomEvent('show-login-dialog'))
}

// 把 axios 错误压平成结构化 ApiError：组件 catch 里直接读
// e.httpStatus / e.code / e.message / e.traceId / e.errorId / e.fieldErrors，
// 不必再挖 error.response?.data?.code 链。
// .response 原样保留，兼容存量组件的 error.response?.xxx 写法（Phase 2 收敛后移除依赖）。
const normalizeApiError = (error) => {
  const response = error.response
  const httpStatus = response?.status || 0
  const body = (response?.data && typeof response.data === 'object') ? response.data : {}

  let code = body.code
  if (!code) {
    if (httpStatus) {
      code = `HTTP_${httpStatus}`
    } else if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      code = 'TIMEOUT'
    } else {
      code = 'NETWORK_ERROR'
    }
  }

  const apiError = new Error(body.message || error.message || '请求失败')
  apiError.name = 'ApiError'
  apiError.httpStatus = httpStatus
  apiError.code = code
  apiError.traceId = body.trace_id || null
  apiError.errorId = body.data?.error_id || null
  apiError.fieldErrors = Array.isArray(body.data?.errors) ? body.data.errors : null
  // 出错接口（如 "POST /api/cloud-tools/ip/instances"），报障时一并给后端；
  // 只取 method + baseURL + url，不带 params/data（避免把查询内容泄漏进提示）
  apiError.requestInfo = error.config
    ? `${String(error.config.method || '').toUpperCase()} ${error.config.baseURL || ''}${error.config.url || ''}`
    : null
  apiError.response = response
  apiError.raw = error
  return apiError
}

// 5xx 统一弹框（2026-11-28 二次设计：VNode 排版，弃用 dangerouslyUseHTMLString 拼串与手工转义）
// - message 用正文字号；诊断信息收进浅灰卡片，不与主信息抢视线：
//   Error ID（仅 500 Internal_Error，后端 critical 日志按它索引）
//   Trace ID（全响应携带；503 等无 error_id 时是唯一线索）
//   接口（method + path，不带 params/data，报障时省去「你刚才点了什么」的确认）
// - 「复制报障信息」一键复制全部字段，转发后端时不用手抄 ID
const showServerErrorDialog = (apiError) => {
  const meta = [['状态', `${apiError.httpStatus || '-'}${apiError.code ? ` · ${apiError.code}` : ''}`]]
  if (apiError.errorId) meta.push(['Error ID', apiError.errorId])
  if (apiError.traceId) meta.push(['Trace ID', apiError.traceId])
  if (apiError.requestInfo) meta.push(['接口', apiError.requestInfo])

  const copyFaultInfo = () => {
    const text = meta.map(([k, v]) => `${k}: ${v}`).concat(`time: ${new Date().toISOString()}`).join('\n')
    const onSuccess = () => ElMessage.success('报障信息已复制，可直接粘贴给后端')
    const onFail = () => ElMessage.warning('复制失败，请手动选择文本复制')
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(onSuccess).catch(onFail)
    } else {
      // 局域网 IP 访问（http://192.168.x.x）非 secure context，navigator.clipboard 不可用，退回 execCommand
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.cssText = 'position:fixed;opacity:0'
      document.body.appendChild(ta)
      ta.select()
      try {
        if (document.execCommand('copy')) onSuccess()
        else onFail()
      } catch (e) {
        onFail()
      }
      document.body.removeChild(ta)
    }
  }

  ElMessageBox({
    // 标题固定短文案：message 进标题遇长文本会折两行（2026-11-29 两张截图实证：
    // 后端 message 与 axios 的 "Request failed with status code 500" 都会撑爆标题），
    // message 改放诊断卡片首行
    title: '服务器错误',
    // 不设 type：element-plus 的状态图标会在内容区左侧插一列，把诊断卡片挤得与标题
    // 左边缘错开（经确认去掉图标）。错误语义改由卡片红色左边条 + 标题文字承担
    // 「复制报障信息」做成底部标准按钮（取消位），与「知道了」同排同体系；
    // 点它走 cancel 动作，在下方 catch 里执行复制
    showCancelButton: true,
    cancelButtonText: '复制',
    confirmButtonText: '知道了',
    // 区分「取消按钮」与「X/ESC 关闭」：element-plus 默认把两者都报成 cancel 动作，
    // 曾导致点关闭也误触发复制（2026-11-29 用户实测指出）
    distinguishCancelAndClose: true,
    // 全局样式挂钩：无图标 flex 布局下 element-plus 的 message 包装层会缩成内容宽，
    // 卡片 width:100% 是相对缩水父级的，右缘对不齐按钮；
    // 由 App.vue 全局样式（.api-error-dialog）把包装层撑满修正
    customClass: 'api-error-dialog',
    // 色值全走 element-plus CSS 变量，浅/深主题都正确（不用写死十六进制）。
    // width:100% 强制卡片铺满内容区——无图标的 flex 布局下卡片会缩成文字宽度，
    // 右缘与「知道了」错开、左缘留白过小（2026-11-29 截图指出）；铺满后标题/卡片/按钮同轴
    // 卡片样式按用户 2026-11-29 第五轮反馈回到无红色左边条的均匀细边框版本
    message: h('div', { style: 'width: 100%; box-sizing: border-box; background: var(--el-fill-color-light); border: 1px solid var(--el-border-color-lighter); border-radius: 6px; padding: 12px 14px;' }, [
      h('div', { style: 'font-size: 14px; line-height: 1.6; color: var(--el-text-color-primary); margin-bottom: 6px; word-break: break-word;' },
        apiError.message || '未知服务器错误'),
      ...meta.map(([k, v]) => h('div', { key: k, style: 'font-size: 13px; line-height: 2; color: var(--el-text-color-secondary);' }, [
        h('span', { style: 'display: inline-block; width: 68px;' }, k),
        h('span', { style: 'font-family: Menlo, Consolas, monospace; color: var(--el-text-color-regular); user-select: all;' }, v)
      ]))
    ])
  }).catch((action) => {
    // cancel = 点了「复制」按钮 → 执行复制；close（X / ESC）直接吞掉，避免未处理的 promise rejection
    if (action === 'cancel') copyFaultInfo()
  })
}

// 请求拦截器
service.interceptors.request.use(
  config => {
    // 优先从cookie获取token，如果没有则从localStorage获取
    let token = cookie.get('token') || localStorage.getItem('authToken')
    // 如果有token，则添加到请求头中
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`
    }

    // 移除可能导致CORS预检的Content-Type设置，让浏览器使用默认值
    // 只有在非form-data请求时才设置Content-Type
    if (config.method === 'get') {
      // get请求参数处理
    } else if (config.method === 'post' || config.method === 'put' || config.method === 'delete') {
      // 检查是否不是文件上传，使用默认Content-Type避免触发预检
      if (!config.headers['Content-Type'] || config.headers['Content-Type'] === 'application/json') {
        delete config.headers['Content-Type'] // 让浏览器使用默认的application/json
      }
    }

    // console.log('Request:', config)
    return config
  },
  error => {
    console.error('Request Error:', error)
    return Promise.reject(error)
  }
)

// 响应拦截器
service.interceptors.response.use(
  response => {
    // blob 响应（文件下载，如扫描结果 Excel）不是 JSON 外壳：
    // 返回完整 axios response，download() 需要从 headers 的 Content-Disposition 解析文件名
    if (response.config.responseType === 'blob') {
      return response
    }
    // 2xx 即成功（契约见文件头注释），直接返回外壳 { code, message, data, trace_id }。
    // 注意：这里返回的是响应体本身，不是 axios response，组件不要再 .data 一层拿外壳。
    const res = response.data
    console.log('Response:', res)
    return res
  },
  async error => {
    // blob 请求出错时 response.data 是 Blob（如「扫描未成功不允许导出」的 409 JSON 错误体），
    // 先还原成 JSON 外壳，normalizeApiError 才能拿到后端真实 message
    if (error.response?.data instanceof Blob) {
      try {
        error.response.data = JSON.parse(await error.response.data.text())
      } catch (parseErr) {
        console.warn('blob 错误体不是合法 JSON，按通用错误处理', parseErr)
      }
    }
    const apiError = normalizeApiError(error)
    const { httpStatus, code, message, traceId } = apiError
    // 请求级 opt-out：service 里传 request({ ..., silent: true }) 后拦截器不弹任何提示，
    // 由组件 catch 自行处理（Phase 2 用它消除「拦截器 + 组件」双提示）。
    const silent = error.config?.silent === true

    // trace_id 全响应携带，排障时提供给后端即可定位日志
    console.error(`[API] ${httpStatus || code} | code=${code} | ${message} | trace_id=${traceId || '-'}`, error)

    // ---- 网络层错误：完全没收到响应（后端未启动 / 断网 / 超时） ----
    if (!error.response) {
      if (!silent) {
        ElMessage.error(code === 'TIMEOUT' ? '请求超时，请稍后重试' : '网络异常，请检查网络连接')
      }
      return Promise.reject(apiError)
    }

    // ---- 401：按后端 code 区分两种语义，不再一刀切 ----
    if (httpStatus === 401) {
      if (code === 'Login_Failed') {
        // 登录凭据错误（仅 POST /auth）：不是会话问题，交还调用方（LoginDialog）提示，
        // 不清会话、不弹登录框（此时登录框本来就开着）。
        return Promise.reject(apiError)
      }
      // Missing_Token / Invalid_Token：未登录或会话过期，全局统一收敛
      clearSession()
      dispatchLoginDialog()
      if (!silent) {
        ElMessage.warning(code === 'Missing_Token' ? '请先登录后再操作' : '登录已过期，请重新登录')
      }
      return Promise.reject(apiError)
    }

    // ---- 403 ----
    if (httpStatus === 403) {
      if (code === 'Account_Disabled') {
        // 账号被停用/删除：会话随之失效，清会话并弹登录框
        clearSession()
        dispatchLoginDialog()
        if (!silent) {
          ElMessage.error('账号已被停用或删除，请联系管理员')
        }
      } else if (!silent) {
        // Insufficient_Permission(s) / Permission_Not_Configured / Forbidden：
        // 透传后端 message，不再写死「您没有权限访问」
        ElMessage.error(message || '您没有权限执行此操作')
      }
      return Promise.reject(apiError)
    }

    // ---- 5xx：弹框 + Error ID ----
    if (httpStatus >= 500) {
      if (!silent) {
        showServerErrorDialog(apiError)
      }
      return Promise.reject(apiError)
    }

    // ---- 其余 4xx（400 Validation_Error / 404 Resource_Not_Found / 409 Conflict / SSH_Auth_Failed 等）----
    // 默认 toast 透传后端 message（Validation_Error 的 message 为多行文本，一次列出全部字段错误）；
    // 结构化 fieldErrors 已挂在 apiError 上，供 Phase 3 做字段级标红。
    if (!silent) {
      ElMessage.error(message || `请求失败（HTTP ${httpStatus}）`)
    }
    return Promise.reject(apiError)
  }
)

// 封装GET请求
export const get = (url, params = {}) => {
  return service({
    url,
    method: 'get',
    params
  })
}

// 封装POST请求
export const post = (url, data = {}) => {
  return service({
    url,
    method: 'post',
    data
  })
}

// 封装PUT请求
export const put = (url, data = {}) => {
  return service({
    url,
    method: 'put',
    data
  })
}

// 封装DELETE请求
export const del = (url, params = {}) => {
  return service({
    url,
    method: 'delete',
    params
  })
}

// 封装上传文件的请求
export const upload = (url, file, onUploadProgress) => {
  const formData = new FormData()
  formData.append('file', file)

  return service({
    url,
    method: 'post',
    data: formData,
    headers: {
      'Content-Type': 'multipart/form-data'
    },
    onUploadProgress: progressEvent => {
      if (progressEvent.total) {
        const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total)
        if (onUploadProgress) {
          onUploadProgress(progress)
        }
      }
    }
  })
}

// 文件下载（blob 通道）：GET 拉文件流并触发浏览器保存，resolve 最终文件名。
// 与 JSON 接口的区别：响应不是 { code, message, data } 外壳，文件名在
// Content-Disposition 头（RFC 5987 的 filename*=UTF-8''… 优先，兼容中文文件名）。
// 出错时（如 409）拦截器已把 Blob 错误体还原成外壳并统一 toast，调用方 catch 只做状态清理。
export const download = async (url, params = {}, fallbackFilename = 'download') => {
  const response = await service({
    url,
    method: 'get',
    params,
    responseType: 'blob'
  })
  const disposition = response.headers?.['content-disposition'] || ''
  let filename = fallbackFilename
  const utf8Match = disposition.match(/filename\*=(?:UTF-8|utf-8)''([^;]+)/)
  const plainMatch = disposition.match(/filename="?([^";]+)"?/)
  if (utf8Match) {
    filename = decodeURIComponent(utf8Match[1])
  } else if (plainMatch) {
    filename = plainMatch[1]
  }
  const blobUrl = window.URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.URL.revokeObjectURL(blobUrl)
  return filename
}

export default service
