#!/usr/bin/env node
/**
 * 武器估值模型导出脚本
 *
 * 把 whiteknight 的完整 estimator_model.json 裁剪成只含推理字段的静态资产，
 * 并写出带版本的指针 manifest。同一输入重跑必须字节一致。
 *
 * 用法：
 *   node scripts/export-valuation-model.mjs --src <estimator_model.json> [--out public/data] [--version <label>]
 *
 * 输出：
 *   <out>/valuation-<version>.json
 *   <out>/valuation-manifest.json   { schema: 1, file: "valuation-<version>.json" }
 *
 * 约束（见 .temp/spec-notes/valuation-architecture.md §2）：
 *   - 字段白名单，只保留推理必需字段
 *   - dmP / acP / p1 / p2 / effpct 保留原始采样密度，不降采样
 *   - 对象键按固定顺序构造，数组保持源顺序，不写时间戳 / 随机数
 */

import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SCHEMA = 1

/** 解析 `--key value` / `--key=value`，未知参数直接报错。 */
function parseArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (!token.startsWith('--')) throw new Error(`无法识别的参数：${token}`)
    const eq = token.indexOf('=')
    if (eq !== -1) {
      args[token.slice(2, eq)] = token.slice(eq + 1)
      continue
    }
    const key = token.slice(2)
    const value = argv[i + 1]
    if (value === undefined || value.startsWith('--')) throw new Error(`参数 --${key} 缺少值`)
    args[key] = value
    i += 1
  }
  return args
}

function pick(source, key, fallback) {
  return Object.prototype.hasOwnProperty.call(source, key) ? source[key] : fallback
}

/** model 字段白名单，顺序固定。 */
function trimModel(model) {
  return {
    name: model.name,
    cat: model.cat,
    dmP: model.dmP,
    acP: model.acP,
    alpha: pick(model, 'alpha', 0),
    or: pick(model, 'or', 0),
    rd: pick(model, 'rd', 0),
    ef: pick(model, 'ef', {}),
    u: pick(model, 'u', 0),
    h: pick(model, 'h', []),
    do: pick(model, 'do', 0),
    ttkM: pick(model, 'ttkM', 0),
  }
}

/** effect 字段白名单，顺序固定。 */
function trimEffect(effect) {
  return {
    name: effect.name,
    cls: effect.cls,
    b1: pick(effect, 'b1', 0),
    b2: pick(effect, 'b2', 0),
    s1: pick(effect, 's1', 0),
    s2: pick(effect, 's2', 0),
    p1: pick(effect, 'p1', []),
    p2: pick(effect, 'p2', []),
    tiers: pick(effect, 'tiers', null),
  }
}

/** residSeg 条目只保留推理用到的分位，去掉样本量 n。 */
function trimResidSeg(seg) {
  return {
    p10: seg.p10,
    p25: seg.p25,
    p50: seg.p50,
    p75: seg.p75,
    p90: seg.p90,
  }
}

function buildAsset(source, version, sourceHash) {
  const baseline = source.lastDay

  const residSeg = {}
  for (const [key, seg] of Object.entries(source.residSeg)) residSeg[key] = trimResidSeg(seg)

  return {
    schema: SCHEMA,
    version,
    baseline,
    sourceHash,
    weeks: source.weeks,
    n: source.n,
    r2Recent: source.r2Recent,
    coef: source.coef,
    ttk: source.ttk,
    resid: {
      p10: source.resid.p10,
      p25: source.resid.p25,
      p50: source.resid.p50,
      p75: source.resid.p75,
      p90: source.resid.p90,
    },
    residSeg,
    effpct: source.effpct,
    duals: source.duals,
    weak: source.weak,
    models: source.models.map(trimModel),
    effects: source.effects.map(trimEffect),
  }
}

function fail(message) {
  console.error(`✗ ${message}`)
  process.exit(1)
}

function main() {
  let args
  try {
    args = parseArgs(process.argv.slice(2))
  } catch (error) {
    fail(error.message)
  }

  if (!args.src) fail('缺少 --src <estimator_model.json>')

  const srcPath = resolve(ROOT, args.src)
  const outDir = resolve(ROOT, args.out ?? 'public/data')

  let raw
  try {
    raw = readFileSync(srcPath)
  } catch {
    fail(`读不到源模型：${srcPath}`)
  }

  let source
  try {
    source = JSON.parse(raw.toString('utf8'))
  } catch {
    fail(`源模型不是合法 JSON：${srcPath}`)
  }

  if (!source.lastDay || !Array.isArray(source.models) || !Array.isArray(source.effects)) {
    fail('源模型缺少 lastDay / models / effects，不是预期的 estimator_model.json')
  }

  const sourceHash = createHash('sha256').update(raw).digest('hex')
  const baseline = source.lastDay
  const version = args.version ?? `${baseline}.${sourceHash.slice(0, 8)}`

  if (!/^[A-Za-z0-9._-]+$/.test(version)) {
    fail(`版本标签只允许 [A-Za-z0-9._-]，收到：${version}`)
  }

  const asset = buildAsset(source, version, sourceHash)
  const assetJson = JSON.stringify(asset)
  const manifestJson = JSON.stringify({ schema: SCHEMA, file: `valuation-${version}.json` })
  const gzipBytes = gzipSync(Buffer.from(assetJson), { level: 9 })

  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, `valuation-${version}.json`), assetJson)
  writeFileSync(join(outDir, 'valuation-manifest.json'), manifestJson)

  console.log(`✓ 导出武器估值模型 ${version}`)
  console.log(`  源文件    ${srcPath}`)
  console.log(`  sha256    ${sourceHash}`)
  console.log(`  基线      ${baseline}`)
  console.log(`  型号      ${asset.models.length}`)
  console.log(`  特效      ${asset.effects.length}`)
  console.log(`  raw       ${(assetJson.length / 1024 / 1024).toFixed(2)} MB`)
  console.log(`  gzip      ${(gzipBytes.length / 1024).toFixed(0)} KB`)
  console.log(`  输出      ${join(outDir, `valuation-${version}.json`)}`)
}

main()
