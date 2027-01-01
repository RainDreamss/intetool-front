// Phase 3 字段级标红组件测试（第 2 层，mock service 响应）
// 锁定：后端 Validation_Error 的 fieldErrors 经 useFieldErrors 绑到 el-form-item :error，
// 对应输入框标红并显示后端原文；非字段错误（如 409）整体替换清空旧标红。
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import groupApi from '@/services/groupApi'
import GroupManagement from '@/components/GroupManagement.vue'

vi.mock('@/services/groupApi', () => ({
  default: {
    getGroups: vi.fn(),
    getGroupById: vi.fn(),
    createGroup: vi.fn(),
    updateGroup: vi.fn(),
    deleteGroup: vi.fn()
  }
}))

// jsdom 垫片（el-table / 主题探测依赖）
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false
  })
}

// el-dialog 默认 teleport 到 body，测试里用内联 stub 渲染默认 + footer 插槽，
// 让表单留在 wrapper 树内可被 find（不测开合动画，只测字段标红绑定）
const DialogStub = {
  props: ['modelValue', 'title'],
  template: '<div class="dialog-stub"><slot /><slot name="footer" /></div>'
}

const apiError = (overrides = {}) => Object.assign(new Error('validation failed'), {
  name: 'ApiError',
  httpStatus: 400,
  code: 'Validation_Error',
  fieldErrors: null,
  ...overrides
})

const mountPage = async () => {
  groupApi.getGroups.mockResolvedValue({
    code: 'success', message: 'Success',
    data: { items: [], pagination: { page: 1, per_page: 20, total: 0, total_pages: 0 } }
  })
  const wrapper = mount(GroupManagement, {
    global: {
      plugins: [createPinia(), ElementPlus],
      stubs: { 'el-dialog': DialogStub }
    }
  })
  await flushPromises()
  return wrapper
}

// 按 label 文本定位 form-item
const formItemByLabel = (wrapper, label) =>
  wrapper.findAll('.el-form-item').find((fi) => {
    const l = fi.find('.el-form-item__label')
    return l.exists() && l.text() === label
  })

const fillForm = async (wrapper, { gid = '0', op_group = '测试分组', owner = '测试运维' } = {}) => {
  const set = async (label, value) => {
    const fi = formItemByLabel(wrapper, label)
    await fi.find('input').setValue(value)
  }
  await set('分组ID', gid)
  await set('分组名', op_group)
  await set('分组运维', owner)
}

const clickSubmit = async (wrapper) => {
  const btn = wrapper.findAll('.dialog-stub button').find((b) => b.text() === '添加')
  await btn.trigger('click')
  await flushPromises()
  // el-form-item 的错误文案走 validateStateDebounced（100ms 防抖），等其落地再断言
  await new Promise((r) => setTimeout(r, 120))
  await flushPromises()
}

describe('GroupManagement 字段级标红', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('Validation_Error 的 fieldErrors 标红对应字段并显示后端原文', async () => {
    const wrapper = await mountPage()
    await fillForm(wrapper, { gid: '0' })
    groupApi.createGroup.mockRejectedValue(apiError({
      fieldErrors: [{ field: 'gid', message: 'gid must be positive', type: 'value_error' }]
    }))
    await clickSubmit(wrapper)

    const gidItem = formItemByLabel(wrapper, '分组ID')
    expect(gidItem.classes()).toContain('is-error')
    expect(gidItem.find('.el-form-item__error').text()).toBe('gid must be positive')
    // 其余字段不标红
    expect(formItemByLabel(wrapper, '分组名').classes()).not.toContain('is-error')
    expect(formItemByLabel(wrapper, '分组运维').classes()).not.toContain('is-error')
  })

  it('多字段错误同时标红', async () => {
    const wrapper = await mountPage()
    await fillForm(wrapper)
    groupApi.createGroup.mockRejectedValue(apiError({
      fieldErrors: [
        { field: 'op_group', message: 'group name too long', type: 'value_error' },
        { field: 'owner', message: 'owner required', type: 'missing' }
      ]
    }))
    await clickSubmit(wrapper)

    expect(formItemByLabel(wrapper, '分组名').find('.el-form-item__error').text()).toBe('group name too long')
    expect(formItemByLabel(wrapper, '分组运维').find('.el-form-item__error').text()).toBe('owner required')
  })

  it('非字段错误（409）整体替换清空旧标红', async () => {
    const wrapper = await mountPage()
    await fillForm(wrapper, { gid: '0' })
    groupApi.createGroup.mockRejectedValue(apiError({
      fieldErrors: [{ field: 'gid', message: 'gid must be positive', type: 'value_error' }]
    }))
    await clickSubmit(wrapper)
    expect(formItemByLabel(wrapper, '分组ID').classes()).toContain('is-error')

    // 第二次提交撞 409（无 fieldErrors）→ 旧标红应清空
    groupApi.createGroup.mockRejectedValue(apiError({ httpStatus: 409, code: 'Conflict', fieldErrors: null }))
    await clickSubmit(wrapper)
    expect(formItemByLabel(wrapper, '分组ID').classes()).not.toContain('is-error')
    expect(formItemByLabel(wrapper, '分组ID').find('.el-form-item__error').exists()).toBe(false)
  })
})