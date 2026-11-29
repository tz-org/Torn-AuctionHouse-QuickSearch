import { describe, expect, it } from 'vitest'
import { candidateBonusTypes, candidateNames } from './candidates'
import type { Listing } from './types'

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

/** 已结束只是 endTime 早于当前时刻；候选池不关心它，仍应保留这些值。 */
const NOW = 1_795_939_123
const expired = listing({ id: 1, name: 'Old Axe', endTime: NOW - 1, bonuses: [{ type: 'Quicken', value: 10 }] })
const live = listing({ id: 2, name: 'New Axe', endTime: NOW + 1, bonuses: [{ type: 'Blood Lust', value: 10 }] })

describe('筛选候选池：来自该类别的全部条目（含已结束）', () => {
  it('已结束条目的名称仍在候选里', () => {
    expect(candidateNames([expired, live])).toEqual(['New Axe', 'Old Axe'])
  })

  it('已结束条目的 bonus 类型仍在候选里', () => {
    expect(candidateBonusTypes([expired, live])).toEqual(['Blood Lust', 'Quicken'])
  })

  it('同名与同类型去重后按字母序', () => {
    const duplicate = listing({ id: 3, name: 'New Axe', bonuses: [{ type: 'Quicken', value: 3 }] })
    expect(candidateNames([live, duplicate, expired])).toEqual(['New Axe', 'Old Axe'])
    expect(candidateBonusTypes([live, duplicate, expired])).toEqual(['Blood Lust', 'Quicken'])
  })
})
