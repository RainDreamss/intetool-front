<template>
  <div class="email-monitor-container">
    <el-card class="box-card">
      <!-- 页面标题已由导航栏承载，注释卡片头部
      <template #header>
        <div class="card-header">
          <span>邮件监控管理</span>
          <el-icon class="header-icon"><Message /></el-icon>
        </div>
      </template>
      -->
      <div class="card-content">
        <el-tabs v-model="activeTab" type="border-card" class="monitor-tabs">
          <el-tab-pane name="shield">
            <template #label>
              <div class="tab-label">
                <el-icon><Hide /></el-icon>
                <span>屏蔽规则</span>
              </div>
            </template>
            <ShieldRuleManagement v-if="activeTab === 'shield'" />
          </el-tab-pane>
          <el-tab-pane name="forward">
            <template #label>
              <div class="tab-label">
                <el-icon><Share /></el-icon>
                <span>转发规则</span>
              </div>
            </template>
            <ForwardRuleManagement v-if="activeTab === 'forward'" />
          </el-tab-pane>
          <el-tab-pane name="mailbox">
            <template #label>
              <div class="tab-label">
                <el-icon><Postcard /></el-icon>
                <span>邮箱账户</span>
              </div>
            </template>
            <MailboxManagement v-if="activeTab === 'mailbox'" />
          </el-tab-pane>
          <el-tab-pane name="bot">
            <template #label>
              <div class="tab-label">
                <el-icon><Bell /></el-icon>
                <span>通知机器人</span>
              </div>
            </template>
            <NotificationBotManagement v-if="activeTab === 'bot'" />
          </el-tab-pane>
          <!-- 轮询设置（后端 afbb4d7 调度器配置）：读写均需 admin/oper，其他角色不显示页签 -->
          <el-tab-pane v-if="canManage" name="scheduler">
            <template #label>
              <div class="tab-label">
                <el-icon><Timer /></el-icon>
                <span>轮询设置</span>
              </div>
            </template>
            <SchedulerSettings v-if="activeTab === 'scheduler'" />
          </el-tab-pane>
        </el-tabs>
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
//  图标原用于已注释的页面标题头部，恢复头部时一并加回
import { Postcard, Bell, Share, Hide, Timer } from '@element-plus/icons-vue'
import { useUserStore } from '../stores/userStore'
import MailboxManagement from './email/MailboxManagement.vue'
import NotificationBotManagement from './email/NotificationBotManagement.vue'
import ForwardRuleManagement from './email/ForwardRuleManagement.vue'
import ShieldRuleManagement from './email/ShieldRuleManagement.vue'
import SchedulerSettings from './email/SchedulerSettings.vue'

const userStore = useUserStore()
// 轮询设置页签的角色门禁只是 UI 显隐，真实权限校验在后端（GET/PUT 均 admin/oper）
const canManage = computed(() => userStore.isAdmin || userStore.isOperator)

const activeTab = ref('shield')
</script>

<style scoped>
.email-monitor-container {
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
  display: flex;
  flex-direction: column;
}

:deep(.el-card__header) {
  background-color: var(--it-bg-soft);
  border-bottom: 1px solid var(--it-border-lighter);
}

.monitor-tabs {
  border-radius: 8px;
  border: none;
  box-shadow: 0 2px 12px 0 rgba(0, 0, 0, 0.05);
  overflow: hidden;
  box-sizing: border-box;
}

.tab-label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 500;
}

.tab-label .el-icon {
  font-size: 18px;
}

:deep(.el-tabs--border-card) {
  background: var(--it-bg-card);
  border: none;
  box-sizing: border-box;
}

:deep(.el-tabs--border-card > .el-tabs__header) {
  background: var(--it-bg-soft);
  border-bottom: 1px solid var(--it-border-lighter);
  margin: 0;
}

:deep(.el-tabs--border-card > .el-tabs__header .el-tabs__nav-wrap::after) {
  display: none;
}

:deep(.el-tabs--border-card > .el-tabs__header .el-tabs__item) {
  color: var(--it-text-regular);
  font-weight: 500;
  padding: 0 24px;
  height: 48px;
  line-height: 48px;
  transition: all 0.3s ease;
  border: none;
}

:deep(.el-tabs--border-card > .el-tabs__header .el-tabs__item:hover) {
  color: var(--it-color-primary);
  background: rgba(64, 158, 255, 0.05);
}

:deep(.el-tabs--border-card > .el-tabs__header .el-tabs__item.is-active) {
  color: var(--it-color-primary);
  background: var(--it-bg-card);
  font-weight: 600;
  border-bottom: 2px solid var(--it-color-primary);
  box-shadow: 0 -2px 8px rgba(64, 158, 255, 0.1);
}

:deep(.el-tabs--border-card > .el-tabs__content) {
  padding: 0;
  box-sizing: border-box;
  background: var(--it-bg-card);
}

@media (max-width: 768px) {
  .email-monitor-container {
    padding: 10px;
  }
  
  .box-card {
    min-height: calc(100vh - 100px);
  }
  
  .card-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }
  
  :deep(.el-tabs--border-card > .el-tabs__content) {
    padding: 16px;
  }
  
  :deep(.el-tabs--border-card > .el-tabs__header .el-tabs__item) {
    padding: 0 16px;
    font-size: 14px;
  }
}
</style>
