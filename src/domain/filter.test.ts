import { describe, expect, it } from 'vitest'
import { emptyCriteria, matches } from './filter'
import type { FilterCriteria, Listing } from './types'

function listing(overrides: Partial<Listing> = {}): Listing {
  return {
    id: 596725,
    itemId: 8,
    uid: 22129088572,
    name: 'Axe',
    kind: 'Weapon',
    subType: 'Clubbing',
    slot: 'Primary',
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

/** 一个不筛任何东西的条件集；各用例只覆盖自己关心的维度。 */
const empty: FilterCriteria = {
  names: [],
  slots: [],
  rarities: [],
  bonusConditions: [],
  bonusSet: [],
  qualityMin: null,
  qualityMax: null,
}

function criteria(overrides: Partial<FilterCriteria>): FilterCriteria {
  return { ...empty, ...overrides }
}

describe('筛选：名称', () => {
  it('名称条件为空时放行', () => {
    expect(matches(listing(), empty)).toBe(true)
  })

  it('名称命中（精确匹配）时放行', () => {
    expect(matches(listing({ name: 'Axe' }), criteria({ names: ['Axe'] }))).toBe(true)
  })

  it('名称只是子串不算命中', () => {
    expect(matches(listing({ name: 'Axe' }), criteria({ names: ['Ax'] }))).toBe(false)
  })

  it('名称未命中时拒绝', () => {
    expect(matches(listing({ name: 'Axe' }), criteria({ names: ['Rifle'] }))).toBe(false)
  })

  it('多个名称之间是 OR', () => {
    expect(matches(listing({ name: 'Axe' }), criteria({ names: ['Rifle', 'Axe'] }))).toBe(true)
  })
})

describe('筛选：槽位', () => {
  it('槽位条件为空时放行', () => {
    expect(matches(listing({ slot: 'Melee' }), empty)).toBe(true)
  })

  it('命中任一已选槽位即放行', () => {
    expect(matches(listing({ slot: 'Melee' }), criteria({ slots: ['Primary', 'Melee'] }))).toBe(true)
  })

  it('槽位不在已选集合中则拒绝', () => {
    expect(matches(listing({ slot: 'Secondary' }), criteria({ slots: ['Primary', 'Melee'] }))).toBe(false)
  })

  it('槽位为 null 的条目不命中任何槽位', () => {
    expect(matches(listing({ slot: null }), criteria({ slots: ['Primary'] }))).toBe(false)
  })
})

describe('筛选：rarity', () => {
  it('rarity 条件为空时放行', () => {
    expect(matches(listing({ rarity: 'red' }), empty)).toBe(true)
  })

  it('rarity 命中已选值即放行', () => {
    expect(matches(listing({ rarity: 'red' }), criteria({ rarities: ['red'] }))).toBe(true)
  })

  it('多个 rarity 之间是 OR', () => {
    expect(matches(listing({ rarity: 'orange' }), criteria({ rarities: ['yellow', 'orange'] }))).toBe(true)
  })

  it('rarity 不在已选集合中则拒绝', () => {
    expect(matches(listing({ rarity: 'yellow' }), criteria({ rarities: ['orange', 'red'] }))).toBe(false)
  })

  it('rarity 为 null 的条目被「无」匹配', () => {
    expect(matches(listing({ rarity: null, bonuses: [] }), criteria({ rarities: [null] }))).toBe(true)
  })

  it('rarity 为 null 的条目不命中具体颜色', () => {
    expect(matches(listing({ rarity: null, bonuses: [] }), criteria({ rarities: ['yellow'] }))).toBe(false)
  })

  it('选了具体颜色时 rarity 为 null 的条目被拒绝', () => {
    expect(matches(listing({ rarity: null, bonuses: [] }), criteria({ rarities: ['yellow', 'red'] }))).toBe(false)
  })

  it('「无」与具体颜色同时选中时两者都命中', () => {
    const rarities: FilterCriteria['rarities'] = ['yellow', null]
    expect(matches(listing({ rarity: 'yellow' }), criteria({ rarities }))).toBe(true)
    expect(matches(listing({ rarity: null, bonuses: [] }), criteria({ rarities }))).toBe(true)
    expect(matches(listing({ rarity: 'red' }), criteria({ rarities }))).toBe(false)
  })
})

describe('筛选：quality 区间', () => {
  it('两端都留空时放行', () => {
    expect(matches(listing({ quality: 42 }), empty)).toBe(true)
  })

  it('只填下限时按 ≥ 判定', () => {
    expect(matches(listing({ quality: 120 }), criteria({ qualityMin: 100 }))).toBe(true)
    expect(matches(listing({ quality: 80 }), criteria({ qualityMin: 100 }))).toBe(false)
  })

  it('只填上限时按 ≤ 判定', () => {
    expect(matches(listing({ quality: 90 }), criteria({ qualityMax: 100 }))).toBe(true)
    expect(matches(listing({ quality: 120 }), criteria({ qualityMax: 100 }))).toBe(false)
  })

  it('两端都填时是闭区间', () => {
    const range = criteria({ qualityMin: 120.5, qualityMax: 150 })
    expect(matches(listing({ quality: 120.5 }), range)).toBe(true)
    expect(matches(listing({ quality: 150 }), range)).toBe(true)
    expect(matches(listing({ quality: 135 }), range)).toBe(true)
    expect(matches(listing({ quality: 120.49 }), range)).toBe(false)
    expect(matches(listing({ quality: 150.01 }), range)).toBe(false)
  })

  it('quality 超过 100 的值正常参与筛选', () => {
    expect(matches(listing({ quality: 150 }), criteria({ qualityMin: 100.01 }))).toBe(true)
    expect(matches(listing({ quality: 299.57 }), criteria({ qualityMin: 100.01 }))).toBe(true)
    expect(matches(listing({ quality: 100 }), criteria({ qualityMin: 100.01 }))).toBe(false)
  })
})

describe('筛选：bonus 条件', () => {
  /** 双 bonus 物品：两条类型不同，这是游戏规则。 */
  const dual = listing({
    bonuses: [
      { type: 'Quicken', value: 63 },
      { type: 'Blood Lust', value: 12 },
    ],
  })

  it('单行条件命中双 bonus 物品的其中一条即通过', () => {
    expect(matches(dual, criteria({ bonusConditions: [{ type: 'Quicken', min: 50, max: null }] }))).toBe(true)
    expect(matches(dual, criteria({ bonusConditions: [{ type: 'Quicken', min: 70, max: null }] }))).toBe(false)
    expect(matches(dual, criteria({ bonusConditions: [{ type: 'Plunder', min: null, max: null }] }))).toBe(false)
  })

  it('两行条件要求各有一条匹配', () => {
    const both = criteria({
      bonusConditions: [
        { type: 'Quicken', min: 50, max: null },
        { type: 'Blood Lust', min: null, max: null },
      ],
    })
    expect(matches(dual, both)).toBe(true)

    const missing = criteria({
      bonusConditions: [
        { type: 'Quicken', min: 50, max: null },
        { type: 'Plunder', min: null, max: null },
      ],
    })
    expect(matches(dual, missing)).toBe(false)
  })

  it('两行不同类型不会争抢同一条 bonus：只有一条 bonus 时两行条件不通过', () => {
    const single = listing({ bonuses: [{ type: 'Quicken', value: 63 }] })
    const twoRows = criteria({
      bonusConditions: [
        { type: 'Quicken', min: null, max: null },
        { type: 'Blood Lust', min: null, max: null },
      ],
    })
    expect(matches(single, twoRows)).toBe(false)
  })

  it('数值区间两端可留空：只约束一侧', () => {
    const quicken = criteria({ bonusConditions: [{ type: 'Quicken', min: null, max: null }] })
    expect(matches(dual, quicken)).toBe(true)

    const atLeast = criteria({ bonusConditions: [{ type: 'Quicken', min: 63, max: null }] })
    expect(matches(dual, atLeast)).toBe(true)

    const atMost = criteria({ bonusConditions: [{ type: 'Quicken', min: null, max: 63 }] })
    expect(matches(dual, atMost)).toBe(true)

    const closed = criteria({ bonusConditions: [{ type: 'Quicken', min: 50, max: 60 }] })
    expect(matches(dual, closed)).toBe(false)
  })

  it('type 为空的条件行视为未填，不参与判定', () => {
    const blankRow = criteria({
      bonusConditions: [{ type: '', min: 100, max: null }],
    })
    const noBonuses = listing({ bonuses: [] })
    expect(matches(noBonuses, blankRow)).toBe(true)
    expect(matches(dual, blankRow)).toBe(true)

    // 空行与已填行共存时，只有已填行生效。
    const mixed = criteria({
      bonusConditions: [
        { type: '', min: null, max: null },
        { type: 'Plunder', min: null, max: null },
      ],
    })
    expect(matches(dual, mixed)).toBe(false)
  })
})

describe('筛选：bonus 集合条件', () => {
  const dual = listing({
    bonuses: [
      { type: 'Quicken', value: 63 },
      { type: 'Blood Lust', value: 12 },
    ],
  })

  it('集合为空时放行', () => {
    expect(matches(listing({ bonuses: [] }), criteria({ bonusSet: [] }))).toBe(true)
  })

  it('命中集合中任意一个类型即通过', () => {
    expect(matches(dual, criteria({ bonusSet: ['Quicken', 'Plunder'] }))).toBe(true)
    expect(matches(dual, criteria({ bonusSet: ['Blood Lust'] }))).toBe(true)
  })

  it('一条都不命中则拒绝', () => {
    expect(matches(dual, criteria({ bonusSet: ['Plunder', 'Stun'] }))).toBe(false)
    expect(matches(listing({ bonuses: [] }), criteria({ bonusSet: ['Quicken'] }))).toBe(false)
  })

  it('集合条件不约束数值：只要类型在集合里就通过', () => {
    expect(matches(listing({ bonuses: [{ type: 'Quicken', value: 1 }] }), criteria({ bonusSet: ['Quicken'] }))).toBe(true)
  })

  it('与精确条件之间是 AND', () => {
    const setOnly = criteria({ bonusSet: ['Blood Lust'] })
    const both = criteria({
      bonusSet: ['Blood Lust'],
      bonusConditions: [{ type: 'Quicken', min: 50, max: null }],
    })
    expect(matches(dual, setOnly)).toBe(true)
    expect(matches(dual, both)).toBe(true)

    // 精确条件不满足时，集合命中也不能放行。
    const strict = criteria({
      bonusSet: ['Blood Lust'],
      bonusConditions: [{ type: 'Quicken', min: 90, max: null }],
    })
    expect(matches(dual, strict)).toBe(false)

    // 集合不满足时，精确条件命中也不能放行。
    const outsideSet = criteria({
      bonusSet: ['Plunder'],
      bonusConditions: [{ type: 'Quicken', min: 50, max: null }],
    })
    expect(matches(dual, outsideSet)).toBe(false)
  })
})

describe('筛选：维度之间 AND', () => {
  it('名称与槽位都命中才放行', () => {
    const axe = listing({ name: 'Axe', slot: 'Primary' })
    expect(matches(axe, criteria({ names: ['Axe'], slots: ['Primary'] }))).toBe(true)
    expect(matches(axe, criteria({ names: ['Axe'], slots: ['Melee'] }))).toBe(false)
    expect(matches(axe, criteria({ names: ['Rifle'], slots: ['Primary'] }))).toBe(false)
  })

  it('rarity 与名称 / 槽位 / quality 之间也是 AND', () => {
    const axe = listing({ name: 'Axe', slot: 'Melee', rarity: 'red', quality: 180 })
    const all = criteria({
      names: ['Axe'],
      slots: ['Melee'],
      rarities: ['red'],
      qualityMin: 150,
    })
    expect(matches(axe, all)).toBe(true)
    expect(matches(axe, { ...all, rarities: [null] })).toBe(false)
    expect(matches(axe, { ...all, qualityMin: 200 })).toBe(false)
    expect(matches(axe, { ...all, slots: ['Primary'] })).toBe(false)
  })

  it('quality 与名称 / rarity 之间也是 AND', () => {
    const rifle = listing({ name: 'Rifle', rarity: 'orange', quality: 99 })
    expect(matches(rifle, criteria({ names: ['Rifle'], rarities: ['orange'], qualityMin: 100.01 }))).toBe(false)
    expect(matches(rifle, criteria({ names: ['Rifle'], rarities: ['orange'], qualityMax: 100 }))).toBe(true)
  })
})

describe('空筛选条件', () => {
  it('没有任何维度生效时，所有条目都通过', () => {
    expect(matches(listing(), emptyCriteria())).toBe(true)
    expect(matches(listing({ rarity: null, bonuses: [] }), emptyCriteria())).toBe(true)
  })

  it('每次返回独立的数组引用，避免两个类别的状态共享可变数组', () => {
    const first = emptyCriteria()
    const second = emptyCriteria()
    first.names.push('Axe')
    first.rarities.push('red')
    first.bonusConditions.push({ type: 'Quicken', min: null, max: null })
    expect(second.names).toEqual([])
    expect(second.rarities).toEqual([])
    expect(second.bonusConditions).toEqual([])
  })
})
