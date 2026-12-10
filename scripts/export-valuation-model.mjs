#!/usr/bin/env node
// 将 whiteknight 的 estimator_model.json 裁剪为前端推理专用静态资产。
// 用法：node scripts/export-valuation-model.mjs <source-json> [output-json]
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const MODEL_VERSION = 1

const __dirname = dirname(fileURLToPath(import.meta.url))
const DEFAULT_OUTPUT_DIR = resolve(__dirname, '..', 'public', 'data')
const MANIFEST_FILENAME = 'valuation-manifest.json'

function stripModel(raw) {
  return {
    name: raw.name,
    alpha: raw.alpha,
    or: raw.or,
    rd: raw.rd,
    u: raw.u,
    do: raw.do,
    ttkM: raw.ttkM,
    h: raw.h,
    ef: raw.ef,
    dmP: raw.dmP,
    acP: raw.acP,
  }
}

function stripEffect(raw) {
  const entry = {
    name: raw.name,
    cls: raw.cls,
    tiers: raw.tiers ?? null,
    b1: raw.b1,
    s1: raw.s1,
    p1: raw.p1,
  }
  // 仅当次特效参数与主特效不同才写入，保持体积最小且无损。
  if (raw.b2 !== undefined && raw.b2 !== raw.b1) entry.b2 = raw.b2
  if (raw.s2 !== undefined && raw.s2 !== raw.s1) entry.s2 = raw.s2
  if (raw.sz !== undefined && raw.sz !== 0) entry.sz = raw.sz
  if (raw.sz2 !== undefined && raw.sz2 !== 0) entry.sz2 = raw.sz2
  if (raw.sz3 !== undefined && raw.sz3 !== 0) entry.sz3 = raw.sz3
  if (raw.vr !== undefined && raw.vr !== null) entry.vr = raw.vr
  if (raw.fa !== undefined && raw.fa !== 0) entry.fa = raw.fa
  if (raw.p2 !== undefined && JSON.stringify(raw.p2) !== JSON.stringify(raw.p1)) {
    entry.p2 = raw.p2
  }
  return entry
}

export function exportValuationModel(rawBuffer) {
  const sourceHash = createHash('sha256').update(rawBuffer).digest('hex')
  const raw = JSON.parse(rawBuffer.toString('utf8'))

  if (!Array.isArray(raw.models) || !Array.isArray(raw.effects) || !raw.coef || !raw.ttk) {
    throw new Error('源模型缺少必要字段（models / effects / coef / ttk）')
  }
  if (typeof raw.lastDay !== 'string' || !raw.lastDay) {
    throw new Error('源模型缺少训练基线日期 lastDay')
  }

  return {
    version: MODEL_VERSION,
    baselineDate: raw.lastDay,
    sourceHash,
    weeks: raw.weeks,
    coef: raw.coef,
    resid: raw.resid,
    residSeg: raw.residSeg,
    duals: raw.duals,
    weak: raw.weak,
    ttk: raw.ttk,
    effpct: raw.effpct,
    models: raw.models.map(stripModel),
    effects: raw.effects.map(stripEffect),
  }
}

function main() {
  const [, , sourceArg, outputDirArg] = process.argv
  if (!sourceArg) {
    console.error('用法: node scripts/export-valuation-model.mjs <source-json> [output-dir]')
    process.exit(1)
  }

  const sourcePath = resolve(sourceArg)
  const outputDir = outputDirArg ? resolve(outputDirArg) : DEFAULT_OUTPUT_DIR
  const rawBuffer = readFileSync(sourcePath)
  const exported = exportValuationModel(rawBuffer)
  const serialized = JSON.stringify(exported)

  const assetFile = `valuation-${exported.baselineDate}.${exported.sourceHash.slice(0, 8)}.json`
  const assetPath = resolve(outputDir, assetFile)
  const manifestPath = resolve(outputDir, MANIFEST_FILENAME)
  const manifest = JSON.stringify({ version: MODEL_VERSION, file: assetFile })

  mkdirSync(outputDir, { recursive: true })
  writeFileSync(assetPath, serialized, 'utf8')
  writeFileSync(manifestPath, manifest, 'utf8')

  const outHash = createHash('sha256').update(serialized, 'utf8').digest('hex')
  console.log(
    JSON.stringify(
      {
        version: exported.version,
        baselineDate: exported.baselineDate,
        sourceHash: exported.sourceHash,
        assetFile,
        assetPath,
        manifestPath,
        outputBytes: Buffer.byteLength(serialized, 'utf8'),
        outputHash: outHash,
        models: exported.models.length,
        effects: exported.effects.length,
      },
      null,
      2,
    ),
  )
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
