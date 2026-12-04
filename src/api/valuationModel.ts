// 估值模型静态资产加载器：先读轻量 manifest 定位带日期与哈希的模型文件，
// 替换模型时无需重建前端，同时模型本体走不可变长缓存。构造时注入 fetch 便于测试。
import {
  SUPPORTED_VALUATION_MODEL_VERSION,
  validateValuationModelPayload,
  type ValuationModel,
} from '../domain/valuation'

export const VALUATION_DATA_SUBDIR = 'data/'
export const VALUATION_MANIFEST_FILENAME = 'valuation-manifest.json'

/** 文件名只允许安全字符，挡住路径穿越。 */
const MANIFEST_FILE_PATTERN = /^valuation-[A-Za-z0-9._-]+\.json$/

export type ValuationModelErrorKind = 'network' | 'http' | 'invalid-format' | 'unsupported-version'

export class ValuationModelError extends Error {
  readonly kind: ValuationModelErrorKind

  constructor(kind: ValuationModelErrorKind, message?: string) {
    super(message ?? `估值模型加载失败：${kind}`)
    this.name = 'ValuationModelError'
    this.kind = kind
  }
}

export interface ValuationModelLoader {
  fetchValuationModel(): Promise<ValuationModel>
}

type FetchLike = typeof fetch

function normalizeBase(base: string): string {
  return base.endsWith('/') ? base : `${base}/`
}

export function valuationManifestUrl(base: string = import.meta.env.BASE_URL ?? '/'): string {
  return `${normalizeBase(base)}${VALUATION_DATA_SUBDIR}${VALUATION_MANIFEST_FILENAME}`
}

export function valuationAssetUrl(file: string, base: string = import.meta.env.BASE_URL ?? '/'): string {
  return `${normalizeBase(base)}${VALUATION_DATA_SUBDIR}${file}`
}

function parseManifestFile(body: unknown): string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ValuationModelError('invalid-format')
  }
  const record = body as Record<string, unknown>
  if (typeof record.version !== 'number') {
    throw new ValuationModelError('invalid-format')
  }
  if (record.version !== SUPPORTED_VALUATION_MODEL_VERSION) {
    throw new ValuationModelError('unsupported-version')
  }
  if (typeof record.file !== 'string' || !MANIFEST_FILE_PATTERN.test(record.file)) {
    throw new ValuationModelError('invalid-format')
  }
  return record.file
}

export function createValuationModelLoader(
  fetchImpl: FetchLike = fetch,
  base: string = import.meta.env.BASE_URL ?? '/',
): ValuationModelLoader {
  async function fetchJson(url: string, cache: RequestCache): Promise<unknown> {
    let response: Response
    try {
      response = await fetchImpl(url, { cache })
    } catch {
      throw new ValuationModelError('network')
    }

    if (!response.ok) {
      throw new ValuationModelError('http')
    }

    try {
      return await response.json()
    } catch {
      throw new ValuationModelError('invalid-format')
    }
  }

  async function fetchValuationModel(): Promise<ValuationModel> {
    const inlinePayload = (globalThis as { __INLINE_VALUATION_MODEL__?: unknown }).__INLINE_VALUATION_MODEL__
    if (inlinePayload !== undefined) {
      const validated = validateValuationModelPayload(inlinePayload)
      if (!validated.ok) {
        throw new ValuationModelError(validated.reason)
      }
      return validated.model
    }

    const manifestBody = await fetchJson(valuationManifestUrl(base), 'no-cache')
    const file = parseManifestFile(manifestBody)

    const modelBody = await fetchJson(valuationAssetUrl(file, base), 'force-cache')
    const validated = validateValuationModelPayload(modelBody)
    if (!validated.ok) {
      throw new ValuationModelError(validated.reason)
    }

    return validated.model
  }

  return { fetchValuationModel }
}
