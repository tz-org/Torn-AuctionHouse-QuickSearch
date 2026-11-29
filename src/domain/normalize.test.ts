import { describe, expect, it } from 'vitest'
import { normalizeListing, normalizeListings, type RawListing } from './normalize'

/** 一条字段齐全的原始条目；各用例只改动自己关心的那部分。 */
function raw(overrides: Partial<RawListing> = {}, itemOverrides: Record<string, unknown> = {}): RawListing {
  return {
    id: 596725,
    seller: { id: 4492509, name: 'PrimeLucifer' },
    buyer: { id: 1821105, name: 'pawl' },
    timestamp: 1795939123,
    price: 126000002,
    bids: 8,
    item: {
      id: 8,
      name: 'Axe',
      type: 'Weapon',
      sub_type: 'Clubbing',
      uid: 22129088572,
      stats: { damage: 40.81, accuracy: 55.78, armor: null, quality: 105.92 },
      bonuses: [{ id: 1, title: 'Plunder', description: '22% increased money mugged on final hit', value: 22 }],
      rarity: 'yellow',
      ...itemOverrides,
    },
    ...overrides,
  }
}

describe('标准化：装备过滤', () => {
  it('按 item.type 过滤掉 Clothing 与 Collectible', () => {
    const clothing = raw({ id: 1 }, { type: 'Clothing', stats: undefined, bonuses: undefined, rarity: undefined })
    const collectible = raw({ id: 2 }, { type: 'Collectible', stats: undefined, bonuses: undefined, rarity: undefined })
    const weapon = raw({ id: 3 })
    const armor = raw({ id: 4 }, { type: 'Armor', stats: { damage: null, accuracy: null, armor: 88.1, quality: 88.1 }, rarity: null, bonuses: [] })

    expect(normalizeListings([clothing, collectible, weapon, armor]).map((l) => l.id)).toEqual([3, 4])
    expect(normalizeListing(clothing)).toBeNull()
    expect(normalizeListing(collectible)).toBeNull()
  })

  it.each(['stats', 'bonuses', 'rarity'])('缺 %s 键的装备不进快照', (key) => {
    const listing = raw()
    delete (listing.item as unknown as Record<string, unknown>)[key]
    expect(normalizeListing(listing)).toBeNull()
  })
})

describe('标准化：字段归一', () => {
  it('rarity 为 null 是合法取值', () => {
    const listing = normalizeListing(raw({}, { rarity: null, bonuses: [] }))
    expect(listing?.rarity).toBeNull()
    expect(listing?.bonuses).toEqual([])
  })

  it('双 bonus 全部保留，顺序不变', () => {
    const listing = normalizeListing(
      raw({}, {
        rarity: 'orange',
        bonuses: [
          { id: 1, title: 'Quicken', description: 'a', value: 63 },
          { id: 2, title: 'Blood Lust', description: 'b', value: 12 },
        ],
      }),
    )
    expect(listing?.bonuses).toEqual([
      { type: 'Quicken', value: 63 },
      { type: 'Blood Lust', value: 12 },
    ])
    expect(listing?.rarity).toBe('orange')
  })

  it('quality 超过 100 原样保留', () => {
    const listing = normalizeListing(raw({}, { stats: { damage: 1, accuracy: 1, armor: null, quality: 299.57 } }))
    expect(listing?.quality).toBe(299.57)
  })

  it('price 超过 int32 原样保留，不截断', () => {
    const listing = normalizeListing(raw({ price: 5_450_000_001 }))
    expect(listing?.price).toBe(5_450_000_001)
  })

  it('buyer 为 {id:0,name:null} 时归一为 null', () => {
    const listing = normalizeListing(raw({ buyer: { id: 0, name: null as unknown as string } }))
    expect(listing?.buyer).toBeNull()
  })

  it('buyer 有实际出价人时保留', () => {
    const listing = normalizeListing(raw())
    expect(listing?.buyer).toEqual({ id: 1821105, name: 'pawl' })
  })

  it('映射条目主体字段', () => {
    const listing = normalizeListing(raw())
    expect(listing).toEqual({
      id: 596725,
      itemId: 8,
      uid: 22129088572,
      name: 'Axe',
      kind: 'Weapon',
      subType: 'Clubbing',
      slot: null,
      rarity: 'yellow',
      bonuses: [{ type: 'Plunder', value: 22 }],
      quality: 105.92,
      stats: { damage: 40.81, accuracy: 55.78, armor: null },
      price: 126000002,
      bids: 8,
      seller: { id: 4492509, name: 'PrimeLucifer' },
      buyer: { id: 1821105, name: 'pawl' },
      endTime: 1795939123,
    })
  })
})
