<template>
  <div class="scheduler-settings" v-loading="loading">
    <el-form :model="form" :rules="rules" ref="formRef" label-width="130px" class="settings-form">
      <el-form-item label="邮件轮询" :error="fieldErrors.email_poll_enabled">
        <el-switch
          v-model="form.email_poll_enabled"
          active-text="启用"
          inactive-text="暂停"
          inline-prompt
        />
        <div class="field-hint">
          暂停后不再轮询任何邮箱；未读标记保留在邮件服务器上，恢复后首轮会一次性拉走停机期间的邮件
        </div>
      </el-form-item>

      <el-form-item label="轮询间隔" prop="email_poll_interval_seconds" :error="fieldErrors.email_poll_interval_seconds">
        <el-input-number
          v-model="form.email_poll_interval_seconds"
          :min="5"
          :max="3600"
          :step="15"
          controls-position="right"
        />
        <span class="unit-text">秒</span>
        <div class="field-hint">修改即时生效（服务端对轮询任务改期），无需重启后端。日常建议 30-60 秒</div>
      </el-form-item>

      <el-form-item label-width="0">
        <!-- 风险提示文案来自后端 docs/scheduler_api.md 第 2 节，原样转述 -->
        <el-alert type="warning" :closable="false" show-icon class="risk-alert">
          <template #title>低间隔风险</template>
          每轮轮询会对每个启用邮箱各建立一次 IMAP 连接（登录→拉取→登出）。间隔压得过低：
          ① 可能触发邮件服务器的连接频率限制甚至临时封禁；
          ② 单轮耗时超过间隔时，后续触发会被持续跳过，实际间隔退化为单轮耗时，配置值形同虚设。
        </el-alert>
      </el-form-item>

      <el-form-item label="错误通知机器人" prop="error_notify_bot_id" :error="fieldErrors.error_notify_bot_id">
        <el-select
          v-model="form.error_notify_bot_id"
          clearable
          :value-on-clear="null"
          placeholder="不外发（仅记录日志）"
          class="bot-select"
        >
          <el-option v-for="bot in bots" :key="bot.id" :label="bot.name" :value="bot.id">
            <span class="bot-option-name">{{ bot.name }}</span>
            <el-tag size="small" effect="plain">{{ BOT_TYPE_LABELS[bot.bot_type] || bot.bot_type }}</el-tag>
          </el-option>
        </el-select>
        <div class="field-hint">
          邮箱轮询失败（连接失败、处理异常等）时向该机器人发送摘要通知；同一错误持续存在不重复发送。
          清空 = 仅记日志不外发
        </div>
      </el-form-item>

      <el-form-item label-width="0">
        <div class="form-footer">
          <el-button type="primary" :loading="submitting" @click="handleSave">保存</el-button>
          <span class="updated-at">
            {{ updatedAt
              ? `最近修改：${formatDate(updatedAt)}`
              : '当前为出厂默认配置（从未修改过），保存一次即落库' }}
          </span>
        </div>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import schedulerApi from '@/services/schedulerApi'
import emailApi from '@/services/emailApi'
import { useFieldErrors } from '@/utils/formErrors'

// Phase 3：后端 Validation_Error 字段级标红（:error 绑到 el-form-item）
const { fieldErrors, applyApiError, clearFieldErrors } = useFieldErrors()

// 本面板仅 admin/oper 可见（EmailMonitor 页签级门禁），GET/PUT 403 无需静默降级
const BOT_TYPE_LABELS = {
  dingtalk: '钉钉',
  feishu: '飞书',
  wecom: '企业微信'
}

const loading = ref(false)
const submitting = ref(false)
const formRef = ref(null)
const bots = ref([])
const updatedAt = ref(null)

const form = reactive({
  email_poll_enabled: true,
  email_poll_interval_seconds: 60,
  error_notify_bot_id: null
})

const rules = {
  // 后端契约范围 5-3600，超限 400 Validation_Error；el-input-number 已钳位，这里是兜底
  email_poll_interval_seconds: [
    { required: true, message: '请输入轮询间隔', trigger: 'blur' },
    { type: 'integer', min: 5, max: 3600, message: '轮询间隔范围为 5-3600 秒', trigger: 'blur' }
  ]
}

const formatDate = (dateString) => {
  if (!dateString) return '-'
  return new Date(dateString).toLocaleString('zh-CN')
}

const applySettings = (data) => {
  form.email_poll_enabled = !!data.email_poll_enabled
  form.email_poll_interval_seconds = data.email_poll_interval_seconds ?? 60
  form.error_notify_bot_id = data.error_notify_bot_id ?? null
  updatedAt.value = data.updated_at || null
}

const loadSettings = async () => {
  loading.value = true
  try {
    const res = await schedulerApi.getSettings()
    applySettings(res.data || {})
  } catch (error) {
    console.error('加载调度器配置失败:', error)
  } finally {
    loading.value = false
  }
}

const loadBots = async () => {
  try {
    // 候选机器人一次性拉满（邮件模块标准分页外壳）；机器人是轻量配置，单页 100 足够
    const res = await emailApi.getNotificationBots({ page: 1, per_page: 100 })
    bots.value = res.data.items || []
  } catch (error) {
    console.error('加载通知机器人列表失败:', error)
    bots.value = []
  }
}

const handleSave = async () => {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  clearFieldErrors()
  submitting.value = true
  try {
    // error_notify_bot_id 显式传 null = 清除通知；select 清空后可能是 undefined/''，统一归一为 null
    const botId = form.error_notify_bot_id
    const res = await schedulerApi.updateSettings({
      email_poll_enabled: form.email_poll_enabled,
      email_poll_interval_seconds: form.email_poll_interval_seconds,
      error_notify_bot_id: (botId === undefined || botId === '') ? null : botId
    })
    // PUT 200 返回更新后的完整配置，直接回填
    applySettings(res.data || {})
    ElMessage.success('已保存，修改即时生效')
  } catch (error) {
    applyApiError(error)
    console.error('保存调度器配置失败:', error)
  } finally {
    submitting.value = false
  }
}

// 登录成功后重拉（全局事件约定，同 MailboxManagement）
const handleLoginSuccess = () => {
  loadSettings()
  loadBots()
}

onMounted(() => {
  loadSettings()
  loadBots()
  window.addEventListener('login-success', handleLoginSuccess)
})

onBeforeUnmount(() => {
  window.removeEventListener('login-success', handleLoginSuccess)
})
</script>

<style scoped>
.scheduler-settings {
  padding: 24px 20px;
  box-sizing: border-box;
}

.settings-form {
  max-width: 760px;
}

.field-hint {
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.unit-text {
  margin-left: 8px;
  color: var(--el-text-color-regular);
}

.risk-alert {
  width: 100%;
}

.bot-select {
  width: 320px;
}

.bot-option-name {
  margin-right: 8px;
}

.form-footer {
  display: flex;
  align-items: center;
  gap: 16px;
}

.updated-at {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
