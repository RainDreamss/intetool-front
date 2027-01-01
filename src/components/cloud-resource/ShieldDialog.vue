<template>
  <el-dialog
    :model-value="modelValue"
    :title="dialogTitle"
    width="560px"
    @update:model-value="(v) => emit('update:modelValue', v)"
    @open="initForm"
  >
    <!-- 产品语义提示（alarm_scan_api.md §9）：屏蔽服务于真豁免，不是消音器 -->
    <el-alert type="info" :closable="false" show-icon class="shield-notice">
      <template #title>屏蔽仅用于「真豁免监控」的资源</template>
      <template #default>
        资源释放后屏蔽自动失效；到期后资源自动重新浮出为「到期待复核」。建议设置到期时间以便定期复核，慎用永久屏蔽。
      </template>
    </el-alert>

    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="云账号" prop="account_en_name" :error="fieldErrors.account_en_name">
        <el-select
          v-if="editableResource"
          v-model="form.account_en_name"
          placeholder="请选择云账号"
          filterable
          style="width: 100%;"
        >
          <el-option v-for="item in accounts" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
        <el-input v-else :model-value="accountDisplay" disabled />
      </el-form-item>
      <el-form-item label="资源 ID" prop="resource_id" :error="fieldErrors.resource_id">
        <el-input
          v-if="editableResource"
          v-model="form.resource_id"
          placeholder="须为该账号当前的有效（active）资产"
        />
        <el-input v-else :model-value="form.resource_id" disabled />
      </el-form-item>
      <el-form-item label="资源名称">
        <el-input
          :model-value="form.resource_name || (editableResource ? '不填则由后端取当前资产名称' : '-')"
          disabled
        />
      </el-form-item>
      <el-form-item label="豁免理由" prop="reason" :error="fieldErrors.reason">
        <el-input
          v-model="form.reason"
          type="textarea"
          :rows="3"
          maxlength="500"
          show-word-limit
          placeholder="为什么该资源无需告警规则覆盖（必填，供后续复核）"
        />
      </el-form-item>
      <el-form-item label="永久屏蔽">
        <el-switch v-model="form.permanent" />
        <span v-if="form.permanent" class="permanent-hint">不设到期时间，仅可手动解除或随资源释放失效</span>
      </el-form-item>
      <el-form-item v-if="!form.permanent" label="到期时间" prop="expires_at" :error="fieldErrors.expires_at">
        <el-date-picker
          v-model="form.expires_at"
          type="datetime"
          placeholder="选择到期时间（须晚于当前时间）"
          style="width: 100%;"
        />
        <div class="field-hint">到期后资源自动重新浮出到扫描结果，作为复核提示；续期即再次编辑本屏蔽</div>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import { ElMessage } from 'element-plus'
import alarmScanApi from '@/services/alarmScanApi'
import { useFieldErrors } from '@/utils/formErrors'

// Phase 3：后端 Validation_Error 字段级标红（:error 绑到 el-form-item）
const { fieldErrors, applyApiError, clearFieldErrors } = useFieldErrors()

// 扫描屏蔽对话框（ScanCenter 行内操作与 ScanShields 管理页共用）
// create 模式走 POST（upsert：同键已有记录自动复活，无需先查旧行）；
// edit 模式走 PUT（需 shieldRow.id；仅 active/派生 expired 行可改）
const props = defineProps({
  modelValue: { type: Boolean, default: false },
  mode: { type: String, default: 'create' }, // create | edit
  // 管理页「新建」时允许选账号并手输资源 ID；从 findings 行内进入时账号/资源已锁定
  allowPickAccount: { type: Boolean, default: false },
  accounts: { type: Array, default: () => [] }, // { value: en_name, label: cn_name }
  prefill: { type: Object, default: () => ({}) }, // create 预填：account_en_name/resource_id/resource_name/reason?
  shieldRow: { type: Object, default: null } // edit 模式的完整屏蔽行
})
const emit = defineEmits(['update:modelValue', 'success'])

const editableResource = computed(() => props.allowPickAccount && props.mode === 'create')
const accountDisplay = computed(() => {
  const hit = props.accounts.find(item => item.value === form.account_en_name)
  return hit?.label || form.account_en_name || '-'
})
const dialogTitle = computed(() => (props.mode === 'edit' ? '编辑屏蔽' : '屏蔽资源'))

const formRef = ref(null)
const submitting = ref(false)
const form = reactive({
  account_en_name: '',
  resource_id: '',
  resource_name: '',
  reason: '',
  permanent: true,
  expires_at: null
})

const initForm = () => {
  clearFieldErrors()
  formRef.value?.clearValidate()
  const src = props.mode === 'edit' ? (props.shieldRow || {}) : (props.prefill || {})
  Object.assign(form, {
    account_en_name: src.account_en_name || '',
    resource_id: src.resource_id || '',
    resource_name: src.resource_name || '',
    reason: src.reason || '',
    permanent: !src.expires_at,
    expires_at: src.expires_at ? new Date(src.expires_at) : null
  })
}

const validateExpires = (rule, value, callback) => {
  if (form.permanent) return callback()
  if (!value) return callback(new Error('请选择到期时间，或打开「永久屏蔽」'))
  if (new Date(value).getTime() <= Date.now()) return callback(new Error('到期时间必须晚于当前时间'))
  callback()
}

const rules = {
  account_en_name: [{ required: true, message: '请选择云账号', trigger: 'change' }],
  resource_id: [{ required: true, message: '请输入资源 ID', trigger: 'blur' }],
  // whitespace：纯空白视为未填（后端要求 reason 非空）
  reason: [{ required: true, whitespace: true, message: '请填写豁免理由', trigger: 'blur' }],
  expires_at: [{ validator: validateExpires, trigger: 'change' }]
}

// 后端契约为带 +00:00 偏移的 ISO 8601；toISOString 的 Z 后缀等价，统一转成 +00:00 写法
const toIsoUtc = (value) => new Date(value).toISOString().replace('Z', '+00:00')

const handleSubmit = async () => {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    // expires_at 显式 null = 永久屏蔽（POST 与 PUT 同语义）
    const expiresAt = form.permanent ? null : toIsoUtc(form.expires_at)
    let res
    if (props.mode === 'edit') {
      // PUT 只更新显式提供的字段；resource_name 不传，保持原快照
      res = await alarmScanApi.updateScanShield(props.shieldRow.id, {
        reason: form.reason.trim(),
        expires_at: expiresAt
      })
      ElMessage.success('屏蔽已更新')
    } else {
      const payload = {
        account_en_name: form.account_en_name,
        resource_id: form.resource_id.trim(),
        reason: form.reason.trim(),
        expires_at: expiresAt
      }
      if (form.resource_name) payload.resource_name = form.resource_name
      res = await alarmScanApi.createScanShield(payload)
      ElMessage.success('屏蔽已生效')
    }
    emit('success', res.data)
    emit('update:modelValue', false)
  } catch (error) {
    // 400（资源不存在/已释放、到期时间须晚于当前等）与 404 的 message 由拦截器统一 toast
    applyApiError(error)
    console.error('提交扫描屏蔽失败:', error)
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.shield-notice {
  margin-bottom: var(--it-space-md);
}

.permanent-hint {
  margin-left: var(--it-space-sm);
  font-size: var(--it-font-caption);
  color: var(--it-text-secondary);
}

.field-hint {
  width: 100%;
  font-size: var(--it-font-caption);
  line-height: 1.6;
  color: var(--it-text-secondary);
}
</style>
