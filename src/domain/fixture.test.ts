import { describe, expect, it } from 'vitest'
import { sortByEndTime } from './jump'
import type { Listing } from './types'
import raw from './__fixtures__/listings.json'

/** 一份真实全量快照的裁剪，60 条，字段原样保留；用作标准化与排序的回归样本。 */
const sample = raw.listings as unknown as Listing[]

describe('真实快照回归样本', () => {
  it('保留 60 条真实条目', () => {
    expect(sample).toHaveLength(60)
  })

  it('排序后结束时间单调不减，且不丢条目', () => {
    const sorted = sortByEndTime(sample)
    expect(sorted).toHaveLength(sample.length)
    for (let i = 1; i < sorted.length; i += 1) {
      expect(sorted[i].endTime).toBeGreaterThanOrEqual(sorted[i - 1].endTime)
    }
  })

  it('满足领域不变量：bonus 至多两条、类型不同、零 bonus 即 rarity 为 null', () => {
    for (const listing of sample) {
      expect(listing.bonuses.length).toBeLessThanOrEqual(2)
      if (listing.bonuses.length === 2) {
        expect(listing.bonuses[0].type).not.toBe(listing.bonuses[1].type)
      }
      if (listing.bonuses.length === 0) expect(listing.rarity).toBeNull()
    }
  })

  it('满足数值不变量：price 是 safe integer、quality 超过 100 的条目存在', () => {
    for (const listing of sample) expect(Number.isSafeInteger(listing.price)).toBe(true)
    expect(sample.some((listing) => listing.quality > 100)).toBe(true)
    expect(sample.some((listing) => listing.price > 2 ** 31 - 1)).toBe(true)
  })
})
