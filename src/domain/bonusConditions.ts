// bonus 条件行的纯逻辑：UI 用它实现「第二行排除第一行」与改类型时的防呆。
// 无 I/O、无框架，便于单测。
import type { BonusCondition } from './types'

/** 最多两行条件：游戏里同一件物品的两条 bonus 类型必然不同，第三行不可能有解。 */
export const MAX_BONUS_CONDITIONS = 2

/** 尚未选择类型的空行。 */
export function emptyBonusCondition(): BonusCondition {
  return { type: '', min: null, max: null }
}

/**
 * 某一行可选的 bonus 类型：排除其它行已选的类型。
 * 该行自己的当前值仍保留在选项里，否则下拉会显示一个不在列表中的值。
 */
export function bonusTypeOptions(conditions: BonusCondition[], rowIndex: number, allTypes: string[]): string[] {
  const taken = new Set(
    conditions.filter((condition, index) => index !== rowIndex && condition.type).map((condition) => condition.type),
  )
  return allTypes.filter((type) => !taken.has(type))
}

/**
 * 改某一行的类型。若新类型已被另一行占用（用户是把第一行改成了第二行的值），
 * 把对方那一行整体清空——不构造游戏里不可能出现的条件。
 */
export function setBonusConditionType(
  conditions: BonusCondition[],
  rowIndex: number,
  type: string,
): BonusCondition[] {
  return conditions.map((condition, index) => {
    if (index === rowIndex) return { ...condition, type }
    if (type && condition.type === type) return emptyBonusCondition()
    return condition
  })
}
