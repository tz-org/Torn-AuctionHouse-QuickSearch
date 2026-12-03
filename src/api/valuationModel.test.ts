import { describe, expect, it, vi } from 'vitest'
import { createValuationModelLoader, VALUATION_ASSET_DIR, VALUATION_MANIFEST_URL } from './valuationModel'

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

function validAsset(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema: 1,
    version: '2026-11-18.test',
    baseline: '2026-11-18',
    sourceHash: 'abc123',
    weeks: 155.85714285714286,
    n: 251092,
    r2Recent: 0.944,
    coef: { b0: 0 },
    ttk: { b0: 0 },
    resid: { p10: -0.25, p25: -0.11, p50: 0, p75: 0.1, p90: 0.24 },
    residSeg: {},
    effpct: {},
    duals: {},
    weak: [],
    models: [
      {
        name: 'Axe',
        cat: 'Melee',
        dmP: [
          [40, 0],
          [41, 1],
        ],
        acP: [
          [55, 0],
          [56, 1],
        ],
        alpha: 0,
        or: 0,
        rd: 0,
        ef: {},
        u: 0,
        h: [],
        do: 0,
        ttkM: 0,
      },
    ],
    effects: [
      {
        name: 'Plunder',
        cls: 'out',
        b1: 0,
        b2: 0,
        s1: 0,
        s2: 0,
        p1: [
          [22, 0],
          [23, 1],
        ],
        p2: [],
        tiers: null,
      },
    ],
    ...overrides,
  }
}

function fetchFlow(manifest: unknown, asset: unknown) {
  const calls: Array<{ url: string; init?: RequestInit }> = []
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    return url === VALUATION_MANIFEST_URL ? jsonResponse(manifest) : jsonResponse(asset)
  })
  return { fetchImpl, calls }
}

describe('估值模型加载：正常路径', () => {
  it('先取 manifest 再取带版本的资产，返回校验后的模型', async () => {
    const manifest = { schema: 1, file: 'valuation-2026-11-18.test.json' }
    const { fetchImpl, calls } = fetchFlow(manifest, validAsset())

    const model = await createValuationModelLoader(fetchImpl as unknown as typeof fetch).load()

    expect(model.version).toBe('2026-11-18.test')
    expect(model.models[0].name).toBe('Axe')
    expect(calls).toHaveLength(2)
    expect(calls[0].url).toBe(VALUATION_MANIFEST_URL)
    expect(calls[0].init?.cache).toBe('no-cache')
    expect(calls[1].url).toBe(`${VALUATION_ASSET_DIR}valuation-2026-11-18.test.json`)
    expect(calls[1].init?.cache).toBe('force-cache')
  })
})

describe('估值模型加载：降级为失败', () => {
  it('结构缺字段 → 整份拒绝', async () => {
    const manifest = { schema: 1, file: 'valuation-x.json' }
    const asset = validAsset()
    delete asset.models
    const { fetchImpl } = fetchFlow(manifest, asset)

    await expect(createValuationModelLoader(fetchImpl as unknown as typeof fetch).load()).rejects.toThrow()
  })

  it('版本 / schema 不识别 → 拒绝', async () => {
    const loader = (manifest: unknown, asset: unknown) =>
      createValuationModelLoader(
        (async (url: string) => (url === VALUATION_MANIFEST_URL ? jsonResponse(manifest) : jsonResponse(asset))) as unknown as typeof fetch,
      ).load()

    await expect(loader({ schema: 2, file: 'valuation-x.json' }, validAsset())).rejects.toThrow()
    await expect(loader({ schema: 1, file: 'valuation-x.json' }, validAsset({ schema: 2 }))).rejects.toThrow()
    await expect(loader({ schema: 1, file: 'valuation-x.json' }, validAsset({ version: '' }))).rejects.toThrow()
  })

  it('manifest 文件名不合法（路径穿越）→ 拒绝且不请求资产', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ schema: 1, file: '../secrets.json' }))
    await expect(createValuationModelLoader(fetchImpl as unknown as typeof fetch).load()).rejects.toThrow()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('网络失败 / HTTP 非 2xx / JSON 解析失败 → 拒绝', async () => {
    const networkFail = vi.fn(async () => {
      throw new Error('network down')
    })
    await expect(createValuationModelLoader(networkFail as unknown as typeof fetch).load()).rejects.toThrow()

    const serverError = vi.fn(async () => jsonResponse({}, 500))
    await expect(createValuationModelLoader(serverError as unknown as typeof fetch).load()).rejects.toThrow()

    const badJson = vi.fn(async () => ({ ok: true, status: 200, json: async () => Promise.reject(new Error('bad json')) }) as unknown as Response)
    await expect(createValuationModelLoader(badJson as unknown as typeof fetch).load()).rejects.toThrow()
  })

  it('model 缺少 dmP / acP 或元素不是数对 → 拒绝', async () => {
    const manifest = { schema: 1, file: 'valuation-x.json' }
    const broken = validAsset({
      models: [{ name: 'Axe', cat: 'Melee', dmP: [[40]], acP: [], alpha: 0, or: 0, rd: 0, ef: {}, u: 0, h: [], do: 0, ttkM: 0 }],
    })
    await expect(
      createValuationModelLoader(
        (async (url: string) => (url === VALUATION_MANIFEST_URL ? jsonResponse(manifest) : jsonResponse(broken))) as unknown as typeof fetch,
      ).load(),
    ).rejects.toThrow()
  })
})
