import type { Listing } from './types'

/**
 * 名称候选池：来自该类别的全部条目（含已结束），去重后按字母序。
 * 不按「未结束」筛，否则条目到期后已选名称会从下拉消失、无法取消。
 */
export function candidateNames(listings: Listing[]): string[] {
  return [...new Set(listings.map((listing) => listing.name))].sort((a, b) => a.localeCompare(b))
}

/** bonus 类型候选池：同上，来自全部条目中真实出现过的类型，避免构造必然筛空的条件。 */
export function candidateBonusTypes(listings: Listing[]): string[] {
  const types = listings.flatMap((listing) => listing.bonuses.map((bonus) => bonus.type))
  return [...new Set(types)].sort((a, b) => a.localeCompare(b))
}
