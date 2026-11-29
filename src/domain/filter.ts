// 筛选语义：维度之间 AND、维度内多选 OR。纯函数，无 I/O。
import type { BonusCondition, FilterCriteria, Listing } from './types'

/** 空筛选条件：每个维度都不生效。每次调用返回独立数组，供不同类别各自持有。 */
export function emptyCriteria(): FilterCriteria {
  return {
    names: [],
    slots: [],
    rarities: [],
    bonusConditions: [],
    bonusSet: [],
    qualityMin: null,
    qualityMax: null,
  }
}

/** 数值落在 [min, max]，null 端视为无界。 */
function inRange(value: number, min: number | null, max: number | null): boolean {
  if (min !== null && value < min) return false
  if (max !== null && value > max) return false
  return true
}

/**
 * 单行 bonus 条件是否命中：物品的 bonuses 中「存在一条」类型相同且数值在区间内，
 * 与它在数组中的位置无关。数值用 bonus.value（官方字段），不是 bonus.id。
 */
function bonusConditionMatches(listing: Listing, condition: BonusCondition): boolean {
  return listing.bonuses.some(
    (bonus) => bonus.type === condition.type && inRange(bonus.value, condition.min, condition.max),
  )
}

/**
 * 判定一个条目是否通过筛选。
 *
 * 维度之间 AND、维度内多选 OR；每个维度的条件为空即通过。
 */
export function matches(listing: Listing, criteria: FilterCriteria): boolean {
  // 名称：精确匹配，多选之间 OR。
  if (criteria.names.length > 0 && !criteria.names.includes(listing.name)) return false

  // 槽位：多选之间 OR；槽位未知（null）的条目不命中任何槽位。
  if (criteria.slots.length > 0 && (listing.slot === null || !criteria.slots.includes(listing.slot))) return false

  // rarity：多选之间 OR；null 是合法选项，匹配没有 bonus 的条目。
  if (criteria.rarities.length > 0 && !criteria.rarities.includes(listing.rarity)) return false

  // bonus 条件：行间 AND。同一物品的两条 bonus 类型必然不同，所以每行各自做一次
  // 「存在一条匹配」的判定即可，不需要排列或去重匹配。
  // type 为空的行是用户刚点「+ bonus 条件」还没选类型的中间态，视为未填、不参与判定。
  for (const condition of criteria.bonusConditions) {
    if (!condition.type) continue
    if (!bonusConditionMatches(listing, condition)) return false
  }

  // bonus 集合：命中任一即通过；与 bonus 条件之间 AND。
  if (criteria.bonusSet.length > 0 && !listing.bonuses.some((bonus) => criteria.bonusSet.includes(bonus.type)))
    return false

  // quality：闭区间，null 端视为无界。
  if (criteria.qualityMin !== null && listing.quality < criteria.qualityMin) return false
  if (criteria.qualityMax !== null && listing.quality > criteria.qualityMax) return false

  return true
}
