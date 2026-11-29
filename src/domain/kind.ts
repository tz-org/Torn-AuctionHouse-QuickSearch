// 类别分流：武器页与护甲页只看到各自类别的条目。
import type { Kind, Listing } from './types'

/** 保留指定类别的条目，顺序不变；非装备条目在归一化阶段已被过滤。 */
export function listingsOfKind(listings: Listing[], kind: Kind): Listing[] {
  return listings.filter((listing) => listing.kind === kind)
}
