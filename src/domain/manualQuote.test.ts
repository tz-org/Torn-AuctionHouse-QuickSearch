import { describe, expect, it } from 'vitest'
import rawModel from '../../public/data/valuation-2026-11-18.59b88dac.json'
import { parseValuationModel, type ValuationModel } from './valuation'
import { listBonusNames, listModelNames, valuateManualQuote, type ManualQuoteInput } from './manualQuote'
import type { Listing } from './types'
import rawListingsFixture from './__fixtures__/listings.json'
import goldenFixture from './__fixtures__/valuation-golden.json'

const model = parseValuationModel(rawModel) as ValuationModel

function makeInput(overrides: Partial<ManualQuoteInput> = {}): ManualQuoteInput {
  return { name: 'Axe', damage: 40.81, accuracy: 55.78, bonuses: [], ...overrides }
}

describe('手动试算：拒绝不合法的输入', () => {
  it('型号未选时返回待输入，不触发估算', () => {
    expect(valuateManualQuote(makeInput({ name: '' }), model)).toEqual({
      status: 'incomplete',
      field: 'name',
    })
  })

  it('型号不在模型覆盖范围内时返回不支持，并指出是型号这一项', () => {
    expect(valuateManualQuote(makeInput({ name: 'Cactus Sword' }), model)).toEqual({
      status: 'unsupported',
      field: 'name',
    })
  })

  it('damage 或 accuracy 缺失、为 0 或负数时返回待输入，而不是算出一份垃圾结果', () => {
    for (const broken of [{ damage: null }, { damage: 0 }, { damage: -1 }, { accuracy: null }, { accuracy: 0 }]) {
      const result = valuateManualQuote(makeInput(broken), model)
      expect(result.status).toBe('incomplete')
    }

    expect(valuateManualQuote(makeInput({ damage: null }), model)).toEqual({
      status: 'incomplete',
      field: 'damage',
    })
    expect(valuateManualQuote(makeInput({ accuracy: 0 }), model)).toEqual({
      status: 'incomplete',
      field: 'accuracy',
    })
  })

  it('bonus 行填了一半（类型空或数值 < 1）时返回待输入，NaN 也不许穿到模型里', () => {
    expect(valuateManualQuote(makeInput({ bonuses: [{ type: '', value: 20 }] }), model)).toEqual({
      status: 'incomplete',
      field: 'bonus',
    })
    expect(valuateManualQuote(makeInput({ bonuses: [{ type: 'Quicken', value: 0 }] }), model)).toEqual({
      status: 'incomplete',
      field: 'bonus',
    })
    expect(valuateManualQuote(makeInput({ bonuses: [{ type: 'Quicken', value: Number.NaN }] }), model)).toEqual({
      status: 'incomplete',
      field: 'bonus',
    })
  })

  it('bonus 类型不在模型覆盖范围内时返回不支持', () => {
    expect(valuateManualQuote(makeInput({ bonuses: [{ type: 'Telekinesis', value: 20 }] }), model)).toEqual({
      status: 'unsupported',
      field: 'bonus',
    })
  })

  it('超过 2 条 bonus 判为非法输入：模型只吃前两条，多给的会被静默忽略并系统性低估', () => {
    const result = valuateManualQuote(
      makeInput({
        bonuses: [
          { type: 'Quicken', value: 20 },
          { type: 'Deadly', value: 30 },
          { type: 'Plunder', value: 10 },
        ],
      }),
      model,
    )
    expect(result).toEqual({ status: 'invalid', reason: 'too-many-bonuses' })
  })

  it('两条 bonus 类型相同判为非法输入：这种物品在游戏里不存在', () => {
    const result = valuateManualQuote(
      makeInput({
        bonuses: [
          { type: 'Quicken', value: 20 },
          { type: 'Quicken', value: 30 },
        ],
      }),
      model,
    )
    expect(result).toEqual({ status: 'invalid', reason: 'duplicate-bonus-types' })
  })
})

describe('手动试算：与表格同一套算法', () => {
  it('不给 bonus 时，TTK 就是本型号白板 TTK，降幅为 0', () => {
    const result = valuateManualQuote(makeInput({ bonuses: [] }), model)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return

    expect(result.valuation.ttk).toBe(result.valuation.ttkWhiteboard)
    expect(result.valuation.ttkReductionPct).toBe(0)
  })

  it('Axe 40.81 / 55.78 + Plunder 22 复现金标准里的那一行', () => {
    const result = valuateManualQuote(makeInput({ bonuses: [{ type: 'Plunder', value: 22 }] }), model)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return

    const expected = goldenFixture.results[0]!
    const { median, p25, p75, ttk, ttkWhiteboard, panelPct } = result.valuation
    expect(Math.abs(median - expected.median) / expected.median).toBeLessThan(1e-6)
    expect(Math.abs(p25 - expected.p25) / expected.p25).toBeLessThan(1e-6)
    expect(Math.abs(p75 - expected.p75) / expected.p75).toBeLessThan(1e-6)
    expect(Math.abs(ttk - expected.ttk)).toBeLessThan(1e-3)
    expect(Math.abs(ttkWhiteboard - expected.ttkBase)).toBeLessThan(1e-3)
    expect(Math.abs(panelPct - expected.pctl)).toBeLessThan(1e-4)
  })

  it('46 条真实挂单改走手动试算，结果与金标准逐条一致', () => {
    const weapons = (rawListingsFixture.listings as unknown as Listing[]).filter((l) => l.kind === 'Weapon')
    expect(weapons).toHaveLength(goldenFixture.count)

    const byId = new Map(weapons.map((weapon) => [weapon.id, weapon]))

    for (const expected of goldenFixture.results) {
      const listing = byId.get(expected.id)
      expect(listing, `missing listing #${expected.id}`).toBeDefined()

      const result = valuateManualQuote(
        {
          name: listing!.name,
          damage: listing!.stats.damage,
          accuracy: listing!.stats.accuracy,
          bonuses: listing!.bonuses,
        },
        model,
      )

      expect(result.status, `#${expected.id} ${expected.name} 未被手动试算接受`).toBe('ok')
      if (result.status !== 'ok') continue

      const { valuation } = result
      expect(Math.abs(valuation.median - expected.median) / expected.median, `#${expected.id} median`).toBeLessThan(1e-6)
      expect(Math.abs(valuation.p25 - expected.p25) / expected.p25, `#${expected.id} p25`).toBeLessThan(1e-6)
      expect(Math.abs(valuation.p75 - expected.p75) / expected.p75, `#${expected.id} p75`).toBeLessThan(1e-6)
      expect(Math.abs(valuation.ttk - expected.ttk), `#${expected.id} ttk`).toBeLessThan(1e-3)
      expect(Math.abs(valuation.panelPct - expected.pctl), `#${expected.id} pctl`).toBeLessThan(1e-4)
      expect(valuation.primaryTier, `#${expected.id} tier`).toBe(expected.tier)
    }
  })
})

describe('手动试算：下拉数据源', () => {
  it('型号与 bonus 名称来自模型资产本身，排序稳定且不重复', () => {
    const modelNames = listModelNames(model)
    const bonusNames = listBonusNames(model)

    expect(modelNames).toHaveLength(101)
    expect(bonusNames).toHaveLength(60)
    expect(new Set(modelNames).size).toBe(modelNames.length)
    expect(new Set(bonusNames).size).toBe(bonusNames.length)

    const sortedModels = [...modelNames].sort((a, b) => a.localeCompare(b, 'en'))
    const sortedBonuses = [...bonusNames].sort((a, b) => a.localeCompare(b, 'en'))
    expect(modelNames).toEqual(sortedModels)
    expect(bonusNames).toEqual(sortedBonuses)

    expect(modelNames).toContain('Axe')
    expect(bonusNames).toContain('Quicken')
  })

  it('下拉给的名字能被手动试算直接接受', () => {
    for (const name of listModelNames(model)) {
      expect(valuateManualQuote(makeInput({ name }), model).status).toBe('ok')
    }
  })
})
