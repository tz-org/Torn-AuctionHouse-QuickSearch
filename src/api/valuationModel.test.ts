import { describe, expect, it, vi } from 'vitest'
import validPayload from '../../public/data/valuation-2026-11-18.cd227a12.json'
import validManifest from '../../public/data/valuation-manifest.json'
import {
  ValuationModelError,
  createValuationModelLoader,
  valuationAssetUrl,
  valuationManifestUrl,
} from './valuationModel'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function twoStepFetch(manifestResponse: () => Promise<Response> | Response, assetResponse: () => Promise<Response> | Response) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith('valuation-manifest.json')) return manifestResponse()
    return assetResponse()
  })
}

describe('估值模型资产加载与校验', () => {
  it('默认 URL 拼接 BASE_URL 与 data/ 清单及资产路径', () => {
    expect(valuationManifestUrl('/')).toBe('/data/valuation-manifest.json')
    expect(valuationManifestUrl('/ah/')).toBe('/ah/data/valuation-manifest.json')
    expect(valuationManifestUrl('/ah')).toBe('/ah/data/valuation-manifest.json')
    expect(valuationAssetUrl('valuation-2026-11-18.214c1a00.json', '/ah')).toBe(
      '/ah/data/valuation-2026-11-18.214c1a00.json',
    )
  })

  it('先以 no-cache 拉取清单，再以 force-cache 拉取带哈希的模型并解析为 ValuationModel', async () => {
    const fetchMock = twoStepFetch(
      () => jsonResponse(validManifest),
      () => jsonResponse(validPayload),
    )
    const loader = createValuationModelLoader(fetchMock as unknown as typeof fetch, '/')

    const model = await loader.fetchValuationModel()

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/data/valuation-manifest.json', { cache: 'no-cache' })
    expect(fetchMock).toHaveBeenNthCalledWith(2, `/data/${validManifest.file}`, { cache: 'force-cache' })
    expect(model.version).toBe(1)
    expect(model.baselineDate).toBe('2026-11-18')
    expect(model.modelsByName.size).toBe(101)
  })

  it('清单路径穿越或文件名不合法抛出 invalid-format，且不发起第二次请求', async () => {
    const fetchMock = twoStepFetch(
      () => jsonResponse({ version: 1, file: '../secret.json' }),
      () => jsonResponse(validPayload),
    )
    const loader = createValuationModelLoader(fetchMock as unknown as typeof fetch, '/')

    await expect(loader.fetchValuationModel()).rejects.toMatchObject({
      name: 'ValuationModelError',
      kind: 'invalid-format',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('清单版本不识别抛出 unsupported-version', async () => {
    const fetchMock = twoStepFetch(
      () => jsonResponse({ version: 2, file: validManifest.file }),
      () => jsonResponse(validPayload),
    )
    const loader = createValuationModelLoader(fetchMock as unknown as typeof fetch, '/')

    await expect(loader.fetchValuationModel()).rejects.toMatchObject({
      name: 'ValuationModelError',
      kind: 'unsupported-version',
    })
  })

  it('模型结构缺字段、空分位表或非法 JSON 抛出 invalid-format 错误', async () => {
    const missingFieldsFetch = twoStepFetch(
      () => jsonResponse(validManifest),
      () => jsonResponse({ version: 1, baselineDate: '2026-11-18' }),
    )
    await expect(createValuationModelLoader(missingFieldsFetch as unknown as typeof fetch).fetchValuationModel()).rejects.toMatchObject({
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
    const emptyQuantileFetch = twoStepFetch(
      () => jsonResponse(validManifest),
      () => jsonResponse(withEmptyDmP),
    )
    await expect(createValuationModelLoader(emptyQuantileFetch as unknown as typeof fetch).fetchValuationModel()).rejects.toMatchObject({
      name: 'ValuationModelError',
      kind: 'invalid-format',
    })

    const corruptJsonFetch = twoStepFetch(
      () => jsonResponse(validManifest),
      () => new Response('{not valid json', { status: 200 }),
    )
    await expect(createValuationModelLoader(corruptJsonFetch as unknown as typeof fetch).fetchValuationModel()).rejects.toMatchObject({
      name: 'ValuationModelError',
      kind: 'invalid-format',
    })
  })

  it('模型版本不识别抛出 unsupported-version 错误', async () => {
    const fetchMock = twoStepFetch(
      () => jsonResponse(validManifest),
      () => jsonResponse({ ...(validPayload as object), version: 2 }),
    )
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

    const httpFail = twoStepFetch(
      () => jsonResponse(validManifest),
      () => new Response('Not Found', { status: 404 }),
    )
    await expect(createValuationModelLoader(httpFail as unknown as typeof fetch).fetchValuationModel()).rejects.toMatchObject({
      kind: 'http',
    })
  })
})
