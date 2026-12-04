// 估值模型静态资产加载器：独立于主 bundle，构造时注入 fetch 便于测试。
import {
  SUPPORTED_VALUATION_MODEL_VERSION,
  validateValuationModelPayload,
  type ValuationModel,
} from '../domain/valuation'

export const VALUATION_MODEL_FILENAME = `valuation-model.v${SUPPORTED_VALUATION_MODEL_VERSION}.json`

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

export function valuationModelUrl(base: string = import.meta.env.BASE_URL ?? '/'): string {
  const prefix = base.endsWith('/') ? base : `${base}/`
  return `${prefix}${VALUATION_MODEL_FILENAME}`
}

export function createValuationModelLoader(
  fetchImpl: FetchLike = fetch,
  url: string = valuationModelUrl(),
): ValuationModelLoader {
  async function fetchValuationModel(): Promise<ValuationModel> {
    let response: Response
    try {
      response = await fetchImpl(url, { cache: 'force-cache' })
    } catch {
      throw new ValuationModelError('network')
    }

    if (!response.ok) {
      throw new ValuationModelError('http')
    }

    let body: unknown
    try {
      body = await response.json()
    } catch {
      throw new ValuationModelError('invalid-format')
    }

    const validated = validateValuationModelPayload(body)
    if (!validated.ok) {
      throw new ValuationModelError(validated.reason)
    }

    return validated.model
  }

  return { fetchValuationModel }
}
