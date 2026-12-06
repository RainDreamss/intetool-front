import { ref } from 'vue'

// 后台任务轮询器：资产同步 / 告警规则同步 / 告警扫描共用同一任务模型
// （发起接口返回 202 + 任务行，前端轮询详情端点至终态，见后端 docs/*_api.md「后台任务模型」）。
// 终态：success / partial / failed（协作式取消最终也落到 failed，error="cancelled by user"）。
//
// 用法：
//   const poller = createTaskPoller({
//     fetchTask: id => cloudResourceApi.getSync(id),
//     onTerminal: task => { ...按状态刷新列表/展示横幅... }
//   })
//   poller.start(res.data)            // 传入发起接口返回的任务行
//   onUnmounted(() => poller.stop())  // 组件卸载必须停表，否则轮询泄漏
export function createTaskPoller({ fetchTask, intervalMs = 3000, onUpdate = null, onTerminal = null }) {
  const TERMINAL_STATUSES = ['success', 'partial', 'failed']
  // 连续轮询失败（401 会话过期 / 后端重启等）达到上限即停表，避免无限重试轰炸拦截器
  const MAX_CONSECUTIVE_ERRORS = 3

  const task = ref(null) // 最近一次任务行，模板直接绑 status/phase/progress
  const polling = ref(false) // 轮询中（按钮 loading、防重复提交用；后端另有 409 兜底）
  let timer = null
  let consecutiveErrors = 0

  const isTerminal = (row) => TERMINAL_STATUSES.includes(row?.status)

  const stop = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    polling.value = false
  }

  const tick = async () => {
    timer = null
    if (!task.value) return stop()
    try {
      const res = await fetchTask(task.value.id)
      consecutiveErrors = 0
      const row = res?.data
      if (!row) return stop()
      task.value = row
      if (onUpdate) onUpdate(row)
      if (isTerminal(row)) {
        stop()
        if (onTerminal) onTerminal(row)
        return
      }
    } catch (error) {
      // 用户提示已由 api.js 拦截器统一弹出，这里只控制重试节奏
      consecutiveErrors += 1
      console.error(`任务轮询失败（连续第 ${consecutiveErrors} 次）:`, error)
      if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
        stop()
        return
      }
    }
    timer = setTimeout(tick, intervalMs)
  }

  const start = (taskRow) => {
    stop()
    if (!taskRow?.id) return
    task.value = taskRow
    consecutiveErrors = 0
    if (isTerminal(taskRow)) {
      if (onTerminal) onTerminal(taskRow)
      return
    }
    polling.value = true
    if (onUpdate) onUpdate(taskRow)
    timer = setTimeout(tick, intervalMs)
  }

  return { task, polling, start, stop, isTerminal }
}
