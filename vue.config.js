const { defineConfig } = require('@vue/cli-service')

// 开发态后端地址一律走环境变量，严禁在此硬编码任何环境的 IP / 域名。
// Vue CLI 会在读取本文件之前加载 .env / .env.development / .env.*.local，
// 所以这里可以直接读 process.env。
// 本地覆盖请写 .env.development.local（已被 gitignore），不要改本文件。
const API_TARGET = process.env.DEV_PROXY_API || 'http://127.0.0.1:5000'

module.exports = defineConfig({
  transpileDependencies: true,
  // 生产构建不输出 sourcemap：.map 文件可完整还原源码与注释，dist 一旦公开发布等于摊开源码。
  // 代价仅是生产环境报错堆栈为压缩后不可读，不影响开发调试（dev server 有自己的 sourcemap）。
  // 决策背景见 docs/deployment.md 第七节。
  productionSourceMap: false,
  // 开发服务器配置：代理解决 CORS 跨域问题
  devServer: {
    // dev overlay 过滤良性浏览器错误（仅影响开发态全屏红报错，生产无此机制）：
    // ResizeObserver loop 通知 = resize 回调引发的布局变化单帧内未派发完，浏览器下一帧
    // 自动补发，功能不受影响；element-plus 表格/Tab 显隐切换（尤其含固定列）时高发。
    // 其余运行时错误照常弹 overlay，不要扩大过滤范围。
    client: {
      overlay: {
        runtimeErrors: (error) => {
          const benign = /^ResizeObserver loop (completed with undelivered notifications|limit exceeded)\.?$/
          return !benign.test(error?.message || '')
        }
      }
    },
    proxy: {
      // pathRewrite 沿用历史写法（替换目标无前导斜杠），实网验证可用。
      // 看着像笔误但不要顺手「修正」：改动前先跑通一次真实请求，见 docs/development.md 第二节。
      '/api': {
        target: API_TARGET,
        changeOrigin: true, // 开启跨域
        pathRewrite: {
          '^/api': 'api' // 保持 API 路径不变
        }
      }
    }
  }
})
