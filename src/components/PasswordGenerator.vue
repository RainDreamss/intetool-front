<template>
  <div class="password-generator-container">
    <el-card class="box-card">
      <!-- 页面标题已由导航栏承载，注释卡片头部
      <template #header>
        <div class="card-header">
          <span>密码生成器</span>
        </div>
      </template>
      -->
      <div class="card-content">
        <!-- 密码选项 - 同一行布局 -->
        <div class="password-options-row">
          <el-form label-width="80px" :inline="true">
            <!-- 密码长度 -->
            <el-form-item label="密码长度">
              <el-slider
                v-model="passwordLength"
                :min="8"
                :max="50"
                :step="1"
                show-input
                :input-size="'small'"
                style="width: 250px;"
              />
            </el-form-item>

            <!-- 密码生成数量 -->
            <el-form-item label="生成数量">
              <el-input-number
                v-model="passwordCount"
                :min="1"
                :max="100"
                :step="1"
                :input-size="'small'"
                style="width: 120px;"
              />
            </el-form-item>

            <!-- 特殊符号选项 -->
            <el-form-item label="特殊符号">
              <el-switch
                v-model="includeSpecialChars"
                active-text="是"
                inactive-text="否"
              />
            </el-form-item>
            
            <!-- 自定义特殊字符输入框（仅在特殊符号开关开启时显示） -->
            <el-form-item label="自定义" v-if="includeSpecialChars">
              <div>
                <el-input
                  v-model="customSpecialChars"
                  placeholder="留空则使用默认字符"
                  clearable
                  style="width: 250px;"
                  :input-size="'small'"
                />
                <el-tooltip
                  :content="'默认特殊字符：' + defaultSpecialChars"
                  placement="top"
                  effect="dark"
                >
                  <el-icon class="info-icon">
                    <InfoFilled />
                  </el-icon>
                </el-tooltip>
              </div>
            </el-form-item>

            <!-- 生成按钮和复制全部按钮 -->
            <el-form-item>
              <el-button type="primary" @click="generatePassword" style="margin-right: 10px;">
                <el-icon><RefreshLeft /></el-icon>
                生成密码
              </el-button>
              <el-button type="success" @click="copyAllPasswords" v-if="passwordList.length > 0">
                <el-icon><DocumentCopy /></el-icon>
                一键复制全部
              </el-button>
            </el-form-item>
          </el-form>
        </div>

        <!-- 复制状态提示 -->
        <div class="copy-status-section" v-if="copyAllMessage">
          <el-tooltip
            :content="copyAllMessage"
            :effect="'dark'"
            :show-after="500"
            :enterable="false"
          >
            <span class="copy-status">{{ copyAllMessage }}</span>
          </el-tooltip>
        </div>

        <!-- 生成的多个密码显示区域 -->
        <div class="passwords-list" v-if="passwordList.length > 0">
          <div class="password-item" v-for="(password, index) in passwordList" :key="index">
            <span class="password-number">{{ index + 1 }}.</span>
            <span class="password-text">{{ password }}</span>
            <el-button 
              size="small" 
              text
              type="primary"
              @click="copyToClipboard(password)"
              :loading="copying && generatedPassword === password"
            >
              <el-icon><DocumentCopy /></el-icon>
            </el-button>
          </div>
        </div>
      </div>
      
      <!-- 密码强度指示器 - 移至页面底部 -->
      <div class="password-strength" v-if="generatedPassword">
        <h4>密码强度</h4>
        <div class="strength-indicator">
          <el-progress
            :percentage="passwordStrength"
            :status="strengthStatus"
            :format="strengthFormat"
          />
        </div>
        <p class="strength-hint">{{ strengthHint }}</p>
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { ElMessage } from 'element-plus'
import { DocumentCopy, RefreshLeft, InfoFilled } from '@element-plus/icons-vue'

// 响应式数据
const generatedPassword = ref('')
const passwordLength = ref(12)
const includeSpecialChars = ref(false)
const customSpecialChars = ref('') // 自定义特殊字符
const copying = ref(false)
const copyMessage = ref('复制')
const passwordList = ref([]) // 存储多个生成的密码
const passwordCount = ref(20) // 生成密码的数量
const copyAllMessage = ref('') // 复制全部状态提示

// 字符集定义
const lowerCaseChars = 'abcdefghijklmnopqrstuvwxyz'
const upperCaseChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const numberChars = '0123456789'
const defaultSpecialChars = '!@#$%^&*()_+-='

// 计算当前使用的特殊字符集
const currentSpecialChars = computed(() => {
  if (includeSpecialChars.value) {
    // 如果用户输入了自定义特殊字符，使用自定义字符，否则使用默认字符
    return customSpecialChars.value || defaultSpecialChars
  }
  return ''
})



// 生成单个密码
const generateSinglePassword = () => {
  let allChars = lowerCaseChars + upperCaseChars + numberChars
  const specialCharsToUse = currentSpecialChars.value
  
  if (specialCharsToUse) {
    allChars += specialCharsToUse
  }

  let password = ''
  
  // 确保至少包含一个小写字母
  password += lowerCaseChars.charAt(Math.floor(Math.random() * lowerCaseChars.length))
  
  // 确保至少包含一个大写字母
  password += upperCaseChars.charAt(Math.floor(Math.random() * upperCaseChars.length))
  
  // 确保至少包含一个数字
  password += numberChars.charAt(Math.floor(Math.random() * numberChars.length))
  
  // 如果包含特殊字符，确保至少有一个
  if (specialCharsToUse) {
    password += specialCharsToUse.charAt(Math.floor(Math.random() * specialCharsToUse.length))
  }
  
  // 填充剩余字符
  const remainingLength = passwordLength.value - password.length
  for (let i = 0; i < remainingLength; i++) {
    password += allChars.charAt(Math.floor(Math.random() * allChars.length))
  }
  
  // 打乱密码字符顺序
  return shuffleString(password)
}

// 生成多个密码
const generatePassword = () => {
  const newPasswordList = []
  // 根据用户设置的数量生成密码
  for (let i = 0; i < passwordCount.value; i++) {
    newPasswordList.push(generateSinglePassword())
  }
  passwordList.value = newPasswordList
  // 设置第一个密码为当前显示的密码
  if (newPasswordList.length > 0) {
    generatedPassword.value = newPasswordList[0]
  }
}

// 打乱字符串
const shuffleString = (str) => {
  const array = str.split('')
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[array[i], array[j]] = [array[j], array[i]]
  }
  return array.join('')
}

// 复制到剪贴板
const copyToClipboard = async (password = generatedPassword.value) => {
  if (!password) {
    ElMessage.warning('请先生成密码')
    return
  }

  copying.value = true
  copyMessage.value = '复制中...'
  
  try {
    // 检查navigator.clipboard是否存在
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(password)
    } else {
      // 降级方案：使用传统的document.execCommand方法
      const textArea = document.createElement('textarea')
      textArea.value = password
      textArea.style.position = 'fixed'
      textArea.style.left = '-999999px'
      textArea.style.top = '-999999px'
      document.body.appendChild(textArea)
      textArea.focus()
      textArea.select()
      
      try {
        const successful = document.execCommand('copy')
        if (!successful) {
          throw new Error('execCommand failed')
        }
      } catch (err) {
        throw new Error('降级复制也失败')
      } finally {
        document.body.removeChild(textArea)
      }
    }
    
    copyMessage.value = '已复制'
    ElMessage.success('密码已复制到剪贴板')
    
    // 3秒后恢复按钮状态
    setTimeout(() => {
      copyMessage.value = '复制'
      copying.value = false
    }, 3000)
  } catch (error) {
    console.error('复制失败:', error)
    copyMessage.value = '复制失败'
    ElMessage.error('复制失败，请手动复制')
    
    // 3秒后恢复按钮状态
    setTimeout(() => {
      copyMessage.value = '复制'
      copying.value = false
    }, 3000)
  }
}

// 复制全部密码到剪贴板
const copyAllPasswords = async () => {
  // 将所有密码合并为一个字符串，每个密码占一行
  const allPasswords = passwordList.value.join('\n')
  
  try {
    // 检查navigator.clipboard是否存在
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(allPasswords)
    } else {
      // 降级方案：使用传统的document.execCommand方法
      const textArea = document.createElement('textarea')
      textArea.value = allPasswords
      textArea.style.position = 'fixed'
      textArea.style.left = '-999999px'
      textArea.style.top = '-999999px'
      document.body.appendChild(textArea)
      textArea.focus()
      textArea.select()
      
      try {
        const successful = document.execCommand('copy')
        if (!successful) {
          throw new Error('execCommand failed')
        }
      } catch (err) {
        throw new Error('降级复制也失败')
      } finally {
        document.body.removeChild(textArea)
      }
    }
    
    copyAllMessage.value = `已复制全部${passwordList.value.length}个密码`
    setTimeout(() => {
      copyAllMessage.value = ''
    }, 3000)
  } catch (err) {
    console.error('复制全部失败:', err)
    copyAllMessage.value = '复制失败'
    ElMessage.error('复制失败，请手动复制')
    setTimeout(() => {
      copyAllMessage.value = ''
    }, 3000)
  }
}

// 计算密码强度
const passwordStrength = computed(() => {
  if (!generatedPassword.value) return 0
  
  let strength = 0
  const password = generatedPassword.value
  
  // 长度评分
  if (password.length >= 8 && password.length <= 12) strength += 20
  else if (password.length > 12 && password.length <= 16) strength += 30
  else if (password.length > 16) strength += 40
  
  // 包含小写字母
  if (/[a-z]/.test(password)) strength += 15
  
  // 包含大写字母
  if (/[A-Z]/.test(password)) strength += 15
  
  // 包含数字
  if (/[0-9]/.test(password)) strength += 15
  
  // 包含特殊字符
  if (includeSpecialChars.value && currentSpecialChars.value) {
    // 创建一个包含所有特殊字符的正则表达式
    const specialCharsRegex = new RegExp(`[${currentSpecialChars.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}]`)
    if (specialCharsRegex.test(password)) strength += 15
  }
  
  return Math.min(strength, 100)
})

// 密码强度状态
const strengthStatus = computed(() => {
  const strength = passwordStrength.value
  if (strength < 40) return 'danger'
  if (strength < 70) return 'warning'
  return 'success'
})

// 密码强度显示格式
const strengthFormat = () => {
  const strength = passwordStrength.value
  if (strength < 40) return '弱'
  if (strength < 70) return '中'
  return '强'
}

// 密码强度提示
const strengthHint = computed(() => {
  const strength = passwordStrength.value
  if (strength < 40) return '密码强度较弱，建议增加长度并使用特殊字符'
  if (strength < 70) return '密码强度中等，可考虑增加长度'
  return '密码强度较强，可以安全使用'
})

// 组件挂载时生成一个默认密码
generatePassword()
</script>

<style scoped>
.password-generator-container {
  padding: 8px;
  min-height: calc(100vh - 40px);
}

.box-card {
  width: 100%;
  min-height: calc(100vh - 40px);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 16px;
  font-weight: bold;
}

.card-content {
  padding: 20px 0;
}

.card-content .el-input {
  margin-right: 10px;
  margin-bottom: 10px;
}

.card-content .el-form-item {
  margin-bottom: 20px;
}

.card-content .el-button {
  margin-bottom: 10px;
}

.card-content .el-slider {
  margin-bottom: 10px;
}

.card-content .el-input-number {
  margin-bottom: 10px;
}

.card-content .el-switch {
  margin-bottom: 10px;
}

.card-content .el-progress {
  margin-bottom: 10px;
}

.card-content .el-form {
  margin-top: 10px;
}

/* 密码选项行 */
.password-options-row {
  margin-bottom: 15px;
  margin-top: -10px;
}

.card-content .el-form-item {
  margin-bottom: 20px;
}


.password-display {
  margin-bottom: 24px;
}

.password-input {
  font-size: 18px;
  font-family: 'Courier New', monospace;
  letter-spacing: 1px;
}

.password-options {
  margin-bottom: 24px;
}

.length-control {
  display: flex;
  align-items: center;
}

.password-strength h4 {
  margin-bottom: 12px;
  color: var(--it-text-primary);
}

.strength-hint {
  margin-top: 8px;
  font-size: 14px;
  color: var(--it-text-regular);
}

/* 密码列表样式 */
.passwords-list {
  margin-top: 20px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 12px;
  max-height: 400px;
  overflow-y: auto;
  padding: 10px;
  background-color: var(--it-bg-card);
  border-radius: 8px;
  border: 1px solid var(--it-border-lighter);
}

/* 密码项样式 */
.password-item {
  display: flex;
  align-items: center;
  padding: 12px;
  background-color: var(--it-bg-soft);
  border: 1px solid var(--it-border-light);
  border-radius: 6px;
  transition: all 0.3s ease;
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
}

/* 密码项悬停效果 */
.password-item:hover {
  background-color: var(--it-color-primary-soft);
  border-color: var(--it-color-primary);
  box-shadow: 0 2px 8px rgba(64, 158, 255, 0.15);
}

/* 密码序号 */
.password-number {
  font-weight: bold;
  margin-right: 8px;
  color: var(--it-text-regular);
  min-width: 24px;
  text-align: right;
}

/* 密码文本 */
.password-text {
  flex: 1;
  word-break: break-all;
  font-size: 14px;
  color: var(--it-text-primary);
  padding: 0 8px;
}

/* 复制状态提示区域 */
.copy-status-section {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  margin: 10px 0;
}

/* 复制状态提示 */
.copy-status {
  font-size: 14px;
  color: var(--it-color-success);
  min-width: 120px;
}

/* 密码生成数量输入框样式优化 */
.el-input-number {
  width: 120px;
}

/* 当前使用的特殊字符显示样式 */
.current-special-chars {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 5px;
}

.chars-label {
  font-size: 12px;
  color: var(--it-text-regular);
  white-space: nowrap;
}

.chars-tag {
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
  font-size: 12px;
  padding: 2px 8px;
  transition: all 0.3s ease;
}

.default-chars-placeholder {
  background-color: var(--it-bg-soft);
  border-color: var(--it-border-base);
  color: var(--it-text-secondary);
  padding: 2px 12px;
  position: relative;
  cursor: help;
}

.default-chars-placeholder:hover {
  background-color: var(--it-color-primary-soft);
  border-color: var(--it-color-primary);
  color: var(--it-color-primary);
}

.hint-text {
  font-size: 11px;
  margin-left: 5px;
  font-family: inherit;
  color: var(--it-text-secondary);
  cursor: help;
}

/* 默认字符提示框样式 */
.default-chars-tooltip {
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
  font-size: 12px;
}

.default-chars-tooltip .el-tooltip__popper-content {
  white-space: nowrap;
}

.info-icon {
  color: var(--it-color-primary);
  font-size: 14px;
  cursor: pointer;
  margin-left: 8px;
}

/* 复制按钮样式优化 */
.password-item .el-button {
  color: var(--it-text-secondary);
  transition: color 0.3s ease;
  padding: 0 8px;
}

/* 响应式调整 */
@media (max-width: 768px) {
  /* 状态提示在中小屏幕上的样式 */
  .copy-status {
    min-width: auto;
  }
  
  /* 密码选项行在中小屏幕上的调整 */
  .password-options-row {
    margin-top: -5px;
  }
}

@media (max-width: 480px) {
  /* 按钮在小屏幕上的调整 */
  .el-form-item .el-button {
    width: 100%;
    margin-bottom: 8px;
    margin-right: 0 !important;
  }
  
  /* 密码选项行在小屏幕上的调整 */
  .password-options-row {
    margin-top: 0;
  }
}

.password-item:hover .el-button {
  color: var(--it-color-primary);
}

.password-item .el-button:hover {
  color: #66b1ff;
  background-color: transparent;
}

/* 响应式样式 */
@media (max-width: 768px) {
  .password-generator-container {
    padding: 12px;
  }
  
  .box-card {
    padding: 12px;
  }
  
  .card-content {
    padding: 12px 0;
  }
  
  /* 密码选项在中等屏幕的布局 */
  .password-options-row .el-form {
    display: flex;
    flex-wrap: wrap;
    gap: 15px;
  }
  
  .password-options-row .el-form-item {
    margin-right: 0 !important;
    margin-bottom: 15px !important;
  }
  
  /* 当前使用字符在中等屏幕的样式 */
  .current-special-chars {
    flex-direction: column;
    align-items: flex-start;
    gap: 5px;
  }
  
  .hint-text {
    display: block;
    margin-left: 0;
    margin-top: 2px;
    font-size: 10px;
  }
  
  /* 密码列表响应式 */
  .passwords-list {
    grid-template-columns: 1fr;
    gap: 10px;
    padding: 8px;
    max-height: 350px;
  }
  
  .password-item {
    padding: 10px;
  }
  
  /* 强度指示器响应式 */
  .password-strength {
    padding: 10px 0;
  }
}

/* 小屏幕响应式 */
@media (max-width: 480px) {
  .password-generator-container {
    padding: 8px;
  }
  
  .card-header {
    font-size: 14px;
  }
  
  /* 密码选项在小屏幕的布局 */
  .password-options-row .el-form {
    flex-direction: column;
    gap: 0;
  }
  
  .password-options-row .el-form-item {
    margin-right: 0 !important;
    width: 100%;
  }
  
  .password-options-row .el-slider {
    width: 100% !important;
  }
  
  .password-options-row .el-input {
    width: 100% !important;
  }
  
  
  .current-special-chars {
    flex-direction: column;
    align-items: flex-start;
    gap: 5px;
  }
  
  .chars-tag {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    display: inline-block;
  }
  
  .hint-text {
    display: block;
    margin-left: 0;
    margin-top: 2px;
    font-size: 10px;
  }
  
  /* 密码列表优化 */
  .passwords-list {
    max-height: 300px;
    gap: 8px;
  }
  
  .password-text {
    font-size: 13px;
  }
}

/* 大屏幕优化 */
@media (min-width: 1200px) {
  .passwords-list {
    grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
    max-height: 500px;
  }
}

:deep(.el-card__header) {
  background-color: var(--it-bg-soft);
  border-bottom: 1px solid var(--it-border-lighter);
  padding: 18px 20px;
}
</style>
