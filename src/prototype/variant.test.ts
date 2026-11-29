import { describe, expect, it } from 'vitest'
import { parseVariant, VARIANTS } from './variant'

describe('变体切换', () => {
  it('两个变体 id 唯一', () => {
    expect(VARIANTS).toHaveLength(2)
    expect(new Set(VARIANTS.map((v) => v.id)).size).toBe(2)
  })

  it('从查询串解析，非法值退回 A', () => {
    expect(parseVariant('?variant=b')).toBe('b')
    expect(parseVariant('?variant=B')).toBe('b')
    expect(parseVariant('?variant=a')).toBe('a')
    expect(parseVariant('?variant=c')).toBe('a')
    expect(parseVariant('?variant=z')).toBe('a')
    expect(parseVariant('')).toBe('a')
    expect(parseVariant(null)).toBe('a')
  })
})
