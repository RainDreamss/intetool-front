<template>
  <el-tag :type="tagType" size="small" effect="light">{{ label }}</el-tag>
</template>

<script setup>
import { computed } from 'vue'

// 后台任务状态徽章（资产同步 / 规则同步 / 告警扫描三条任务流共用）：
// pending/running=蓝  success=绿  partial=黄（数据可能不全）  failed=红（绝不能渲染成空数据）
const props = defineProps({
  status: { type: String, default: '' }
})

const STATUS_MAP = {
  pending: { type: 'primary', label: '排队中' },
  running: { type: 'primary', label: '进行中' },
  success: { type: 'success', label: '成功' },
  partial: { type: 'warning', label: '部分成功' },
  failed: { type: 'danger', label: '失败' }
}

const tagType = computed(() => STATUS_MAP[props.status]?.type || 'info')
const label = computed(() => STATUS_MAP[props.status]?.label || props.status || '未知')
</script>
