// 领域类型：与 spec 的「数据契约」逐字对应，纯类型、无依赖。
export type Rarity = 'yellow' | 'orange' | 'red' | null
export type RarityFilter = 'yellow' | 'orange' | 'red' | 'none'
export type SlotCategory = 'Primary' | 'Secondary' | 'Melee' | 'Temporary'
export type Kind = 'Weapon' | 'Armor'
export type CombatStat = 'damage' | 'accuracy' | 'armor'

export interface Bonus {
  type: string
  value: number
}

export interface PlayerRef {
  id: number
  name: string
}

export interface CombatStats {
  damage: number | null
  accuracy: number | null
  armor: number | null
}

export interface Listing {
  id: number
  itemId: number
  uid: number
  name: string
  kind: Kind
  subType: string | null
  slot: SlotCategory | null
  rarity: Rarity
  bonuses: Bonus[]
  quality: number
  stats: CombatStats
  price: number
  bids: number
  seller: PlayerRef
  /** 当前最高出价人；无人出价时为 null。 */
  buyer: PlayerRef | null
  endTime: number
}

export interface BonusCondition {
  type: string
  min: number | null
  max: number | null
}

export interface FilterCriteria {
  names: string[]
  slots: SlotCategory[]
  rarities: Array<Rarity>
  /** 0–2 行，行间 AND。 */
  bonusConditions: BonusCondition[]
  /** 命中任一，与 bonusConditions 之间是 AND。 */
  bonusSet: string[]
  qualityMin: number | null
  qualityMax: number | null
}

export interface Snapshot {
  listings: Listing[]
  /** unix 秒，来自 auctionhouse_timestamp。 */
  generatedAt: number
}
