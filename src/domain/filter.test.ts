import { describe, expect, it } from 'vitest'
import { matches } from './filter'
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
