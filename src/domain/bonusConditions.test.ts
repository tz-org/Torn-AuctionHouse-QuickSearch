import { describe, expect, it } from 'vitest'
import { bonusTypeOptions, emptyBonusCondition, setBonusConditionType } from './bonusConditions'
import type { BonusCondition } from './types'

const TYPES = ['Blood Lust', 'Plunder', 'Quicken']

function row(type = '', min: number | null = null, max: number | null = null): BonusCondition {
  return { type, min, max }
}

describe('bonus 条件行：可选类型排除其它行已选值', () => {
  it('第一行选 A 时，第二行的选项不含 A', () => {
    const rows = [row('Quicken'), row()]
    expect(bonusTypeOptions(rows, 1, TYPES)).toEqual(['Blood Lust', 'Plunder'])
  })

  it('某行自己的当前值仍留在自己的选项里', () => {
    const rows = [row('Quicken'), row()]
    expect(bonusTypeOptions(rows, 0, TYPES)).toEqual(TYPES)
  })

  it('type 为空的行不占用选项', () => {
    expect(bonusTypeOptions([row(), row()], 1, TYPES)).toEqual(TYPES)
  })

  it('没有条件行时全部类型可选', () => {
    expect(bonusTypeOptions([], 0, TYPES)).toEqual(TYPES)
  })
})

describe('bonus 条件行：改类型时的防呆', () => {
  it('第一行改为第二行已选的类型时，第二行被清空', () => {
    const rows = [row(), row('Plunder', 10, 20)]
    expect(setBonusConditionType(rows, 0, 'Plunder')).toEqual([row('Plunder'), row()])
  })

  it('改类型不影响没有冲突的行', () => {
    const rows = [row('Quicken'), row()]
    expect(setBonusConditionType(rows, 1, 'Blood Lust')).toEqual([row('Quicken'), row('Blood Lust')])
  })

  it('数值区间跟着行保留，只有冲突行的类型被清掉', () => {
    const rows = [row(), row('Plunder', 10, 20)]
    const next = setBonusConditionType(rows, 0, 'Plunder')
    expect(next[0]).toEqual({ type: 'Plunder', min: null, max: null })
    expect(next[1]).toEqual(emptyBonusCondition())
  })
})
