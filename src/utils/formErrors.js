import { ref } from 'vue'

// Phase 3：Validation_Error 字段级标红。
// 后端 400 Validation_Error（Pydantic schema 校验）附 data.errors[]，每项 {field, message, type}；
// api.js 拦截器已压平到 ApiError.fieldErrors（见 services/api.js normalizeApiError）。
// 本 composable 把它转成 field→message 映射，供模板绑到 el-form-item 的 :error，
// element-plus 据此把对应输入框标红并显示错误文案（form-item 的 error prop watch）。
//
// 约定：
// - field 为 null 的模型级错误（model_validator）不进映射，仍由拦截器 toast 承载；
// - 同一字段多条错误取第一条（Pydantic 通常每字段一条）；
// - message 为后端原文（当前 Pydantic 路径为英文，中文化归后端统一立项），前端不翻译；
// - 嵌套字段（如 items.0.name）原样作 key，扁平表单无对应 :error 绑定时自然忽略。
//
// 用法：
//   const { fieldErrors, applyApiError, clearFieldErrors } = useFieldErrors()
//   模板：<el-form-item prop="gid" :error="fieldErrors.gid">
//   提交：前端 validate 通过后 clearFieldErrors()，catch 里 applyApiError(error)
//   对话框打开/关闭：clearFieldErrors()
export function useFieldErrors() {
  const fieldErrors = ref({})

  // 从 ApiError 提取字段错误映射，整体替换旧值；返回是否命中字段错误
  const applyApiError = (error) => {
    const list = error?.fieldErrors
    const map = {}
    if (Array.isArray(list)) {
      for (const item of list) {
        if (item && item.field && item.message && !(item.field in map)) {
          map[item.field] = item.message
        }
      }
    }
    fieldErrors.value = map
    return Object.keys(map).length > 0
  }

  const clearFieldErrors = () => {
    fieldErrors.value = {}
  }

  return { fieldErrors, applyApiError, clearFieldErrors }
}