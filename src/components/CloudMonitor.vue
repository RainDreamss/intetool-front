<template>
  <div class="cloud-monitor-container">
    <el-card class="box-card">
      <!-- 页面标题已由导航栏承载，注释卡片头部
      <template #header>
        <div class="card-header">
          <span>云监控管理</span>
        </div>
      </template>
      -->
      <div class="card-content">
        <!-- 内容区域暂为空，可根据需求添加具体功能 -->
        <el-empty description="云监控管理功能正在开发中" />
      </div>
    </el-card>
  </div>
</template>

<script setup>
// 云监控管理组件逻辑
</script>

<style scoped>
.cloud-monitor-container {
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
  justify-content: center;
  align-items: center;
  min-height: calc(100vh - 160px);
}

:deep(.el-card__header) {
  background-color: #fafafa;
  border-bottom: 1px solid #ebeef5;
  padding: 18px 20px;
}
</style>