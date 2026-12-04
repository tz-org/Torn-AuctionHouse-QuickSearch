import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { emptyCriteria, matches } from './filter'
import {
  formatPanelPercentile,
  formatReferencePrice,
  formatReferenceRange,
  formatTtk,
  formatTtkDelta,
} from './format'
import { jumpTargetsOf, sortByEndTime } from './jump'
import type { Listing } from './types'
import { valuateListings, valuateWeapon, type ValuationModel } from './valuation'
import golden from './__fixtures__/valuation-golden.json'
import fixtureRaw from './__fixtures__/listings.json'

/** 金标准夹具：源模型 Python 实现对 46 条真实挂单的输出。 */
interface GoldenRow {
  id: number
  name: string
  dmg: number
  acc: number
  e1: string
  b1: number
  e2: string
  b2: number
  q: number
  ask: number
  median: number
  p25: number
  p75: number
  pctl: number
  ttk: number
  ttk_base: number
  u: number
}

const rows = golden as unknown as GoldenRow[]
const DATA_DIR = fileURLToPath(new URL('../../public/data/', import.meta.url))

/** 从提交的 manifest → 资产读取模型；资产缺失时测试必须失败，不许 skip。 */
function loadModel(): ValuationModel {
  const manifest = JSON.parse(readFileSync(`${DATA_DIR}valuation-manifest.json`, 'utf8')) as {
    schema: number
    file: string
  }
  expect(manifest.schema).toBe(1)
  return JSON.parse(readFileSync(`${DATA_DIR}${manifest.file}`, 'utf8')) as ValuationModel
}

const model = loadModel()

function listing(overrides: Partial<Listing> = {}): Listing {
  return {
    id: 596725,
    itemId: 8,
    uid: 22129088572,
    name: 'Axe',
    kind: 'Weapon',
    subType: 'Clubbing',
    slot: 'Melee',
    rarity: 'yellow',
    bonuses: [{ type: 'Plunder', value: 22 }],
    quality: 105.92,
    stats: { damage: 40.81, accuracy: 55.78, armor: null },
    price: 126000002,
    bids: 8,
    seller: { id: 4492509, name: 'PrimeLucifer' },
    buyer: { id: 1821105, name: 'pawl' },
    endTime: 1795939123,
    ...overrides,
  }
}

/** 把金标准行还原成一条挂单；只填估值会读取的字段。 */
function listingFromGolden(row: GoldenRow): Listing {
  const bonuses = []
  if (row.e1) bonuses.push({ type: row.e1, value: row.b1 })
  if (row.e2) bonuses.push({ type: row.e2, value: row.b2 })
  return listing({
    id: row.id,
    name: row.name,
    rarity: null,
    bonuses,
    quality: row.q,
    stats: { damage: row.dmg, accuracy: row.acc, armor: null },
    price: row.ask,
    bids: 0,
    buyer: null,
  })
}

describe('跨语言一致性：金标准', () => {
  it('46 条真实挂单的中位价、区间与 TTK 复现 Python 实现', () => {
    expect(rows).toHaveLength(46)

    for (const row of rows) {
      const value = valuateWeapon(listingFromGolden(row), model)
      expect(value, `${row.name} #${row.id} 应当有估值`).not.toBeNull()
      if (!value) continue

      expect(Math.abs(value.median - row.median) / row.median, `${row.name} median`).toBeLessThan(1e-6)
      expect(Math.abs(value.p25 - row.p25) / row.p25, `${row.name} p25`).toBeLessThan(1e-6)
      expect(Math.abs(value.p75 - row.p75) / row.p75, `${row.name} p75`).toBeLessThan(1e-6)
      expect(Math.abs(value.ttk - row.ttk), `${row.name} ttk`).toBeLessThan(1e-3)
      expect(Math.abs(value.panelPercentile - row.pctl), `${row.name} pctl`).toBeLessThan(1e-3)
    }
  })

  it('任意有估值的行都满足 p25 < median < p75（真实金标准 46 行）', () => {
    expect(rows).toHaveLength(46)

    for (const row of rows) {
      const value = valuateWeapon(listingFromGolden(row), model)
      expect(value, `${row.name} #${row.id} 应当有估值`).not.toBeNull()
      if (!value) continue

      expect(value.p25, `${row.name} #${row.id} p25 < median`).toBeLessThan(value.median)
      expect(value.median, `${row.name} #${row.id} median < p75`).toBeLessThan(value.p75)
    }
  })

  it('区间两端按 price 规则完整显示，不缩写、不省略', () => {
    for (const row of rows) {
      const value = valuateWeapon(listingFromGolden(row), model)
      if (!value) continue

      const range = formatReferenceRange(value.p25, value.p75)
      // 只有一个 en dash 分隔，两端都是带千位分隔符的完整整数。
      expect(range).toMatch(/^\d{1,3}(,\d{3})* – \d{1,3}(,\d{3})*$/)

      const [low, high] = range.split(' – ')
      expect(low).toBe(formatReferencePrice(value.p25))
      expect(high).toBe(formatReferencePrice(value.p75))
    }
  })

  it('valuateListings 只返回有估值的条目，且与逐条调用一致', () => {
    const listings = rows.map(listingFromGolden)
    const batch = valuateListings(listings, model)

    expect(batch.size).toBe(listings.length)
    for (const item of listings) {
      const single = valuateWeapon(item, model)
      expect(single).not.toBeNull()
      expect(batch.get(item.id)).toEqual(single)
    }
  })
})

describe('强度指标：金标准分布', () => {
  const evaluated = rows.map((row) => ({ row, value: valuateWeapon(listingFromGolden(row), model) }))

  it('46 行中零 bonus 一行降幅为 0，七行 bonus 反而延长 TTK，其余为负', () => {
    const noBonus = evaluated.filter((item) => !item.row.e1 && !item.row.e2)
    expect(noBonus).toHaveLength(1)
    for (const { row, value } of noBonus) {
      expect(value, row.name).not.toBeNull()
      expect(value?.ttkDelta, `${row.name} 零 bonus 降幅`).toBe(0)
      expect(formatTtkDelta(value?.ttkDelta ?? 0), `${row.name} 零 bonus 展示`).toBe('0%')
    }

    const slower = evaluated.filter((item) => item.row.ttk > item.row.ttk_base)
    expect(slower, '金标准里应有 7 条降幅为正的真实样本').toHaveLength(7)
    for (const { row, value } of slower) {
      expect(value, row.name).not.toBeNull()
      expect(value?.ttkDelta, `${row.name} 应显示 +`).toBeGreaterThan(0)
      expect(formatTtkDelta(value?.ttkDelta ?? 0), `${row.name} 展示`).toMatch(/^\+/)
    }

    const faster = evaluated.filter((item) => item.row.ttk < item.row.ttk_base)
    expect(faster).toHaveLength(38)
    for (const { row, value } of faster) {
      expect(value, row.name).not.toBeNull()
      expect(value?.ttkDelta, `${row.name} 应显示 −`).toBeLessThan(0)
      expect(formatTtkDelta(value?.ttkDelta ?? 0), `${row.name} 展示`).toMatch(/^−/)
    }
  })

  it('主行 `面板分位 · TTK 降幅` 组合正确：零 bonus 行为 P25.7 · 0%', () => {
    const zero = evaluated.find((item) => !item.row.e1 && !item.row.e2)
    expect(zero).toBeDefined()
    if (!zero?.value) return

    const main = `${formatPanelPercentile(zero.value.panelPercentile)} · ${formatTtkDelta(zero.value.ttkDelta)}`
    expect(main).toBe('P25.7 · 0%')
  })

  it('副行标准口径 TTK 两位小数，抽样行与金标准逐位一致', () => {
    // 全量行受源实现 3 位小数输出的舍入影响，可能差 0.01；逐位一致只对抽样行断言，
    // 全量行另用 0.005 的展示精度断言守住回归。
    const sample = ['Riding Crop', 'MP 40', 'Cobra Derringer', 'Axe']
    for (const name of sample) {
      const { row, value } = evaluated.find((item) => item.row.name === name) ?? {}
      expect(row, `${name} 应在金标准中`).toBeDefined()
      expect(value, name).not.toBeNull()
      if (!row || !value) continue
      expect(formatTtk(value.ttk), `${name} #${row.id}`).toBe(row.ttk.toFixed(2))
    }

    for (const { row, value } of evaluated) {
      expect(value, row.name).not.toBeNull()
      if (!value) continue
      expect(formatTtk(value.ttk), `${row.name} #${row.id}`).toMatch(/^\d+\.\d{2}$/)
      expect(Math.abs(value.ttk - row.ttk), `${row.name} #${row.id}`).toBeLessThan(1e-3)
    }
  })

  it('档位跃迁真实样本 MP 40 / Cobra Derringer 仍在金标准内且中位价复现', () => {
    for (const name of ['MP 40', 'Cobra Derringer']) {
      const row = rows.find((item) => item.name === name)
      expect(row, `${name} 应留在金标准里`).toBeDefined()
      if (!row) continue

      const value = valuateWeapon(listingFromGolden(row), model)
      expect(value, name).not.toBeNull()
      if (!value) continue

      expect(Math.abs(value.median - row.median) / row.median, `${name} median`).toBeLessThan(1e-6)
      // 降幅方向仍与金标准的 ttk / ttk_base 一致（MP 40 为正，Cobra Derringer 为负）。
      expect(Math.sign(value.ttkDelta), `${name} 降幅方向`).toBe(Math.sign(row.ttk - row.ttk_base))
    }
  })
})

describe('同型号面板分位单调性', () => {
  /** 在给定分位表里取第一个 p ≥ target 的真实面板值。 */
  function valueAt(table: readonly (readonly [number, number])[], target: number): number {
    return (table.find(([, p]) => p >= target) ?? table[table.length - 1])[0]
  }

  it('damage 与 accuracy 同时升高时，面板分位单调不减（MP 40 真实分位表）', () => {
    const mo = model.models.find((entry) => entry.name === 'MP 40')
    expect(mo, '模型应收录 MP 40').toBeDefined()
    if (!mo) return

    const points = [0.1, 0.5, 0.9].map((target) => ({
      damage: valueAt(mo.dmP, target),
      accuracy: valueAt(mo.acP, target),
    }))

    // 前提成立：取出的真实面板值确实逐个升高。
    for (let i = 1; i < points.length; i += 1) {
      expect(points[i].damage).toBeGreaterThan(points[i - 1].damage)
      expect(points[i].accuracy).toBeGreaterThan(points[i - 1].accuracy)
    }

    const percentiles = points.map((point) => {
      const value = valuateWeapon(
        listing({ name: 'MP 40', bonuses: [], stats: { ...point, armor: null } }),
        model,
      )
      expect(value).not.toBeNull()
      return value?.panelPercentile ?? Number.NaN
    })

    for (let i = 1; i < percentiles.length; i += 1) {
      expect(percentiles[i], `第 ${i} 组面板值的分位`).toBeGreaterThanOrEqual(percentiles[i - 1])
    }
  })
})

describe('匹配规则与缺失降级', () => {
  it('未覆盖的型号 → 无估值（name 精确匹配，大小写敏感）', () => {
    expect(valuateWeapon(listing({ name: 'Axe' }), model)).not.toBeNull()
    expect(valuateWeapon(listing({ name: 'axe' }), model)).toBeNull()
    expect(valuateWeapon(listing({ name: 'Axe ' }), model)).toBeNull()
    expect(valuateWeapon(listing({ name: 'Not A Real Weapon' }), model)).toBeNull()
  })

  it('含未收录 bonus 类型 → 整条无估值', () => {
    const known = model.effects[0].name
    expect(valuateWeapon(listing({ bonuses: [{ type: known, value: 60 }] }), model)).not.toBeNull()
    expect(
      valuateWeapon(
        listing({
          bonuses: [
            { type: known, value: 60 },
            { type: 'Definitely Not An Effect', value: 60 },
          ],
        }),
        model,
      ),
    ).toBeNull()
  })

  it('零 bonus → 有估值，TTK 降幅为 0', () => {
    const value = valuateWeapon(listing({ bonuses: [] }), model)
    expect(value).not.toBeNull()
    if (!value) return
    expect(value.ttk).toBeGreaterThan(0)
    expect(Math.abs(value.ttkDelta)).toBeLessThan(1e-12)
  })

  it('damage 或 accuracy 为 null → 无估值', () => {
    expect(valuateWeapon(listing({ stats: { damage: null, accuracy: 55.78, armor: null } }), model)).toBeNull()
    expect(valuateWeapon(listing({ stats: { damage: 40.81, accuracy: null, armor: null } }), model)).toBeNull()
  })

  it('护甲与超过两条 bonus 的条目 → 无估值', () => {
    expect(valuateWeapon(listing({ kind: 'Armor' }), model)).toBeNull()
    expect(
      valuateWeapon(
        listing({
          bonuses: [
            { type: 'Quicken', value: 10 },
            { type: 'Powerful', value: 10 },
            { type: 'Plunder', value: 10 },
          ],
        }),
        model,
      ),
    ).toBeNull()
  })

  it('bonus 数值非有限数 → 无估值', () => {
    const known = model.effects[0].name
    expect(valuateWeapon(listing({ bonuses: [{ type: known, value: Number.NaN }] }), model)).toBeNull()
    expect(valuateWeapon(listing({ bonuses: [{ type: known, value: Number.POSITIVE_INFINITY }] }), model)).toBeNull()
  })
})

describe('严格缺失语义：批量结果不包含该 id', () => {
  const known = model.effects[0].name
  const cases: Array<[string, Listing]> = [
    ['未覆盖型号', listing({ id: 9101, name: 'Not A Real Weapon' })],
    ['damage 为 null', listing({ id: 9102, stats: { damage: null, accuracy: 55.78, armor: null } })],
    ['accuracy 为 null', listing({ id: 9103, stats: { damage: 40.81, accuracy: null, armor: null } })],
    ['第一条 bonus 未收录', listing({ id: 9104, bonuses: [{ type: 'Not An Effect', value: 10 }] })],
    [
      '第二条 bonus 未收录',
      listing({
        id: 9105,
        bonuses: [
          { type: known, value: 10 },
          { type: 'Not An Effect', value: 10 },
        ],
      }),
    ],
    [
      '第三条 bonus 未收录（即使前两条正常）',
      listing({
        id: 9106,
        bonuses: [
          { type: known, value: 10 },
          { type: known, value: 20 },
          { type: 'Not An Effect', value: 30 },
        ],
      }),
    ],
    [
      '超过两条 bonus',
      listing({
        id: 9107,
        bonuses: [
          { type: known, value: 10 },
          { type: known, value: 20 },
          { type: known, value: 30 },
        ],
      }),
    ],
    [
      '重复类型中后一条数值非有限数',
      listing({
        id: 9108,
        bonuses: [
          { type: known, value: 10 },
          { type: known, value: Number.NaN },
        ],
      }),
    ],
    [
      '重复的未收录类型',
      listing({
        id: 9109,
        bonuses: [
          { type: 'Not An Effect', value: 10 },
          { type: 'Not An Effect', value: 20 },
        ],
      }),
    ],
    ['护甲条目', listing({ id: 9110, kind: 'Armor' })],
  ]

  for (const [label, item] of cases) {
    it(`${label} → 单条与批量均无估值`, () => {
      expect(valuateWeapon(item, model), label).toBeNull()
      const batch = valuateListings([item], model)
      expect(batch.has(item.id), label).toBe(false)
      expect(batch.size, label).toBe(0)
    })
  }

  it('混合列表只保留可估值条目，其余 id 全部缺席', () => {
    const good = listing({ id: 9200 })
    const bad = listing({ id: 9201, name: 'Not A Real Weapon' })
    const batch = valuateListings([good, bad], model)

    expect(batch.has(good.id)).toBe(true)
    expect(batch.has(bad.id)).toBe(false)
    expect(batch.size).toBe(1)
  })
})

describe('主特效判定', () => {
  it('次特效档位高于主特效时，仍由高档特效主导（与源模型一致）', () => {
    const RANK: Record<string, number> = { Yellow: 1, Orange: 2, Red: 3 }

    // 从金标准里挑一条「两条 bonus 且第二条档位更高」的真实样本，
    // 档位由源模型区间给出，期望值仍是 Python 输出。
    const effects = new Map(model.effects.map((effect) => [effect.name, effect]))
    const higherSecond = rows.find((row) => {
      if (!row.e2) return false
      const first = effects.get(row.e1)
      const second = effects.get(row.e2)
      if (!first?.tiers || !second?.tiers) return false
      const rankOf = (name: string, value: number) => {
        const tiers = effects.get(name)?.tiers
        if (!tiers) return 0
        if (tiers.red && tiers.red[0] <= value && value <= tiers.red[1]) return RANK.Red
        if (tiers.orange && tiers.orange[0] <= value && value <= tiers.orange[1]) return RANK.Orange
        return RANK.Yellow
      }
      return rankOf(row.e2, row.b2) > rankOf(row.e1, row.b1)
    })

    expect(higherSecond, '金标准里应存在次特效档位更高的样本').toBeDefined()
    if (!higherSecond) return

    const value = valuateWeapon(listingFromGolden(higherSecond), model)
    expect(value).not.toBeNull()
    if (!value) return
    expect(Math.abs(value.median - higherSecond.median) / higherSecond.median).toBeLessThan(1e-6)
  })
})

describe('边界与纯函数性', () => {
  it('面板值落在分位表之外 → 夹取到 [0, 1]，不抛错', () => {
    const name = model.models[0].name
    const high = valuateWeapon(listing({ name, stats: { damage: 1e9, accuracy: 1e9, armor: null } }), model)
    const low = valuateWeapon(listing({ name, stats: { damage: -1e9, accuracy: -1e9, armor: null } }), model)

    expect(high).not.toBeNull()
    expect(low).not.toBeNull()
    if (!high || !low) return
    expect(high.panelPercentile).toBe(1)
    expect(low.panelPercentile).toBe(0)
  })

  it('同一输入重复调用结果完全相同', () => {
    const input = listing()
    expect(valuateWeapon(input, model)).toEqual(valuateWeapon(input, model))
  })

  it('缺 red 档的特效收到区间外数值时回退到已有档位，不抛错', () => {
    // 真实资产里存在只有 yellow / orange 的特效（如 Backstab）；数值落在所有档位之外时
    // 必须只遍历实际存在的档位，不能假定 red 一定存在。
    const effect = model.effects.find(
      (item) => item.tiers && !item.tiers.red && (item.tiers.orange || item.tiers.yellow),
    )
    expect(effect, '资产里应存在缺 red 档的特效').toBeDefined()
    if (!effect?.tiers) return

    const ranges = [effect.tiers.orange, effect.tiers.yellow].filter(
      (range): range is readonly [number, number] => Array.isArray(range),
    )
    const low = Math.max(1, Math.min(...ranges.map((range) => range[0])) - 10)
    const high = Math.max(...ranges.map((range) => range[1])) + 10

    for (const value of [low, high]) {
      const input = listing({ bonuses: [{ type: effect.name, value }] })
      expect(() => valuateWeapon(input, model)).not.toThrow()
      expect(valuateWeapon(input, model)).not.toBeNull()
    }
  })
})

describe('深水区告警', () => {
  const effects = new Map(model.effects.map((effect) => [effect.name, effect]))

  /** 独立于实现的档位判断：直接读模型给出的 Red 区间。 */
  function inRedBand(name: string, value: number): boolean {
    const tiers = effects.get(name)?.tiers
    return !!(tiers?.red && tiers.red[0] <= value && value <= tiers.red[1])
  }

  /** 深水区定义：主特效 Red 且两条 bonus 同时存在；此时 tierT 为 Red 的充要条件是任一命中 Red 区间。 */
  function isDeepWaterRow(row: GoldenRow): boolean {
    return !!row.e1 && !!row.e2 && (inRedBand(row.e1, row.b1) || inRedBand(row.e2, row.b2))
  }

  it('金标准里 Red + 双特效行数量大于 0，且都被标记为深水区', () => {
    const deepRows = rows.filter(isDeepWaterRow)
    expect(deepRows.length, '金标准应包含 Red + 双特效真实样本').toBeGreaterThan(0)

    for (const row of deepRows) {
      const value = valuateWeapon(listingFromGolden(row), model)
      expect(value, `${row.name} #${row.id} 应当有估值`).not.toBeNull()
      expect(value?.deepWater, `${row.name} #${row.id} 深水区`).toBe(true)
    }
  })

  it('非 Red + 双特效组合（含单特效、零 bonus、非 Red 双特效）不标记深水区', () => {
    const shallowRows = rows.filter((row) => !isDeepWaterRow(row))
    expect(shallowRows.length).toBeGreaterThan(0)

    for (const row of shallowRows) {
      const value = valuateWeapon(listingFromGolden(row), model)
      expect(value, `${row.name} #${row.id} 应当有估值`).not.toBeNull()
      expect(value?.deepWater, `${row.name} #${row.id} 非深水区`).toBe(false)
    }
  })

  it('valuateWeapon 与 valuateListings 对同一输入的 deepWater 一致', () => {
    const listings = rows.map(listingFromGolden)
    const batch = valuateListings(listings, model)

    for (const item of listings) {
      const single = valuateWeapon(item, model)
      const batched = batch.get(item.id)
      expect(single, `#${item.id} 单条应有估值`).not.toBeNull()
      expect(batched, `#${item.id} 批量应有估值`).not.toBeNull()
      expect(typeof single?.deepWater, `#${item.id} 必须是布尔值`).toBe('boolean')
      expect(batched?.deepWater, `#${item.id} 深水区一致`).toBe(single?.deepWater)
    }
  })
})

describe('回归：估值计算不修改输入条目', () => {
  it('估值计算不修改输入条目，筛选与跳转输入保持逐条一致', () => {
    // 本用例只证明：估值是纯函数，不修改输入条目；同一份输入在估值前后产出的 matches /
    // jumpTargetsOf 逐条相同。集成路径（估值旁路 Map 不进入 filtered / jumpTargets）由真实
    // API key 的页面走查覆盖，不在此假装验证。
    const listings = (fixtureRaw as unknown as { listings: Listing[] }).listings
    const now = (fixtureRaw as unknown as { source: { snapshotAt: number } }).source.snapshotAt

    const variants = [emptyCriteria()]
    const filtered = emptyCriteria()
    filtered.rarities = ['yellow']
    filtered.qualityMin = 100
    variants.push(filtered)

    const idsBefore = variants.map((criteria) =>
      sortByEndTime(listings.filter((item) => matches(item, criteria))).map((item) => item.id),
    )
    const jumpBefore = [...jumpTargetsOf(listings, now)]
      .sort(([a], [b]) => a - b)
      .map(([id, target]) => `${id}:${target.page}:${target.startOffset}:${target.url}`)

    const snapshot = JSON.parse(JSON.stringify(listings)) as Listing[]
    const valuations = valuateListings(listings, model)
    expect(valuations.size).toBeGreaterThan(0)

    const idsAfter = variants.map((criteria) =>
      sortByEndTime(listings.filter((item) => matches(item, criteria))).map((item) => item.id),
    )
    const jumpAfter = [...jumpTargetsOf(listings, now)]
      .sort(([a], [b]) => a - b)
      .map(([id, target]) => `${id}:${target.page}:${target.startOffset}:${target.url}`)

    expect(idsAfter).toEqual(idsBefore)
    expect(jumpAfter).toEqual(jumpBefore)
    // 纯函数：估值不修改输入条目。
    expect(listings).toEqual(snapshot)
  })
})
