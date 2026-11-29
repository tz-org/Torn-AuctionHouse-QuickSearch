import { describe, expect, it } from 'vitest'
import {
  AGE_AT_LOAD,
  BONUS_TYPES_BY_KIND,
  ITEM_NAMES_BY_KIND,
  LISTINGS,
  SESSION_ANCHOR,
  SNAPSHOT_AT,
  SOURCE,
} from './fixture'

describe('原型 fixture', () => {
  it('约 60 条，来自一份真实全量快照', () => {
    expect(LISTINGS.length).toBeGreaterThanOrEqual(55)
    expect(LISTINGS.length).toBeLessThanOrEqual(65)
    expect(SOURCE.uniqueInSnapshot).toBeGreaterThan(600)
    expect(SOURCE.snapshotAt).toBeGreaterThan(1_700_000_000)
  })

  it('覆盖 bonus 的三种数量', () => {
    const counts = new Set(LISTINGS.map((l) => l.bonuses.length))
    expect(counts.has(0)).toBe(true)
    expect(counts.has(1)).toBe(true)
    expect(counts.has(2)).toBe(true)
  })

  it('覆盖 rarity 的全部取值，含 null', () => {
    const rarities = new Set(LISTINGS.map((l) => l.rarity))
    for (const r of ['yellow', 'orange', 'red', null]) expect(rarities.has(r as never)).toBe(true)
  })

  it('覆盖 quality 超过 100% 与接近 300% 的极值', () => {
    expect(LISTINGS.some((l) => (l.quality ?? 0) > 100)).toBe(true)
    expect(LISTINGS.some((l) => (l.quality ?? 0) > 290)).toBe(true)
  })

  it('覆盖 price 超过 int32 与无出价', () => {
    expect(LISTINGS.some((l) => l.price > 2 ** 31 - 1)).toBe(true)
    expect(LISTINGS.some((l) => l.price === 0)).toBe(true)
  })

  it('至少 3 条已结束，且武器与护甲都有', () => {
    const expired = LISTINGS.filter((l) => l.endTime <= SNAPSHOT_AT)
    expect(expired.length).toBeGreaterThanOrEqual(3)
    expect(new Set(expired.map((l) => l.kind)).size).toBe(2)
  })

  it('保留抓取时的真实数据年龄，快照时刻早于本次加载', () => {
    expect(AGE_AT_LOAD).toBeGreaterThan(60)
    expect(SNAPSHOT_AT).toBeLessThan(SESSION_ANCHOR)
  })

  it('同时含武器与护甲，且武器都有 slot', () => {
    expect(LISTINGS.some((l) => l.kind === 'Weapon')).toBe(true)
    expect(LISTINGS.some((l) => l.kind === 'Armor')).toBe(true)
    for (const l of LISTINGS) {
      if (l.kind === 'Weapon') expect(l.slot).not.toBeNull()
      else expect(l.slot).toBeNull()
    }
  })

  it('槽位覆盖 Primary / Secondary / Melee', () => {
    const slots = new Set(LISTINGS.map((l) => l.slot))
    for (const s of ['Primary', 'Secondary', 'Melee']) expect(slots.has(s as never)).toBe(true)
  })

  it('符合游戏规则：零 bonus 即 rarity 为 null；双 bonus 类型不同', () => {
    for (const l of LISTINGS) {
      if (l.bonuses.length === 0) expect(l.rarity).toBeNull()
      if (l.bonuses.length === 2) expect(l.bonuses[0].type).not.toBe(l.bonuses[1].type)
      expect(l.bonuses.length).toBeLessThanOrEqual(2)
    }
  })

  it('名称与 bonus 类型池按武器/护甲分开，且覆盖各自条目', () => {
    expect(BONUS_TYPES_BY_KIND.Weapon.length).toBeGreaterThan(5)
    expect(BONUS_TYPES_BY_KIND.Armor.length).toBeGreaterThan(0)
    // 护甲词条与武器词条没有交集，分池才有意义
    expect(BONUS_TYPES_BY_KIND.Armor.filter((t) => BONUS_TYPES_BY_KIND.Weapon.includes(t))).toEqual([])
    for (const l of LISTINGS) {
      expect(ITEM_NAMES_BY_KIND[l.kind]).toContain(l.name)
      for (const b of l.bonuses) expect(BONUS_TYPES_BY_KIND[l.kind]).toContain(b.type)
    }
  })

  it('每条都有卖家；无人出价时没有最高出价人', () => {
    for (const l of LISTINGS) {
      expect(l.seller.id).toBeGreaterThan(0)
      expect(l.seller.name.length).toBeGreaterThan(0)
      if (l.bids === 0) {
        expect(l.buyer).toBeNull()
      } else {
        expect(l.buyer).not.toBeNull()
        expect(l.buyer!.id).toBeGreaterThan(0)
        expect(l.buyer!.name.length).toBeGreaterThan(0)
      }
    }
  })

  it('覆盖有人出价与无人出价两种情况', () => {
    expect(LISTINGS.some((l) => l.buyer !== null)).toBe(true)
    expect(LISTINGS.some((l) => l.buyer === null)).toBe(true)
  })

  it('武器只有 damage / accuracy，护甲只有 armor', () => {
    for (const l of LISTINGS) {
      if (l.kind === 'Weapon') {
        expect(l.stats.damage).not.toBeNull()
        expect(l.stats.accuracy).not.toBeNull()
        expect(l.stats.armor).toBeNull()
      } else {
        expect(l.stats.armor).not.toBeNull()
        expect(l.stats.damage).toBeNull()
        expect(l.stats.accuracy).toBeNull()
      }
    }
  })

  it('价格与 quality 是合法数值', () => {
    for (const l of LISTINGS) {
      expect(Number.isSafeInteger(l.price)).toBe(true)
      expect(l.price).toBeGreaterThanOrEqual(0)
      if (l.quality !== null) expect(l.quality).toBeGreaterThan(0)
      expect(l.seller.name.length).toBeGreaterThan(0)
      expect(l.name.length).toBeGreaterThan(0)
    }
  })
})
