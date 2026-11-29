// 物品目录：静态的物品类型清单，提供武器槽位归属。纯数据 + 纯函数，无 I/O。
import type { Listing, SlotCategory } from './types'

export interface CatalogEntry {
  itemId: number
  name: string
  subType: string | null
  /** 护甲不是武器，槽位恒为 null。 */
  slot: SlotCategory | null
}

/** itemId → 目录条目。用 Map 是为了 O(1) join。 */
export type Catalog = Map<number, CatalogEntry>

export function toCatalog(entries: Iterable<CatalogEntry>): Catalog {
  const catalog: Catalog = new Map()
  for (const entry of entries) catalog.set(entry.itemId, entry)
  return catalog
}

/**
 * 按 itemId 把目录里的槽位 join 到快照条目上。
 * 目录未命中时保持 null——槽位只能来自官方目录，不能由伤害类型（subType）推导。
 */
export function applyCatalog(listings: Listing[], catalog: Catalog): Listing[] {
  return listings.map((listing) => {
    const entry = catalog.get(listing.itemId)
    if (!entry || entry.slot === listing.slot) return listing
    return { ...listing, slot: entry.slot }
  })
}
