// 跳转与排序的纯函数：升序下标 → start 偏移、页码、游戏 URL。
import type { Kind, Listing } from './types'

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

/** 已结束：结束时刻不晚于当前时刻。用真实时钟判定，不由快照时刻推导。 */
export function isExpired(listing: Listing, now: number): boolean {
  return listing.endTime <= now
}

/** 游戏内拍卖行分页地址：武器页 weapons、护甲页 armor。 */
export function amarketUrl(kind: Kind, startOffset: number): string {
  const itemtab = kind === 'Armor' ? 'armor' : 'weapons'
  return `https://www.torn.com/amarket.php#itemtab=${itemtab}&start=${Math.max(0, Math.floor(startOffset))}`
}

export interface JumpTarget {
  /** 游戏内页码，从 1 起，用于「第 N 页」提示。 */
  page: number
  /** 游戏内 start 偏移，从 0 起。 */
  startOffset: number
  url: string
}

/**
 * 每条未结束条目的跳转目标。
 *
 * 偏移只在「同类型、排除已结束、按结束时间升序」的列表里数；已结束条目
 * 不出现在结果里（即没有可跳转目标），即使界面上正显示它们。
 */
export function jumpTargetsOf(listings: Listing[], now: number): Map<number, JumpTarget> {
  const targets = new Map<number, JumpTarget>()
  for (const kind of ['Weapon', 'Armor'] as const) {
    const eligible = sortByEndTime(listings.filter((listing) => listing.kind === kind && !isExpired(listing, now)))
    eligible.forEach((listing, index) => {
      const startOffset = startOffsetOf(index)
      targets.set(listing.id, { page: pageOf(index), startOffset, url: amarketUrl(kind, startOffset) })
    })
  }
  return targets
}
