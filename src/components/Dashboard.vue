<template>
  <div class="dashboard-container">
    <el-card class="welcome-card">
      <!-- 页面标题已由导航栏承载，注释卡片头部
      <template #header>
        <div class="card-header">
          <span>欢迎回来 {{ userName }}</span>
          <span>{{ currentDate }}</span>
        </div>
      </template>
      -->
      <div class="welcome-content">
        <!-- <h2>您好 {{ userName }}</h2>
        <p>今天是 {{ currentDate }}</p>
        <p>这是InteTool的仪表盘页面</p> -->
        <p>这是里 InteTool 集成工具</p>
        <p>更多功能模块还赶来的路上，页面与可能行可能随时变动，请见谅</p>
        <p>目前支持的模块：共享带宽IP排行查询，邮件监控，Hosts管理，密码生成器，OP查询，分组管理</p>
      </div>
    </el-card>
  </div>
</template>

<!-- 组件名称定义 -->

<script>
export default {
  name: 'MonitorDashboard'
}
</script>

<script setup>
import { ref, onMounted } from 'vue'
// computed 随 currentDate（已注释的头部日期）暂时移除

// 响应式数据
const userName = ref('')

// 计算属性 - 当前日期（随页面标题头部一起注释，恢复头部时一并恢复）
// const currentDate = computed(() => {
//   const now = new Date()
//   const year = now.getFullYear()
//   const month = String(now.getMonth() + 1).padStart(2, '0')
//   const day = String(now.getDate()).padStart(2, '0')
//   const weekDays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
//   const weekDay = weekDays[now.getDay()]
//
//   return `${year}-${month}-${day} ${weekDay}`
// })

// 生命周期钩子
onMounted(() => {
  // 可以在这里获取用户信息和仪表盘数据
  const savedUser = localStorage.getItem('currentUser')
  if (savedUser) {
    const user = JSON.parse(savedUser)
    userName.value = user.name || '管理员'
  }
  
  // 模拟从API获取数据
  // fetchDashboardData()
})
</script>

<style scoped>
.dashboard-container {
  padding: 8px;
  min-height: calc(100vh - 40px);
}

.welcome-card {
  width: 100%;
  min-height: calc(100vh - 40px);
  margin-bottom: 20px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 16px;
  font-weight: bold;
}

.welcome-content {
  text-align: center;
  padding: 40px 20px;
}

.welcome-content h2 {
  margin-bottom: 10px;
  color: #303133;
  font-size: 24px;
}

.welcome-content p {
  color: #606266;
  margin-bottom: 8px;
  font-size: 16px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 20px;
  margin-top: 20px;
}

.stat-card {
  display: flex;
  align-items: center;
  padding: 20px;
  background: #fafafa;
  border-radius: 8px;
}

.stat-icon {
  width: 60px;
  height: 60px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 20px;
  font-size: 24px;
}

.temperature-icon {
  background-color: #fff7e6;
  color: #fa8c16;
}

.map-icon {
  background-color: #e6f7ff;
  color: #1890ff;
}

.user-icon {
  background-color: #f6ffed;
  color: #52c41a;
}

.stat-content {
  flex: 1;
}

.stat-value {
  font-size: 28px;
  font-weight: bold;
  color: #303133;
  margin-bottom: 5px;
}

.stat-label {
  font-size: 14px;
  color: #606266;
}

:deep(.el-card__header) {
  background-color: #fafafa;
  border-bottom: 1px solid #ebeef5;
  padding: 18px 20px;
}
</style>