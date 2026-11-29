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

describe('筛选：维度之间 AND', () => {
  it('名称与槽位都命中才放行', () => {
    const axe = listing({ name: 'Axe', slot: 'Primary' })
    expect(matches(axe, criteria({ names: ['Axe'], slots: ['Primary'] }))).toBe(true)
    expect(matches(axe, criteria({ names: ['Axe'], slots: ['Melee'] }))).toBe(false)
    expect(matches(axe, criteria({ names: ['Rifle'], slots: ['Primary'] }))).toBe(false)
  })
})
