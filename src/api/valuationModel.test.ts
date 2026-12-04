import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { createValuationModelLoader, VALUATION_ASSET_DIR, VALUATION_MANIFEST_URL } from './valuationModel'

const DATA_DIR = fileURLToPath(new URL('../../public/data/', import.meta.url))

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

/** 一份字段完整、数值有限的最小资产；测试只在它之上做局部破坏。 */
function validAsset(): Record<string, unknown> {
  return {
    schema: 1,
    version: '2026-11-18.test',
    baseline: '2026-11-18',
    sourceHash: 'abc123',
    weeks: 155.85714285714286,
    n: 251092,
    r2Recent: 0.944,
    coef: {
      b0: 0,
      time: 0,
      gu: 0,
      gh: [],
      v1p: 0,
      v2p: 0,
      pctl: 0,
      pctl50: 0,
      pctl80: 0,
      pctl95: 0,
      orap: 0,
      redp: 0,
      redlift: 0,
      duallift: 0,
      dualp: 0,
      dualp60: 0,
      dualp80: 0,
      dualp90: 0,
      dualO: 0,
      dualR: 0,
      dout: 0,
      doutp2: 0,
      wpair: 0,
      v1p50: 0,
      v1p80: 0,
      v1p95: 0,
      v2p50: 0,
      v2p80: 0,
      v2p95: 0,
    },
    ttk: {
      b0: 0,
      dmg: 0,
      acc: 0,
      dmg2: 0,
      acc2: 0,
      dac: 0,
      e12: 0,
      eo: 0,
      er: 0,
      p12: {},
      model: {},
      eff: {},
    },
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
  }
}

/** 在完整资产上施加一处破坏，返回被破坏的资产。 */
function broken(mutate: (asset: Record<string, unknown>) => void): Record<string, unknown> {
  const asset = validAsset()
  mutate(asset)
  return asset
}

const MANIFEST = { schema: 1, file: 'valuation-2026-11-18.test.json' }

function loaderFor(asset: unknown, manifest: unknown = MANIFEST) {
  return createValuationModelLoader(
    (async (url: string) =>
      url === VALUATION_MANIFEST_URL ? jsonResponse(manifest) : jsonResponse(asset)) as unknown as typeof fetch,
  )
}

function reject(asset: unknown, manifest: unknown = MANIFEST) {
  return expect(loaderFor(asset, manifest).load()).rejects.toThrow()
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
    const { fetchImpl, calls } = fetchFlow(MANIFEST, validAsset())

    const model = await createValuationModelLoader(fetchImpl as unknown as typeof fetch).load()

    expect(model.version).toBe('2026-11-18.test')
    expect(model.models[0].name).toBe('Axe')
    expect(calls).toHaveLength(2)
    expect(calls[0].url).toBe(VALUATION_MANIFEST_URL)
    expect(calls[0].init?.cache).toBe('no-cache')
    expect(calls[1].url).toBe(`${VALUATION_ASSET_DIR}valuation-2026-11-18.test.json`)
    expect(calls[1].init?.cache).toBe('force-cache')
  })

  it('缺省可选项（weak 为空、tiers 为 null、effpct 为空）仍可加载', async () => {
    await expect(loaderFor(validAsset()).load()).resolves.toBeTruthy()
  })

  it('仓库内真实资产能通过加厚后的校验', async () => {
    const manifest = JSON.parse(readFileSync(`${DATA_DIR}valuation-manifest.json`, 'utf8')) as unknown
    const file = (manifest as { file: string }).file
    const asset = JSON.parse(readFileSync(`${DATA_DIR}${file}`, 'utf8')) as unknown

    const model = await loaderFor(asset, manifest).load()

    expect(model.models.length).toBeGreaterThan(0)
    expect(model.effects.length).toBeGreaterThan(0)
  })
})

describe('估值模型加载：整份拒绝', () => {
  it('顶层结构缺字段 / 版本不识别 / manifest 不合法 → 拒绝', async () => {
    await reject(broken((asset) => delete asset.models))
    await reject(validAsset(), { schema: 2, file: MANIFEST.file })
    await reject(broken((asset) => (asset.schema = 2)))
    await reject(broken((asset) => (asset.version = '')))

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

    const badJson = vi.fn(
      async () =>
        ({ ok: true, status: 200, json: async () => Promise.reject(new Error('bad json')) }) as unknown as Response,
    )
    await expect(createValuationModelLoader(badJson as unknown as typeof fetch).load()).rejects.toThrow()
  })

  it('coef / ttk 的关键数值字段缺失、NaN 或非数 → 拒绝', async () => {
    await reject(
      broken((asset) => {
        delete (asset.coef as Record<string, unknown>).pctl
      }),
    )
    await reject(
      broken((asset) => {
        ;(asset.coef as Record<string, unknown>).b0 = Number.NaN
      }),
    )
    await reject(
      broken((asset) => {
        ;(asset.coef as Record<string, unknown>).gh = [[0, 'x']]
      }),
    )
    await reject(
      broken((asset) => {
        ;(asset.ttk as Record<string, unknown>).dmg = Number.POSITIVE_INFINITY
      }),
    )
    await reject(
      broken((asset) => {
        ;(asset.ttk as Record<string, unknown>).model = { Axe: 'fast' }
      }),
    )
    await reject(
      broken((asset) => {
        ;(asset.ttk as Record<string, unknown>).p12 = { 'A|B': Number.NaN }
      }),
    )
    await reject(
      broken((asset) => {
        ;(asset.ttk as Record<string, unknown>).eff = { Plunder: [0, 'x', 1, 0] }
      }),
    )
    await reject(broken((asset) => (asset.ttk = {})))
  })

  it('resid / residSeg / duals 的条目不是有限数 → 拒绝', async () => {
    await reject(
      broken((asset) => {
        delete (asset.resid as Record<string, unknown>).p75
      }),
    )
    await reject(
      broken((asset) => {
        ;(asset.resid as Record<string, unknown>).p50 = Number.NaN
      }),
    )
    await reject(
      broken((asset) => {
        asset.residSeg = { 'Yellow|0': { p10: -1, p25: -0.5, p50: 0, p75: 0.5 } }
      }),
    )
    await reject(
      broken((asset) => {
        asset.residSeg = { 'Red|1': { p10: -1, p25: -0.5, p50: 0, p75: 0.5, p90: Number.NaN } }
      }),
    )
    await reject(broken((asset) => (asset.duals = { 'A+B': 'cheap' })))
  })

  it('effpct / models 的分位表不是合法 [number, number] 表 → 拒绝', async () => {
    await reject(
      broken((asset) => {
        asset.effpct = { Plunder: [[22]] }
      }),
    )
    await reject(
      broken((asset) => {
        asset.effpct = { Plunder: [[22, Number.NaN]] }
      }),
    )
    await reject(
      broken((asset) => {
        const model = (asset.models as Array<Record<string, unknown>>)[0]
        model.dmP = [[40, 0], [41, Number.NaN]]
      }),
    )
    await reject(
      broken((asset) => {
        const model = (asset.models as Array<Record<string, unknown>>)[0]
        model.dmP = []
      }),
    )
    await reject(
      broken((asset) => {
        const model = (asset.models as Array<Record<string, unknown>>)[0]
        model.acP = [[55]]
      }),
    )
    await reject(
      broken((asset) => {
        const model = (asset.models as Array<Record<string, unknown>>)[0]
        model.alpha = 'high'
      }),
    )
    await reject(
      broken((asset) => {
        const model = (asset.models as Array<Record<string, unknown>>)[0]
        model.h = [[0.1, 0], ['x', 1]]
      }),
    )
    await reject(
      broken((asset) => {
        const model = (asset.models as Array<Record<string, unknown>>)[0]
        model.ef = { Plunder: 'bonus' }
      }),
    )
  })

  it('effects 的 p1 / p2 / tiers 结构损坏 → 拒绝', async () => {
    await reject(
      broken((asset) => {
        const effect = (asset.effects as Array<Record<string, unknown>>)[0]
        effect.p1 = [[22, 0], [23]]
      }),
    )
    await reject(
      broken((asset) => {
        const effect = (asset.effects as Array<Record<string, unknown>>)[0]
        effect.p2 = 'none'
      }),
    )
    await reject(
      broken((asset) => {
        const effect = (asset.effects as Array<Record<string, unknown>>)[0]
        effect.tiers = {}
      }),
    )
    await reject(
      broken((asset) => {
        const effect = (asset.effects as Array<Record<string, unknown>>)[0]
        effect.tiers = { red: [10] }
      }),
    )
    await reject(
      broken((asset) => {
        const effect = (asset.effects as Array<Record<string, unknown>>)[0]
        effect.tiers = { yellow: [10, 'x'] }
      }),
    )
    await reject(
      broken((asset) => {
        const effect = (asset.effects as Array<Record<string, unknown>>)[0]
        effect.tiers = { yellow: [10, Number.POSITIVE_INFINITY] }
      }),
    )
  })

  it('weak 必须是字符串数组，元素不得为空 → 拒绝', async () => {
    await reject(broken((asset) => (asset.weak = ['Achilles', 3])))
    await reject(broken((asset) => (asset.weak = '')))
    await reject(broken((asset) => (asset.weak = [''])))
  })
})
