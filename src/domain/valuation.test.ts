import { describe, expect, it } from 'vitest'
import rawModel from '../../public/data/valuation-2026-11-18.cd227a12.json'
import { emptyCriteria, matches } from './filter'
import { jumpTargetsOf } from './jump'
import { listingsOfKind } from './kind'
import type { Listing } from './types'
import {
  parseValuationModel,
  validateValuationModelPayload,
  valuateListings,
  valuateWeapon,
  type ValuationModel,
} from './valuation'
import rawListingsFixture from './__fixtures__/listings.json'
import goldenFixture from './__fixtures__/valuation-golden.json'

const model = parseValuationModel(rawModel) as ValuationModel
const fixtureListings = rawListingsFixture.listings as unknown as Listing[]

function makeListing(overrides: Partial<Listing> = {}): Listing {
  return {
    id: 1,
    itemId: 100,
    uid: 1000,
    name: 'Axe',
    kind: 'Weapon',
    subType: 'Slashing',
    slot: 'Melee',
    rarity: 'yellow',
    bonuses: [{ type: 'Plunder', value: 22 }],
    quality: 100,
    stats: { damage: 40.81, accuracy: 55.78, armor: null },
    price: 100_000_000,
    bids: 1,
    seller: { id: 1, name: 'seller' },
    buyer: null,
    endTime: 2_000_000_000,
    ...overrides,
  }
}

describe('估值模型解析与前置条件', () => {
  it('正常模型解析后暴露基线日期、版本与源文件 hash，且导出资产不含非推理元数据', () => {
    expect(model).not.toBeNull()
    expect(model.version).toBe(1)
    expect(model.baselineDate).toBe('2026-11-18')
    expect(model.sourceHash).toMatch(/^[a-f0-9]{64}$/)
    expect(rawModel).not.toHaveProperty('n')
    expect(rawModel).not.toHaveProperty('r2')
    expect(rawModel).not.toHaveProperty('r2Recent')
  })

  it('版本不识别或结构缺字段时校验失败', () => {
    expect(validateValuationModelPayload({ ...(rawModel as object), version: 99 })).toEqual({
      ok: false,
      reason: 'unsupported-version',
    })
    expect(validateValuationModelPayload({ version: 1, baselineDate: '2026-11-18' })).toEqual({
      ok: false,
      reason: 'invalid-format',
    })
    expect(parseValuationModel(null)).toBeNull()
  })

  it('空分位表、非有限数、缺必需字段或嵌套结构损坏时拒绝整个模型资产', () => {
    const clone = () => structuredClone(rawModel) as Record<string, any>

    const emptyDmP = clone()
    emptyDmP.models[0].dmP = []
    expect(validateValuationModelPayload(emptyDmP)).toEqual({ ok: false, reason: 'invalid-format' })

    const emptyAcP = clone()
    emptyAcP.models[0].acP = []
    expect(validateValuationModelPayload(emptyAcP)).toEqual({ ok: false, reason: 'invalid-format' })

    const badDmPPair = clone()
    badDmPPair.models[0].dmP = [[40, Number.NaN]]
    expect(validateValuationModelPayload(badDmPPair)).toEqual({ ok: false, reason: 'invalid-format' })

    const nonPositiveTtkM = clone()
    nonPositiveTtkM.models[0].ttkM = 0
    expect(validateValuationModelPayload(nonPositiveTtkM)).toEqual({ ok: false, reason: 'invalid-format' })

    const missingCoefField = clone()
    delete missingCoefField.coef.pctl
    expect(validateValuationModelPayload(missingCoefField)).toEqual({ ok: false, reason: 'invalid-format' })

    const nonFiniteCoef = clone()
    nonFiniteCoef.coef.orap = Number.POSITIVE_INFINITY
    expect(validateValuationModelPayload(nonFiniteCoef)).toEqual({ ok: false, reason: 'invalid-format' })

    const missingTtkField = clone()
    delete missingTtkField.ttk.dmg
    expect(validateValuationModelPayload(missingTtkField)).toEqual({ ok: false, reason: 'invalid-format' })

    const badResidSeg = clone()
    badResidSeg.residSeg['Yellow|0'] = { p10: -0.2, p25: -0.1 }
    expect(validateValuationModelPayload(badResidSeg)).toEqual({ ok: false, reason: 'invalid-format' })

    const badDuals = clone()
    badDuals.duals['Plunder+Quicken'] = 'oops'
    expect(validateValuationModelPayload(badDuals)).toEqual({ ok: false, reason: 'invalid-format' })

    const emptyEffectP1 = clone()
    emptyEffectP1.effects[0].p1 = []
    expect(validateValuationModelPayload(emptyEffectP1)).toEqual({ ok: false, reason: 'invalid-format' })

    const badEffectTiers = clone()
    badEffectTiers.effects[0].tiers = { yellow: ['bad', 70] }
    expect(validateValuationModelPayload(badEffectTiers)).toEqual({ ok: false, reason: 'invalid-format' })

    const emptyEffpct = clone()
    emptyEffpct.effpct[Object.keys(emptyEffpct.effpct)[0]] = []
    expect(validateValuationModelPayload(emptyEffpct)).toEqual({ ok: false, reason: 'invalid-format' })
  })

  it('未覆盖型号（含大小写/空格不精确匹配）返回 null', () => {
    expect(valuateWeapon(makeListing({ name: 'Nonexistent Blade' }), model)).toBeNull()
    expect(valuateWeapon(makeListing({ name: 'axe' }), model)).toBeNull()
    expect(valuateWeapon(makeListing({ name: 'Axe ' }), model)).toBeNull()
  })

  it('护甲条目返回 null', () => {
    const armor = makeListing({
      name: 'Assault Body',
      kind: 'Armor',
      stats: { damage: null, accuracy: null, armor: 48.2 },
      bonuses: [{ type: 'Impenetrable', value: 25 }],
    })
    expect(valuateWeapon(armor, model)).toBeNull()
  })

  it('damage 或 accuracy 为 null 返回 null', () => {
    expect(valuateWeapon(makeListing({ stats: { damage: null, accuracy: 55.78, armor: null } }), model)).toBeNull()
    expect(valuateWeapon(makeListing({ stats: { damage: 40.81, accuracy: null, armor: null } }), model)).toBeNull()
  })

  it('含未收录 bonus 类型整条返回 null', () => {
    const listing = makeListing({
      bonuses: [
        { type: 'Plunder', value: 22 },
        { type: 'UnknownBonus', value: 10 },
      ],
    })
    expect(valuateWeapon(listing, model)).toBeNull()
    expect(valuateWeapon(makeListing({ bonuses: [{ type: 'UnknownBonus', value: 10 }] }), model)).toBeNull()
    expect(
      valuateWeapon(
        makeListing({
          bonuses: [
            { type: 'UnknownBonus', value: 10 },
            { type: 'Plunder', value: 22 },
          ],
        }),
        model,
      ),
    ).toBeNull()
  })

  it('valuateListings 严格剔除缺面板、未覆盖型号或含未收录 bonus 的条目，且模型为 null 时返回空表', () => {
    const valid = makeListing({ id: 10 })
    const unknownBonus = makeListing({
      id: 11,
      bonuses: [
        { type: 'Plunder', value: 22 },
        { type: 'NotInModel', value: 15 },
      ],
    })
    const nullDamage = makeListing({ id: 12, stats: { damage: null, accuracy: 55.78, armor: null } })
    const nullAccuracy = makeListing({ id: 13, stats: { damage: 40.81, accuracy: null, armor: null } })
    const uncoveredModel = makeListing({ id: 14, name: 'Unknown Weapon' })

    const batch = [valid, unknownBonus, nullDamage, nullAccuracy, uncoveredModel]
    const result = valuateListings(batch, model)

    expect([...result.keys()]).toEqual([10])
    expect(result.has(11)).toBe(false)
    expect(result.has(12)).toBe(false)
    expect(result.has(13)).toBe(false)
    expect(result.has(14)).toBe(false)

    expect(valuateListings(batch, null).size).toBe(0)
  })

  it('部分档位键缺失或 tiers 为 null 的特效不会崩溃', () => {
    // Backstab 仅含 orange/yellow，Smurf 仅含 red/orange，Blindfire 的 tiers 为 null
    const partialTierLow = valuateWeapon(makeListing({ bonuses: [{ type: 'Backstab', value: 1 }] }), model)
    const partialTierHigh = valuateWeapon(makeListing({ bonuses: [{ type: 'Smurf', value: 999 }] }), model)
    const nullTiers = valuateWeapon(makeListing({ bonuses: [{ type: 'Blindfire', value: 10 }] }), model)

    expect(partialTierLow).not.toBeNull()
    expect(partialTierLow!.median).toBeGreaterThan(0)
    expect(partialTierHigh).not.toBeNull()
    expect(partialTierHigh!.median).toBeGreaterThan(0)
    expect(nullTiers).not.toBeNull()
    expect(nullTiers!.primaryTier).toBeNull()
    expect(nullTiers!.median).toBeGreaterThan(0)
  })
})

describe('边界与特殊场景', () => {
  it('零 bonus 有估值且 TTK 降幅为 0', () => {
    const res = valuateWeapon(makeListing({ bonuses: [], rarity: null }), model)
    expect(res).not.toBeNull()
    expect(res!.primaryTier).toBeNull()
    expect(res!.ttkReductionPct).toBe(0)
    expect(res!.ttk).toBe(res!.ttkWhiteboard)
    expect(res!.median).toBeGreaterThan(0)
  })

  it('面板值落在分位表边界之外时分位夹取在 [0, 1] 且不抛错', () => {
    const low = valuateWeapon(makeListing({ stats: { damage: -100, accuracy: -100, armor: null } }), model)
    const high = valuateWeapon(makeListing({ stats: { damage: 9999, accuracy: 9999, armor: null } }), model)
    expect(low).not.toBeNull()
    expect(high).not.toBeNull()
    expect(low!.panelPct).toBeGreaterThanOrEqual(0)
    expect(low!.panelPct).toBeLessThanOrEqual(1)
    expect(high!.panelPct).toBeGreaterThanOrEqual(0)
    expect(high!.panelPct).toBeLessThanOrEqual(1)
  })

  it('双 bonus 且次特效档位高于主特效时按 Yellow < Orange < Red 判定主档位，且不受 rarity 字段影响', () => {
    // 第一条 Execute 16（Yellow），第二条 Deadeye 65（Orange），应判定主特效为 Orange
    const listing = makeListing({
      name: 'ArmaLite M-15A4',
      rarity: 'yellow',
      stats: { damage: 75.5, accuracy: 64.2, armor: null },
      bonuses: [
        { type: 'Execute', value: 16 },
        { type: 'Deadeye', value: 65 },
      ],
    })
    const reversed = makeListing({
      ...listing,
      rarity: 'red',
      bonuses: [listing.bonuses[1], listing.bonuses[0]],
    })
    const res = valuateWeapon(listing, model)
    const resReversed = valuateWeapon(reversed, model)
    expect(res).not.toBeNull()
    expect(res!.primaryTier).toBe('Orange')
    expect(resReversed!.primaryTier).toBe('Orange')
    expect(Math.abs(res!.median - resReversed!.median) / res!.median).toBeLessThan(1e-12)

    // 第一条 Orange（Deadeye 65），第二条 Red（Powerful 45），应判定主特效为 Red
    const orangeRed = makeListing({
      name: 'ArmaLite M-15A4',
      rarity: 'orange',
      stats: { damage: 75.5, accuracy: 64.2, armor: null },
      bonuses: [
        { type: 'Deadeye', value: 65 },
        { type: 'Powerful', value: 45 },
      ],
    })
    const resOrangeRed = valuateWeapon(orangeRed, model)
    expect(resOrangeRed).not.toBeNull()
    expect(resOrangeRed!.primaryTier).toBe('Red')
  })

  it('主特效经验分位超过 94% 时触发向上档平滑跃迁，94% 及以下不触发', () => {
    // Achilles 的 Orange 区间为 [76, 110]：92 对应经验分位 ~93.59%（不跃迁），110 对应 ~97.86%（向 Red 跃迁）
    const noJumpRaw = structuredClone(rawModel) as Record<string, any>
    noJumpRaw.effpct.Achilles = noJumpRaw.effpct.Achilles.map(([v, p]: [number, number]) => [v, Math.min(p, 0.94)])
    const noJumpModel = parseValuationModel(noJumpRaw) as ValuationModel

    const below94 = makeListing({
      name: 'ArmaLite M-15A4',
      stats: { damage: 75.5, accuracy: 64.2, armor: null },
      bonuses: [{ type: 'Achilles', value: 92 }],
    })
    const above94 = makeListing({
      name: 'ArmaLite M-15A4',
      stats: { damage: 75.5, accuracy: 64.2, armor: null },
      bonuses: [{ type: 'Achilles', value: 110 }],
    })

    const resBelow = valuateWeapon(below94, model)!
    const resBelowNoJump = valuateWeapon(below94, noJumpModel)!
    expect(resBelow.primaryTier).toBe('Orange')
    expect(resBelow.median).toBe(resBelowNoJump.median)

    const resAbove = valuateWeapon(above94, model)!
    const resAboveNoJump = valuateWeapon(above94, noJumpModel)!
    expect(resAbove.primaryTier).toBe('Orange')
    expect(resAbove.median).toBeGreaterThan(resAboveNoJump.median)
  })

  it('同型号武器 damage 或 accuracy 递增时，面板分位单调不减且跨越分位点时严格递增', () => {
    const base = { name: 'ArmaLite M-15A4', bonuses: [{ type: 'Plunder', value: 22 }] }
    const dmgLevels = [71.0, 74.0, 77.0, 80.0]
    const dmgPcts = dmgLevels.map(
      (damage) => valuateWeapon(makeListing({ ...base, stats: { damage, accuracy: 62.0, armor: null } }), model)!.panelPct,
    )
    for (let i = 1; i < dmgPcts.length; i++) {
      expect(dmgPcts[i]).toBeGreaterThanOrEqual(dmgPcts[i - 1])
    }
    expect(dmgPcts[dmgPcts.length - 1]).toBeGreaterThan(dmgPcts[0])

    const accLevels = [59.0, 62.0, 65.0, 68.0]
    const accPcts = accLevels.map(
      (accuracy) => valuateWeapon(makeListing({ ...base, stats: { damage: 75.0, accuracy, armor: null } }), model)!.panelPct,
    )
    for (let i = 1; i < accPcts.length; i++) {
      expect(accPcts[i]).toBeGreaterThanOrEqual(accPcts[i - 1])
    }
    expect(accPcts[accPcts.length - 1]).toBeGreaterThan(accPcts[0])
  })

  it('ArmaLite M-15A4 红装且 u < -0.40 触发极深水区告警', () => {
    const deepWater = makeListing({
      name: 'ArmaLite M-15A4',
      stats: { damage: 85.0, accuracy: 69.0, armor: null },
      bonuses: [
        { type: 'Powerful', value: 45 },
        { type: 'Weaken', value: 35 },
      ],
    })
    const res = valuateWeapon(deepWater, model)
    expect(res).not.toBeNull()
    expect(res!.primaryTier).toBe('Red')
    expect(res!.ttkLogDelta).toBeLessThan(-0.4)
    expect(res!.warnings).toHaveLength(1)
    expect(res!.warnings[0]).toContain('M-15A4')
  })
})

describe('跨语言一致性（golden：46 条真实武器）', () => {
  it('中位价与分位区间相对误差 < 1e-6，TTK 绝对误差 < 1e-3，档位逐条一致', () => {
    const weapons = fixtureListings.filter((l) => l.kind === 'Weapon')
    expect(weapons).toHaveLength(goldenFixture.count)
    expect(weapons).toHaveLength(46)

    const byId = new Map(weapons.map((w) => [w.id, w]))
    let maxMedianRelErr = 0
    let maxTtkAbsErr = 0

    for (const expected of goldenFixture.results) {
      const listing = byId.get(expected.id)
      expect(listing, `missing listing #${expected.id}`).toBeDefined()

      const actual = valuateWeapon(listing!, model)
      expect(actual, `null valuation for #${expected.id} ${expected.name}`).not.toBeNull()

      const medianRelErr = Math.abs(actual!.median - expected.median) / expected.median
      const p25RelErr = Math.abs(actual!.p25 - expected.p25) / expected.p25
      const p75RelErr = Math.abs(actual!.p75 - expected.p75) / expected.p75
      const ttkAbsErr = Math.abs(actual!.ttk - expected.ttk)
      const pctlAbsErr = Math.abs(actual!.panelPct - expected.pctl)

      if (medianRelErr > maxMedianRelErr) maxMedianRelErr = medianRelErr
      if (ttkAbsErr > maxTtkAbsErr) maxTtkAbsErr = ttkAbsErr

      expect(medianRelErr, `#${expected.id} median rel err`).toBeLessThan(1e-6)
      expect(p25RelErr, `#${expected.id} p25 rel err`).toBeLessThan(1e-6)
      expect(p75RelErr, `#${expected.id} p75 rel err`).toBeLessThan(1e-6)
      expect(actual!.p25, `#${expected.id} p25 < median`).toBeLessThan(actual!.median)
      expect(actual!.median, `#${expected.id} median < p75`).toBeLessThan(actual!.p75)
      expect(ttkAbsErr, `#${expected.id} ttk abs err`).toBeLessThan(1e-3)
      expect(pctlAbsErr, `#${expected.id} pctl abs err`).toBeLessThan(1e-4)
      expect(actual!.primaryTier, `#${expected.id} tier`).toBe(expected.tier)
      expect(actual!.warnings, `#${expected.id} warnings`).toEqual(expected.warnings)
    }

    expect(maxMedianRelErr).toBeLessThan(1e-6)
    expect(maxTtkAbsErr).toBeLessThan(1e-3)
  })

  it('纯函数性：同一输入重复调用结果完全一致', () => {
    const weapons = fixtureListings.filter((l) => l.kind === 'Weapon')
    const first = valuateListings(weapons, model)
    const second = valuateListings(weapons, model)

    expect(first.size).toBe(46)
    expect(second.size).toBe(46)
    for (const [id, v1] of first) {
      expect(second.get(id)).toEqual(v1)
    }
  })
})

describe('回归保护：估值不改变筛选命中数、跳转偏移与跳转 URL', () => {
  it('在真实样本上跑完估值后，筛选结果与跳转目标完全不变', () => {
    const now = 1_700_000_000
    const weapons = listingsOfKind(fixtureListings, 'Weapon')
    const criteria = { ...emptyCriteria(), rarities: ['orange' as const] }

    const beforeMatched = weapons.filter((l) => matches(l, criteria)).map((l) => l.id)
    const beforeTargets = [...jumpTargetsOf(weapons, now).entries()]

    const valuations = valuateListings(weapons, model)
    expect(valuations.size).toBe(46)

    const afterMatched = weapons.filter((l) => matches(l, criteria)).map((l) => l.id)
    const afterTargets = [...jumpTargetsOf(weapons, now).entries()]

    expect(afterMatched).toEqual(beforeMatched)
    expect(afterTargets).toEqual(beforeTargets)
  })
})
