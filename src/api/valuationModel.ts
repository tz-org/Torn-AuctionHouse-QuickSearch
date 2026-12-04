// 估值模型资产的 I/O 与校验。构造时注入 fetch，测试用假响应即可覆盖降级路径。
import type { ValuationModel } from '../domain/valuation'

export const VALUATION_MANIFEST_URL = '/data/valuation-manifest.json'
export const VALUATION_ASSET_DIR = '/data/'

/** 文件名只允许字母数字与 . _ -，用正则同时挡住路径穿越。 */
const MANIFEST_FILE_PATTERN = /^valuation-[A-Za-z0-9._-]+\.json$/

export interface ValuationManifest {
  schema: 1
  file: string
}

export interface ValuationModelLoader {
  load(): Promise<ValuationModel>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** 分位表：[number, number] 数组。 */
function isPairTable(value: unknown): value is Array<[number, number]> {
  return (
    Array.isArray(value) &&
    value.every(
      (pair) => Array.isArray(pair) && pair.length === 2 && Number.isFinite(pair[0]) && Number.isFinite(pair[1]),
    )
  )
}

function requireRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`${label} 不是对象`)
  return value
}

function requirePairTable(value: unknown, label: string): void {
  if (!isPairTable(value)) throw new Error(`${label} 不是合法分位表`)
}

/** 型号的面板分位表必须非空：空表会让分位退化为 0.5，等于凭空造一个数字。 */
function requireNonEmptyPairTable(value: unknown, label: string): void {
  requirePairTable(value, label)
  if ((value as unknown[]).length === 0) throw new Error(`${label} 为空，无法估值`)
}

function requireNumericFields(record: Record<string, unknown>, keys: readonly string[], label: string): void {
  for (const key of keys) {
    if (!isFiniteNumber(record[key])) throw new Error(`${label}.${key} 不是有限数`)
  }
}

function requireNumberRecord(value: unknown, label: string): void {
  const record = requireRecord(value, label)
  for (const [key, item] of Object.entries(record)) {
    if (!isFiniteNumber(item)) throw new Error(`${label}.${key} 不是有限数`)
  }
}

function requireNumberArrayRecord(value: unknown, label: string): void {
  const record = requireRecord(value, label)
  for (const [key, item] of Object.entries(record)) {
    if (!Array.isArray(item) || !item.every(isFiniteNumber)) throw new Error(`${label}.${key} 不是数值数组`)
  }
}

function requireResidual(value: unknown, label: string): void {
  const record = requireRecord(value, label)
  requireNumericFields(record, ['p10', 'p25', 'p50', 'p75', 'p90'], label)
}

const COEF_NUMERIC_FIELDS = [
  'b0',
  'time',
  'gu',
  'v1p',
  'v2p',
  'pctl',
  'pctl50',
  'pctl80',
  'pctl95',
  'orap',
  'redp',
  'redlift',
  'duallift',
  'dualp',
  'dualp60',
  'dualp80',
  'dualp90',
  'dualO',
  'dualR',
  'dout',
  'doutp2',
  'wpair',
  'v1p50',
  'v1p80',
  'v1p95',
  'v2p50',
  'v2p80',
  'v2p95',
] as const

const TTK_NUMERIC_FIELDS = ['b0', 'dmg', 'acc', 'dmg2', 'acc2', 'dac', 'e12', 'eo', 'er'] as const

const MODEL_NUMERIC_FIELDS = ['alpha', 'or', 'rd', 'u', 'do', 'ttkM'] as const

const EFFECT_NUMERIC_FIELDS = ['b1', 'b2', 's1', 's2'] as const

const TIER_KEYS = ['yellow', 'orange', 'red'] as const

function parseCoefficients(value: unknown): void {
  const coef = requireRecord(value, 'coef')
  requireNumericFields(coef, COEF_NUMERIC_FIELDS, 'coef')
  requirePairTable(coef.gh, 'coef.gh')
}

function parseTtk(value: unknown): void {
  const ttk = requireRecord(value, 'ttk')
  requireNumericFields(ttk, TTK_NUMERIC_FIELDS, 'ttk')
  requireNumberRecord(ttk.p12, 'ttk.p12')
  requireNumberRecord(ttk.model, 'ttk.model')
  requireNumberArrayRecord(ttk.eff, 'ttk.eff')
}

function parseModel(value: unknown): void {
  const model = requireRecord(value, 'models[]')
  if (!isNonEmptyString(model.name)) throw new Error('估值模型含无效型号')
  if (!isNonEmptyString(model.cat)) throw new Error(`型号 ${model.name} 缺少 cat`)
  requireNonEmptyPairTable(model.dmP, `型号 ${model.name}.dmP`)
  requireNonEmptyPairTable(model.acP, `型号 ${model.name}.acP`)
  requirePairTable(model.h, `型号 ${model.name}.h`)
  requireNumericFields(model, MODEL_NUMERIC_FIELDS, `型号 ${model.name}`)
  if ('ef' in model && model.ef !== undefined) requireNumberRecord(model.ef, `型号 ${model.name}.ef`)
}

function parseEffect(value: unknown): void {
  const effect = requireRecord(value, 'effects[]')
  if (!isNonEmptyString(effect.name)) throw new Error('估值模型含无效特效')
  if (!isNonEmptyString(effect.cls)) throw new Error(`特效 ${effect.name} 缺少 cls`)
  requireNumericFields(effect, EFFECT_NUMERIC_FIELDS, `特效 ${effect.name}`)
  requirePairTable(effect.p1, `特效 ${effect.name}.p1`)
  requirePairTable(effect.p2, `特效 ${effect.name}.p2`)

  if (effect.tiers === null) return
  const tiers = requireRecord(effect.tiers, `特效 ${effect.name}.tiers`)
  let present = 0
  for (const key of TIER_KEYS) {
    if (!(key in tiers) || tiers[key] === undefined) continue
    const range = tiers[key]
    if (!Array.isArray(range) || range.length !== 2 || !isFiniteNumber(range[0]) || !isFiniteNumber(range[1])) {
      throw new Error(`特效 ${effect.name}.tiers.${key} 不是合法区间`)
    }
    present += 1
  }
  if (present === 0) throw new Error(`特效 ${effect.name}.tiers 没有任何档位`)
}

function parseManifest(value: unknown): ValuationManifest {
  if (!isRecord(value) || value.schema !== 1) throw new Error('估值模型 manifest 的 schema 不识别')
  if (!isNonEmptyString(value.file) || !MANIFEST_FILE_PATTERN.test(value.file)) {
    throw new Error('估值模型 manifest 的 file 不合法')
  }
  return { schema: 1, file: value.file }
}

/** 整份校验，任一失败即拒绝，不做部分采用。 */
function parseAsset(value: unknown): ValuationModel {
  if (!isRecord(value)) throw new Error('估值模型资产不是对象')
  if (value.schema !== 1) throw new Error('估值模型资产的 schema 不识别')
  if (!isNonEmptyString(value.version)) throw new Error('估值模型缺少 version')
  if (!isNonEmptyString(value.baseline)) throw new Error('估值模型缺少 baseline')
  if (!isNonEmptyString(value.sourceHash)) throw new Error('估值模型缺少 sourceHash')
  if (!isFiniteNumber(value.weeks)) throw new Error('估值模型缺少 weeks')
  if (!isFiniteNumber(value.n)) throw new Error('估值模型缺少 n')
  if (!isFiniteNumber(value.r2Recent)) throw new Error('估值模型缺少 r2Recent')

  parseCoefficients(value.coef)
  parseTtk(value.ttk)
  requireResidual(value.resid, 'resid')

  const residSeg = requireRecord(value.residSeg, 'residSeg')
  for (const [key, segment] of Object.entries(residSeg)) requireResidual(segment, `residSeg.${key}`)

  const effpct = requireRecord(value.effpct, 'effpct')
  for (const [key, table] of Object.entries(effpct)) requirePairTable(table, `effpct.${key}`)

  requireNumberRecord(value.duals, 'duals')

  if (!Array.isArray(value.weak)) throw new Error('估值模型缺少数组字段 weak')
  for (const item of value.weak) {
    if (!isNonEmptyString(item)) throw new Error('weak 必须是非空字符串数组')
  }

  if (!Array.isArray(value.models)) throw new Error('估值模型缺少数组字段 models')
  for (const model of value.models) parseModel(model)

  if (!Array.isArray(value.effects)) throw new Error('估值模型缺少数组字段 effects')
  for (const effect of value.effects) parseEffect(effect)

  return value as unknown as ValuationModel
}

async function fetchJson(fetchImpl: typeof fetch, url: string, cache: RequestCache): Promise<unknown> {
  let response: Response
  try {
    response = await fetchImpl(url, { cache })
  } catch {
    throw new Error(`请求失败：${url}`)
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}：${url}`)
  try {
    return await response.json()
  } catch {
    throw new Error(`JSON 解析失败：${url}`)
  }
}

/**
 * 创建模型加载器：先取 manifest（短缓存），再取带版本的资产（长缓存）。
 * 任何网络 / 解析 / 校验失败都以普通 Error 抛出，由状态层降级。
 */
export function createValuationModelLoader(fetchImpl: typeof fetch = fetch): ValuationModelLoader {
  async function load(): Promise<ValuationModel> {
    const manifest = parseManifest(await fetchJson(fetchImpl, VALUATION_MANIFEST_URL, 'no-cache'))
    const asset = await fetchJson(fetchImpl, `${VALUATION_ASSET_DIR}${manifest.file}`, 'force-cache')
    return parseAsset(asset)
  }

  return { load }
}
