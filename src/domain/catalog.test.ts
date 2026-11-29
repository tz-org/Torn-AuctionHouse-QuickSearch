import { describe, expect, it } from 'vitest'
import { applyCatalog, toCatalog, type CatalogEntry } from './catalog'
import type { Listing } from './types'

function listing(overrides: Partial<Listing> = {}): Listing {
  return {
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
    ...overrides,
  }
}

function entry(overrides: Partial<CatalogEntry> = {}): CatalogEntry {
  return { itemId: 8, name: 'Axe', subType: 'Clubbing', slot: 'Primary', ...overrides }
}

describe('物品目录 join', () => {
  it('目录命中时用目录里的槽位', () => {
    const joined = applyCatalog([listing({ itemId: 8 })], toCatalog([entry({ itemId: 8, slot: 'Melee' })]))
    expect(joined[0].slot).toBe('Melee')
  })

  it('目录没有这个 itemId 时槽位保持 null', () => {
    const joined = applyCatalog([listing({ itemId: 999 })], toCatalog([entry({ itemId: 8 })]))
    expect(joined[0].slot).toBeNull()
  })

  it('不凭 subType 推导槽位', () => {
    const joined = applyCatalog([listing({ itemId: 999, subType: 'Clubbing' })], toCatalog([]))
    expect(joined[0].slot).toBeNull()
  })

  it('join 不改动原条目，也不丢其他字段', () => {
    const original = listing({ itemId: 8 })
    const [joined] = applyCatalog([original], toCatalog([entry({ itemId: 8, slot: 'Secondary' })]))
    expect(original.slot).toBeNull()
    expect(joined).not.toBe(original)
    expect(joined.name).toBe(original.name)
    expect(joined.endTime).toBe(original.endTime)
  })

  it.each(['Primary', 'Secondary', 'Melee', 'Temporary'] as const)('四值映射：%s', (slot) => {
    const joined = applyCatalog([listing({ itemId: 8 })], toCatalog([entry({ itemId: 8, slot })]))
    expect(joined[0].slot).toBe(slot)
  })

  it('护甲目录条目槽位恒为 null', () => {
    const armorEntry = entry({ itemId: 153, name: 'Riot Body', subType: null, slot: null })
    const armor = listing({ itemId: 153, name: 'Riot Body', kind: 'Armor', subType: null })
    const joined = applyCatalog([armor], toCatalog([armorEntry]))
    expect(joined[0].slot).toBeNull()
  })
})
