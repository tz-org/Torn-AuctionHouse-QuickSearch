import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// GitHub Pages 项目页固定在子路径 /<repo>/ 下，不绑自定义域名（ADR-0003）。
// 仅生产构建注入 base；开发服务器与测试保持根路径，避免本地调试也要带前缀。
const PAGES_BASE = '/Torn-AuctionHouse-QuickSearch/'

export default defineConfig(({ command }) => ({
  base: command === 'build' ? PAGES_BASE : '/',
  plugins: [vue()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
}))
