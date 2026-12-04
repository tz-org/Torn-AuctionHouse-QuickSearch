#!/usr/bin/env node
// 将正式 Vue 应用 + 内联估值模型打包为单个可直接双击打开（file://）的离线独立 HTML。
// 用户打开后填入自己的 Torn API key 即可实时拉取拍卖行并计算参考价与 TTK。
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { build } from 'vite'

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(__dirname, '..')
const tmpOutDir = resolve(repoRoot, '.standalone-dist')
const defaultOutHtml = resolve(repoRoot, '..', 'torn-auctionhouse-live.html')

const manifest = JSON.parse(readFileSync(resolve(repoRoot, 'public/data/valuation-manifest.json'), 'utf8'))
const modelJsonText = readFileSync(resolve(repoRoot, 'public/data', manifest.file), 'utf8')

await build({
  configFile: false,
  root: repoRoot,
  plugins: [vue()],
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    outDir: tmpOutDir,
    emptyOutDir: true,
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    lib: {
      entry: resolve(repoRoot, 'src/main.ts'),
      name: 'TornAuctionHouseApp',
      formats: ['iife'],
      fileName: () => 'app.iife.js',
    },
  },
})

const jsCode = readFileSync(resolve(tmpOutDir, 'app.iife.js'), 'utf8')
let cssCode = ''
try {
  cssCode = readFileSync(resolve(tmpOutDir, 'style.css'), 'utf8')
} catch {
  cssCode = readFileSync(resolve(tmpOutDir, 'torn-auctionhouse-quicksearch.css'), 'utf8')
}

// 防止内联脚本中出现 </script 或 <!-- 破坏 HTML 解析
const safeScript = (code) => code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')

const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Torn 拍卖行筛选器</title>
    <style>${cssCode}</style>
  </head>
  <body>
    <div id="app"></div>
    <script>window.__INLINE_VALUATION_MODEL__ = ${safeScript(modelJsonText)};</script>
    <script>${safeScript(jsCode)}</script>
  </body>
</html>
`

const outHtml = process.argv[2] ? resolve(process.argv[2]) : defaultOutHtml
writeFileSync(outHtml, html, 'utf8')
rmSync(tmpOutDir, { recursive: true, force: true })
console.log('Standalone live HTML built:', outHtml, 'bytes:', Buffer.byteLength(html, 'utf8'))
