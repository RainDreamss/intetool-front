// Phase 3 字段级标红 composable 纯逻辑测试（第 1 层）
import { describe, it, expect } from 'vitest'
import { useFieldErrors } from '@/utils/formErrors'

describe('useFieldErrors', () => {
  it('初始为空映射', () => {
    const { fieldErrors } = useFieldErrors()
    expect(fieldErrors.value).toEqual({})
  })

  it('从 ApiError.fieldErrors 提取 field→message，命中返回 true', () => {
    const { fieldErrors, applyApiError } = useFieldErrors()
    const hit = applyApiError({
      name: 'ApiError',
      code: 'Validation_Error',
      fieldErrors: [
        { field: 'gid', message: 'gid must be positive', type: 'value_error' },
        { field: 'op_group', message: 'field required', type: 'missing' }
      ]
    })
    expect(hit).toBe(true)
    expect(fieldErrors.value).toEqual({
      gid: 'gid must be positive',
      op_group: 'field required'
    })
  })

  it('null / undefined / 无 fieldErrors 一律得到空映射，返回 false', () => {
    const { fieldErrors, applyApiError } = useFieldErrors()
    expect(applyApiError(null)).toBe(false)
    expect(fieldErrors.value).toEqual({})
    expect(applyApiError(undefined)).toBe(false)
    expect(applyApiError({ name: 'ApiError', code: 'HTTP_409' })).toBe(false)
    expect(fieldErrors.value).toEqual({})
    expect(applyApiError({ fieldErrors: [] })).toBe(false)
    expect(fieldErrors.value).toEqual({})
  })

  it('field 为 null 的模型级错误跳过（仍由拦截器 toast 承载）', () => {
    const { fieldErrors, applyApiError } = useFieldErrors()
    const hit = applyApiError({
      fieldErrors: [
        { field: null, message: 'model level error', type: 'value_error' },
        { field: 'gid', message: 'bad gid', type: 'value_error' }
      ]
    })
    expect(hit).toBe(true)
    expect(fieldErrors.value).toEqual({ gid: 'bad gid' })
  })

  it('同字段多条错误取第一条；缺 field 或 message 的项跳过', () => {
    const { fieldErrors, applyApiError } = useFieldErrors()
    applyApiError({
      fieldErrors: [
        { field: 'gid', message: 'first', type: 'value_error' },
        { field: 'gid', message: 'second', type: 'value_error' },
        { field: 'owner', message: '', type: 'missing' },
        { field: '', message: 'no field', type: 'missing' },
        { message: 'no field key', type: 'missing' }
      ]
    })
    expect(fieldErrors.value).toEqual({ gid: 'first' })
  })

  it('嵌套字段名原样作 key（扁平表单无绑定时自然忽略）', () => {
    const { fieldErrors, applyApiError } = useFieldErrors()
    applyApiError({ fieldErrors: [{ field: 'items.0.name', message: 'bad name', type: 'value_error' }] })
    expect(fieldErrors.value).toEqual({ 'items.0.name': 'bad name' })
  })

  it('applyApiError 整体替换旧映射（非字段错误清空旧标红）', () => {
    const { fieldErrors, applyApiError } = useFieldErrors()
    applyApiError({ fieldErrors: [{ field: 'gid', message: 'old', type: 'value_error' }] })
    expect(fieldErrors.value).toEqual({ gid: 'old' })
    applyApiError({ code: 'HTTP_409' })
    expect(fieldErrors.value).toEqual({})
  })

  it('clearFieldErrors 清空映射', () => {
    const { fieldErrors, applyApiError, clearFieldErrors } = useFieldErrors()
    applyApiError({ fieldErrors: [{ field: 'gid', message: 'x', type: 'value_error' }] })
    clearFieldErrors()
    expect(fieldErrors.value).toEqual({})
  })

  it('多实例互不干扰（多表单页面各持一份）', () => {
    const a = useFieldErrors()
    const b = useFieldErrors()
    a.applyApiError({ fieldErrors: [{ field: 'x', message: 'ax', type: 'value_error' }] })
    expect(a.fieldErrors.value).toEqual({ x: 'ax' })
    expect(b.fieldErrors.value).toEqual({})
  })
})