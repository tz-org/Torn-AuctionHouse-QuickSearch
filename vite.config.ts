import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// GitHub Pages 项目页固定在子路径 /<repo>/ 下，不绑自定义域名（ADR-0003）。
// 生产构建与 preview 都走该子路径（preview 服务于 dist，base 必须与产物一致）；
// 只有开发服务器与测试保持根路径，避免本地调试也要带前缀。
const PAGES_BASE = '/Torn-AuctionHouse-QuickSearch/'

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? PAGES_BASE : '/',
  plugins: [vue()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
}))
