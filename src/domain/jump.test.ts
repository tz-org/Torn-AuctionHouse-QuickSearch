import { describe, expect, it } from 'vitest'
import { amarketUrl, isExpired, jumpTargetsOf, pageOf, sortByEndTime, startOffsetOf } from './jump'
import type { Listing } from './types'

function listing(id: number, endTime: number, kind: Listing['kind'] = 'Weapon'): Listing {
  return {
    id,
    itemId: 1,
    uid: id,
    name: 'Item',
    kind,
    subType: null,
    slot: null,
    rarity: null,
    bonuses: [],
    quality: 100,
    stats: { damage: null, accuracy: null, armor: null },
    price: 0,
    bids: 0,
    seller: { id: 1, name: 'seller' },
    buyer: null,
    endTime,
  }
}

describe('跳转偏移', () => {
  it('每 10 条一页，返回页码', () => {
    expect(pageOf(0)).toBe(1)
    expect(pageOf(9)).toBe(1)
    expect(pageOf(10)).toBe(2)
    expect(pageOf(19)).toBe(2)
    expect(pageOf(20)).toBe(3)
  })

  it('返回游戏内 start 偏移', () => {
    expect(startOffsetOf(9)).toBe(0)
    expect(startOffsetOf(10)).toBe(10)
    expect(startOffsetOf(19)).toBe(10)
    expect(startOffsetOf(20)).toBe(20)
  })

  it('空列表按第一页处理', () => {
    expect(pageOf(-1)).toBe(1)
    expect(startOffsetOf(-1)).toBe(0)
  })
})

describe('排序', () => {
  it('按 endTime 升序', () => {
    const sorted = sortByEndTime([listing(1, 300), listing(2, 100), listing(3, 200)])
    expect(sorted.map((l) => l.id)).toEqual([2, 3, 1])
  })

  it('同一结束时刻按 id 升序', () => {
    const sorted = sortByEndTime([listing(9, 100), listing(3, 100), listing(7, 100)])
    expect(sorted.map((l) => l.id)).toEqual([3, 7, 9])
  })

  it('返回新数组，不改动入参', () => {
    const input = [listing(1, 200), listing(2, 100)]
    const sorted = sortByEndTime(input)
    expect(sorted).not.toBe(input)
    expect(input.map((l) => l.id)).toEqual([1, 2])
  })
})

describe('已结束', () => {
  it('结束时刻早于当前时刻即已结束', () => {
    expect(isExpired(listing(1, 100), 200)).toBe(true)
    expect(isExpired(listing(1, 200), 200)).toBe(true)
    expect(isExpired(listing(1, 201), 200)).toBe(false)
  })
})

describe('游戏 URL', () => {
  it('武器页固定 itemtab=weapons', () => {
    expect(amarketUrl('Weapon', 0)).toBe('https://www.torn.com/amarket.php#itemtab=weapons&start=0')
    expect(amarketUrl('Weapon', 30)).toBe('https://www.torn.com/amarket.php#itemtab=weapons&start=30')
  })

  it('护甲页固定 itemtab=armor', () => {
    expect(amarketUrl('Armor', 10)).toBe('https://www.torn.com/amarket.php#itemtab=armor&start=10')
  })
})

describe('跳转目标', () => {
  const now = 10_000

  /** 25 条未结束的武器，id 1..25 对应升序下标 0..24。 */
  function liveWeapons(count: number): Listing[] {
    return Array.from({ length: count }, (_, i) => listing(i + 1, now + 600 + i))
  }

  it('跨 10 的边界：下标 9 / 10 / 19 / 20', () => {
    const targets = jumpTargetsOf(liveWeapons(25), now)
    // 下标 9 = 第 1 页最后一条
    expect(targets.get(10)).toMatchObject({ page: 1, startOffset: 0 })
    // 下标 10 = 第 2 页第一条
    expect(targets.get(11)).toMatchObject({ page: 2, startOffset: 10 })
    // 下标 19 = 第 2 页最后一条
    expect(targets.get(20)).toMatchObject({ page: 2, startOffset: 10 })
    // 下标 20 = 第 3 页第一条
    expect(targets.get(21)).toMatchObject({ page: 3, startOffset: 20 })
  })

  it('跳转 URL 用本条目的 start 偏移与 itemtab', () => {
    const targets = jumpTargetsOf(liveWeapons(11), now)
    expect(targets.get(11)?.url).toBe('https://www.torn.com/amarket.php#itemtab=weapons&start=10')
  })

  it('空列表没有可跳转目标', () => {
    expect(jumpTargetsOf([], now).size).toBe(0)
  })

  it('全部已结束没有可跳转目标', () => {
    const allExpired = [listing(1, now - 600), listing(2, now), listing(3, now - 1)]
    expect(jumpTargetsOf(allExpired, now).size).toBe(0)
  })

  it('已结束条目不参与偏移，即使它排在列表最前', () => {
    const list = [
      listing(1, now - 600), // 已结束，占显示位置不占偏移
      ...Array.from({ length: 10 }, (_, i) => listing(100 + i, now + 100 + i)),
      listing(200, now + 5000), // 第 11 条未结束 → 下标 10
    ]
    const targets = jumpTargetsOf(list, now)
    expect(targets.has(1)).toBe(false)
    expect(targets.get(109)).toMatchObject({ page: 1, startOffset: 0 })
    expect(targets.get(200)).toMatchObject({ page: 2, startOffset: 10 })
  })

  it('输入乱序时按结束时间升序计算下标', () => {
    const list = [listing(3, now + 300), listing(1, now + 100), listing(2, now + 200)]
    const targets = jumpTargetsOf(list, now)
    for (const target of targets.values()) {
      expect(target.startOffset).toBe(0)
    }
    expect(targets.size).toBe(3)
  })

  it('武器与护甲各自从 0 起算偏移', () => {
    const list = [
      ...Array.from({ length: 5 }, (_, i) => listing(10 + i, now + 100 + i, 'Weapon')),
      ...Array.from({ length: 5 }, (_, i) => listing(20 + i, now + 100 + i, 'Armor')),
    ]
    const targets = jumpTargetsOf(list, now)
    expect(targets.get(10)?.startOffset).toBe(0)
    expect(targets.get(20)?.startOffset).toBe(0)
    expect(targets.get(20)?.url).toBe('https://www.torn.com/amarket.php#itemtab=armor&start=0')
  })
})

describe('护甲页偏移独立', () => {
  const now = 20_000

  it('混入大量武器条目时，护甲仍按自身升序从 0 起算', () => {
    const weapons = Array.from({ length: 25 }, (_, i) => listing(1000 + i, now + 100 + i, 'Weapon'))
    const armors = Array.from({ length: 12 }, (_, i) => listing(2000 + i, now + 100 + i, 'Armor'))
    // 把护甲打散混进武器里，确保没有按数组位置计算。
    const mixed = [...weapons.slice(0, 7), ...armors.slice(0, 6), ...weapons.slice(7), ...armors.slice(6)]

    const targets = jumpTargetsOf(mixed, now)
    // 护甲下标 0..9 → 第 1 页；下标 10 → 第 2 页，start=10。
    expect(targets.get(2000)).toMatchObject({ page: 1, startOffset: 0 })
    expect(targets.get(2009)).toMatchObject({ page: 1, startOffset: 0 })
    expect(targets.get(2010)).toMatchObject({ page: 2, startOffset: 10 })
    expect(targets.get(2010)?.url).toBe('https://www.torn.com/amarket.php#itemtab=armor&start=10')
    // 武器自己的第 25 条（下标 24）→ 第 3 页。
    expect(targets.get(1024)).toMatchObject({ page: 3, startOffset: 20 })
    expect(targets.get(1024)?.url).toBe('https://www.torn.com/amarket.php#itemtab=weapons&start=20')
  })

  it('护甲条目全部已结束时没有可跳转目标，武器不受影响', () => {
    const mixed = [
      listing(1, now - 100, 'Armor'),
      listing(2, now + 100, 'Armor'),
      listing(3, now + 200, 'Weapon'),
    ]
    const targets = jumpTargetsOf(mixed, now)
    expect(targets.has(1)).toBe(false)
    expect(targets.get(2)).toMatchObject({ page: 1, startOffset: 0 })
    expect(targets.get(3)).toMatchObject({ page: 1, startOffset: 0 })
  })
})
