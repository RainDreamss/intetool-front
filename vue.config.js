const { defineConfig } = require('@vue/cli-service')

// 开发态后端地址一律走环境变量，严禁在此硬编码任何环境的 IP / 域名。
// Vue CLI 会在读取本文件之前加载 .env / .env.development / .env.*.local，
// 所以这里可以直接读 process.env。
// 本地覆盖请写 .env.development.local（已被 gitignore），不要改本文件。
const API_TARGET = process.env.DEV_PROXY_API || 'http://127.0.0.1:5000'

module.exports = defineConfig({
  transpileDependencies: true,
  // 开发服务器配置：代理解决 CORS 跨域问题
  devServer: {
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
