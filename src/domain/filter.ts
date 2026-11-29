// 筛选语义：维度之间 AND、维度内多选 OR。纯函数，无 I/O。
import type { FilterCriteria, Listing } from './types'

/**
 * 判定一个条目是否通过筛选。
 *
 * 本 ticket 只实现 names 与 slots 两个维度；rarity / bonus 条件 / bonus 集合 /
 * quality 区间留作占位（条件为空即通过），语义由 ticket #6 / #7 补上。
 */
export function matches(listing: Listing, criteria: FilterCriteria): boolean {
  // 名称：精确匹配，多选之间 OR。
  if (criteria.names.length > 0 && !criteria.names.includes(listing.name)) return false

  // 槽位：多选之间 OR；槽位未知（null）的条目不命中任何槽位。
  if (criteria.slots.length > 0 && (listing.slot === null || !criteria.slots.includes(listing.slot))) return false

  return true
}
