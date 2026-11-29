import { describe, expect, it } from 'vitest'
import { pageOf, sortByEndTime, startOffsetOf } from './jump'
import type { Listing } from './types'

function listing(id: number, endTime: number): Listing {
  return {
    id,
    itemId: 1,
    uid: id,
    name: 'Item',
    kind: 'Weapon',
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
