import { describe, expect, it, vi } from 'vitest'
import validPayload from '../../public/valuation-model.v1.json'
import {
  ValuationModelError,
  createValuationModelLoader,
  valuationModelUrl,
} from './valuationModel'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('估值模型资产加载与校验', () => {
  it('默认 URL 拼接 BASE_URL 与带版本号文件名', () => {
    expect(valuationModelUrl('/')).toBe('/valuation-model.v1.json')
    expect(valuationModelUrl('/ah/')).toBe('/ah/valuation-model.v1.json')
    expect(valuationModelUrl('/ah')).toBe('/ah/valuation-model.v1.json')
  })

  it('正常响应解析为 ValuationModel，并启用长期缓存策略 force-cache', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(validPayload))
    const loader = createValuationModelLoader(fetchMock as unknown as typeof fetch, '/valuation-model.v1.json')

    const model = await loader.fetchValuationModel()

    expect(fetchMock).toHaveBeenCalledWith('/valuation-model.v1.json', { cache: 'force-cache' })
    expect(model.version).toBe(1)
    expect(model.baselineDate).toBe('2026-11-18')
    expect(model.modelsByName.size).toBe(101)
  })

  it('结构缺字段、空分位表或非法 JSON 抛出 invalid-format 错误', async () => {
    const missingFieldsFetch = vi.fn(async () => jsonResponse({ version: 1, baselineDate: '2026-11-18' }))
    const missingFieldsLoader = createValuationModelLoader(missingFieldsFetch as unknown as typeof fetch)

    await expect(missingFieldsLoader.fetchValuationModel()).rejects.toMatchObject({
      name: 'ValuationModelError',
      kind: 'invalid-format',
    })

    const withEmptyDmP = {
      ...(validPayload as Record<string, unknown>),
      models: [
        { ...(validPayload.models[0] as Record<string, unknown>), dmP: [] },
        ...validPayload.models.slice(1),
      ],
    }
    const emptyQuantileFetch = vi.fn(async () => jsonResponse(withEmptyDmP))
    const emptyQuantileLoader = createValuationModelLoader(emptyQuantileFetch as unknown as typeof fetch)

    await expect(emptyQuantileLoader.fetchValuationModel()).rejects.toMatchObject({
      name: 'ValuationModelError',
      kind: 'invalid-format',
    })

    const corruptJsonFetch = vi.fn(async () => new Response('{not valid json', { status: 200 }))
    const corruptJsonLoader = createValuationModelLoader(corruptJsonFetch as unknown as typeof fetch)

    await expect(corruptJsonLoader.fetchValuationModel()).rejects.toMatchObject({
      name: 'ValuationModelError',
      kind: 'invalid-format',
    })
  })

  it('版本不识别抛出 unsupported-version 错误', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ ...(validPayload as object), version: 2 }))
    const loader = createValuationModelLoader(fetchMock as unknown as typeof fetch)

    await expect(loader.fetchValuationModel()).rejects.toMatchObject({
      name: 'ValuationModelError',
      kind: 'unsupported-version',
    })
  })

  it('网络失败或非 2xx 响应抛出对应错误', async () => {
    const networkFail = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    const networkLoader = createValuationModelLoader(networkFail as unknown as typeof fetch)
    await expect(networkLoader.fetchValuationModel()).rejects.toBeInstanceOf(ValuationModelError)
    await expect(networkLoader.fetchValuationModel()).rejects.toMatchObject({ kind: 'network' })

    const httpFail = vi.fn(async () => new Response('Not Found', { status: 404 }))
    const httpLoader = createValuationModelLoader(httpFail as unknown as typeof fetch)
    await expect(httpLoader.fetchValuationModel()).rejects.toMatchObject({ kind: 'http' })
  })
})
