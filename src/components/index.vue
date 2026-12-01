<template>
    <el-tabs
    v-model="activeName"
    type="card"
    class="demo-tabs"
    @tab-click="handleClick(row)"
  >
    <el-tab-pane label="User" name="first">User</el-tab-pane>
    <el-tab-pane label="Config" name="second">Config</el-tab-pane>
    <el-tab-pane label="Role" name="third">Role</el-tab-pane>
    <el-tab-pane label="Task" name="fourth">Task</el-tab-pane>
  </el-tabs>
</template>

<script>
export default {
  name: 'MonitorDashboard'
}
</script>

<script setup>
// eslint-disable-next-line no-undef
// 导入必要的模块
import { ref } from 'vue'

// 如果需要使用 props，可以直接定义但不赋值给变量
// eslint-disable-next-line no-undef
defineProps({
  msg: String
})

// 定义响应式数据
const activeName = ref('first')

// 定义事件处理函数
const handleClick = (row) => {
  // 处理点击事件
  console.log('Tab clicked:', row)
}
</script>

<!-- Add "scoped" attribute to limit CSS to this component only -->
<style scoped>

</style>
