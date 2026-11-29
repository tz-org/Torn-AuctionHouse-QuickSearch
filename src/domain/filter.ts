// 筛选语义：维度之间 AND、维度内多选 OR。纯函数，无 I/O。
import type { FilterCriteria, Listing } from './types'

/**
 * 判定一个条目是否通过筛选。
 *
 * 维度之间 AND、维度内多选 OR；bonus 条件与 bonus 集合的语义由 ticket #7 补上，
 * 条件为空即通过。
 */
export function matches(listing: Listing, criteria: FilterCriteria): boolean {
  // 名称：精确匹配，多选之间 OR。
  if (criteria.names.length > 0 && !criteria.names.includes(listing.name)) return false

  // 槽位：多选之间 OR；槽位未知（null）的条目不命中任何槽位。
  if (criteria.slots.length > 0 && (listing.slot === null || !criteria.slots.includes(listing.slot))) return false

  // rarity：多选之间 OR；null 是合法选项，匹配没有 bonus 的条目。
  if (criteria.rarities.length > 0 && !criteria.rarities.includes(listing.rarity)) return false

  // quality：闭区间，null 端视为无界。
  if (criteria.qualityMin !== null && listing.quality < criteria.qualityMin) return false
  if (criteria.qualityMax !== null && listing.quality > criteria.qualityMax) return false

  return true
}
