// 跳转与排序的纯函数。游戏内 URL 的拼装留给 ticket #4。
import type { Listing } from './types'

/** 游戏内页码：每页 10 条，从 1 起。 */
export function pageOf(eligibleIndex: number): number {
  return Math.floor(Math.max(0, eligibleIndex) / 10) + 1
}

/** 游戏内 start 偏移：每页 10 条，从 0 起。 */
export function startOffsetOf(eligibleIndex: number): number {
  return Math.floor(Math.max(0, eligibleIndex) / 10) * 10
}

/** 结束时间升序；同刻按 id 升序，保证顺序稳定、可复现。 */
export function sortByEndTime(listings: Listing[]): Listing[] {
  return [...listings].sort((a, b) => a.endTime - b.endTime || a.id - b.id)
}
