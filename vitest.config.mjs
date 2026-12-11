import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

// 测试专用配置，不参与 webpack 构建（vue.config.js 才是构建配置）。
// 依赖与 scripts 已于 2026-12-12 就位，分层策略与用例说明见 tests/README.md。
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.spec.js'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/services/**', 'src/stores/**', 'src/utils/**']
    }
  }
})
