import { describe, expect, it } from 'vitest'
import { listingsOfKind } from './kind'
import type { Kind, Listing } from './types'

function listing(id: number, kind: Kind): Listing {
  return {
    id,
    itemId: 1,
    uid: id,
    name: 'Item',
    kind,
    subType: null,
    slot: null,
    rarity: null,
    bonuses: [],
    quality: 100,
    stats: { damage: null, accuracy: null, armor: null },
    price: 0,
    bids: 0,
    seller: { id: 1, name: 'seller' },
    buyer: null,
    endTime: 1000,
  }
}

describe('按类别分流条目', () => {
  it('武器页只保留 Weapon，护甲条目不出现', () => {
    const listings = [listing(1, 'Weapon'), listing(2, 'Armor'), listing(3, 'Weapon')]
    expect(listingsOfKind(listings, 'Weapon').map((l) => l.id)).toEqual([1, 3])
  })

  it('护甲页只保留 Armor', () => {
    const listings = [listing(1, 'Weapon'), listing(2, 'Armor'), listing(3, 'Armor')]
    expect(listingsOfKind(listings, 'Armor').map((l) => l.id)).toEqual([2, 3])
  })

  it('保持原有顺序', () => {
    const listings = [listing(5, 'Armor'), listing(2, 'Armor'), listing(9, 'Armor')]
    expect(listingsOfKind(listings, 'Armor').map((l) => l.id)).toEqual([5, 2, 9])
  })

  it('没有匹配时返回空数组', () => {
    expect(listingsOfKind([listing(1, 'Weapon')], 'Armor')).toEqual([])
    expect(listingsOfKind([], 'Armor')).toEqual([])
  })

  it('不修改入参', () => {
    const listings = [listing(1, 'Weapon'), listing(2, 'Armor')]
    listingsOfKind(listings, 'Armor')
    expect(listings.map((l) => l.kind)).toEqual(['Weapon', 'Armor'])
  })
})
