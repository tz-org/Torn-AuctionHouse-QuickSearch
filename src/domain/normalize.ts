// 原始响应 → 领域条目。纯函数，只做边界校验与字段改名。
import type { CombatStats, Kind, Listing, Rarity } from './types'

/** 列表响应里的 bonus：title 是类型名，value 是数值。 */
export interface RawBonus {
  id?: number
  title: string
  description?: string
  value: number
}

/** ItemMarketListingItemDetails 的字段在本模块里只取用得到的部分。 */
export interface RawItem {
  id: number
  name: string
  type: string
  sub_type?: string | null
  uid?: number
  stats?: {
    damage?: number | null
    accuracy?: number | null
    armor?: number | null
    quality?: number
  }
  bonuses?: RawBonus[]
  rarity?: Rarity
}

/** AuctionHouseListing 的原始形态。 */
export interface RawListing {
  id: number
  seller?: { id: number; name: string | null } | null
  buyer?: { id: number; name: string | null } | null
  timestamp: number
  price: number
  bids: number
  item: RawItem
}

const RARITIES = new Set<string>(['yellow', 'orange', 'red'])

function normalizeRarity(value: unknown): Rarity {
  return typeof value === 'string' && RARITIES.has(value) ? (value as Rarity) : null
}

/** 缺键与 null 是两种事实：缺键说明不是装备，null 说明没有 bonus。 */
function hasKey(object: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(object, key)
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function normalizePlayer(player: RawListing['seller']): { id: number; name: string } | null {
  if (!player || typeof player.id !== 'number' || player.id <= 0) return null
  return { id: player.id, name: player.name ?? '' }
}

/**
 * 单条归一。返回 null 表示这条不该进快照：
 * - 非装备（Clothing / Collectible 等没有 stats / bonuses / rarity 键）
 * - 缺 stats / bonuses / rarity 任一键
 * - 缺卖家或 quality 不是有限数（防御性边界检查）
 */
export function normalizeListing(raw: RawListing): Listing | null {
  const item = raw?.item
  if (!item) return null
  if (item.type !== 'Weapon' && item.type !== 'Armor') return null
  if (!hasKey(item, 'stats') || !hasKey(item, 'bonuses') || !hasKey(item, 'rarity')) return null

  const stats = item.stats
  if (!stats || !Array.isArray(item.bonuses)) return null

  const quality = numberOrNull(stats.quality)
  if (quality === null) return null

  const seller = normalizePlayer(raw.seller)
  if (!seller) return null

  const combat: CombatStats = {
    damage: numberOrNull(stats.damage),
    accuracy: numberOrNull(stats.accuracy),
    armor: numberOrNull(stats.armor),
  }

  const kind: Kind = item.type

  return {
    id: raw.id,
    itemId: item.id,
    uid: item.uid ?? 0,
    name: item.name,
    kind,
    subType: item.sub_type ?? null,
    // 槽位来自物品目录 join，ticket #5 之前恒为 null。
    slot: null,
    rarity: normalizeRarity(item.rarity),
    bonuses: item.bonuses.map((bonus) => ({ type: bonus.title, value: bonus.value })),
    quality,
    stats: combat,
    price: raw.price,
    bids: raw.bids,
    seller,
    buyer: normalizePlayer(raw.buyer),
    endTime: raw.timestamp,
  }
}

export function normalizeListings(raws: RawListing[]): Listing[] {
  const listings: Listing[] = []
  for (const raw of raws) {
    const listing = normalizeListing(raw)
    if (listing) listings.push(listing)
  }
  return listings
}
