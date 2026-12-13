<template>
  <div class="not-found-container">
    <el-card class="not-found-card">
      <div class="not-found-content">
        <div class="error-code">404</div>
        <div class="error-message">页面未找到</div>
        <div class="error-description">
          抱歉，您访问的页面不存在或已被移除
        </div>
        <el-button type="primary" @click="goHome" class="go-home-btn">
          返回首页
        </el-button>
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router'

const router = useRouter()

const goHome = () => {
  router.push('/')
}
</script>

<style scoped>
.not-found-container {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: calc(100vh - 40px);
  padding: 20px;
}

.not-found-card {
  width: 100%;
  max-width: 500px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.not-found-content {
  text-align: center;
  padding: 40px 20px;
}

.error-code {
  font-size: 96px;
  font-weight: bold;
  color: var(--it-color-primary);
  margin-bottom: 20px;
} 

.error-message {
  font-size: 24px;
  font-weight: 600;
  color: var(--it-text-primary);
  margin-bottom: 10px;
}

.error-description {
  font-size: 14px;
  color: var(--it-text-regular);
  margin-bottom: 30px;
  line-height: 1.6;
}

.go-home-btn {
  font-size: 16px;
  padding: 10px 24px;
}
</style>