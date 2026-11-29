import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { useFilterStates } from './useFilterStates'
import type { Kind } from '../domain/types'

describe('按 kind 隔离的筛选状态', () => {
  it('两个类别的筛选条件互不污染', () => {
    const kind = ref<Kind>('Weapon')
    const { criteria } = useFilterStates(kind)

    criteria.value = { ...criteria.value, names: ['Axe'], qualityMin: 150 }
    kind.value = 'Armor'
    expect(criteria.value.names).toEqual([])
    expect(criteria.value.qualityMin).toBeNull()

    criteria.value = { ...criteria.value, rarities: ['red'] }
    kind.value = 'Weapon'
    expect(criteria.value.names).toEqual(['Axe'])
    expect(criteria.value.qualityMin).toBe(150)
    expect(criteria.value.rarities).toEqual([])
  })

  it('切回原类别时筛选条件原样保留', () => {
    const kind = ref<Kind>('Armor')
    const { criteria } = useFilterStates(kind)

    criteria.value = {
      ...criteria.value,
      bonusConditions: [{ type: 'Impassable', min: 10, max: null }],
      bonusSet: ['Impassable'],
    }
    kind.value = 'Weapon'
    kind.value = 'Armor'
    expect(criteria.value.bonusConditions).toEqual([{ type: 'Impassable', min: 10, max: null }])
    expect(criteria.value.bonusSet).toEqual(['Impassable'])
  })

  it('「显示已结束」开关也按类别独立保留', () => {
    const kind = ref<Kind>('Weapon')
    const { showExpired } = useFilterStates(kind)

    expect(showExpired.value).toBe(false)
    showExpired.value = true
    kind.value = 'Armor'
    expect(showExpired.value).toBe(false)
    showExpired.value = true
    kind.value = 'Weapon'
    expect(showExpired.value).toBe(true)
  })

  it('两个类别初始都是空条件、不显示已结束', () => {
    const kind = ref<Kind>('Armor')
    const { criteria, showExpired } = useFilterStates(kind)

    expect(showExpired.value).toBe(false)
    expect(criteria.value).toMatchObject({
      names: [],
      slots: [],
      rarities: [],
      bonusConditions: [],
      bonusSet: [],
      qualityMin: null,
      qualityMax: null,
    })
    kind.value = 'Weapon'
    expect(showExpired.value).toBe(false)
    expect(criteria.value.names).toEqual([])
  })
})
