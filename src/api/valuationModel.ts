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

/** 分位表：[number, number] 数组。 */
function isPairTable(value: unknown): value is Array<[number, number]> {
  return (
    Array.isArray(value) &&
    value.every(
      (pair) => Array.isArray(pair) && pair.length === 2 && Number.isFinite(pair[0]) && Number.isFinite(pair[1]),
    )
  )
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
  if (typeof value.weeks !== 'number' || !Number.isFinite(value.weeks)) throw new Error('估值模型缺少 weeks')

  for (const key of ['coef', 'ttk', 'resid', 'residSeg', 'effpct', 'duals'] as const) {
    if (!isRecord(value[key])) throw new Error(`估值模型缺少对象字段 ${key}`)
  }
  for (const key of ['weak', 'models', 'effects'] as const) {
    if (!Array.isArray(value[key])) throw new Error(`估值模型缺少数组字段 ${key}`)
  }

  for (const model of value.models as unknown[]) {
    if (!isRecord(model) || !isNonEmptyString(model.name)) throw new Error('估值模型含无效型号')
    if (!isPairTable(model.dmP) || !isPairTable(model.acP)) throw new Error(`型号 ${model.name} 的分位表不合法`)
  }

  for (const effect of value.effects as unknown[]) {
    if (!isRecord(effect) || !isNonEmptyString(effect.name)) throw new Error('估值模型含无效特效')
    if ('p1' in effect && !Array.isArray(effect.p1)) throw new Error(`特效 ${effect.name} 的 p1 不合法`)
    if ('p2' in effect && !Array.isArray(effect.p2)) throw new Error(`特效 ${effect.name} 的 p2 不合法`)
  }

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
