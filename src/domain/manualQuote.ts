// 手动试算：把用户手工填的型号、面板值与 bonus 拼成估值所需的最小输入。
// 只做校验与接线，算术一律交给 valuateSubject —— 与表格走的是同一套模型。
import type { Bonus } from './types'
import { valuateSubject, type ValuationModel, type WeaponValuation } from './valuation'

export interface ManualQuoteInput {
  name: string
  damage: number | null
  accuracy: number | null
  /** 0–2 条。同一件物品的两条 bonus 类型必然不同（游戏规则）。 */
  bonuses: Bonus[]
}

/** 用户还没填完的项：界面显示「待输入」，不当作结果。 */
export type ManualQuoteMissingField = 'name' | 'damage' | 'accuracy' | 'bonus'
/** 填了但模型不覆盖的项。 */
export type ManualQuoteUnsupportedField = 'name' | 'bonus'

export type ManualQuoteResult =
  | { status: 'ok'; valuation: WeaponValuation }
  | { status: 'incomplete'; field: ManualQuoteMissingField }
  | { status: 'unsupported'; field: ManualQuoteUnsupportedField }
  | { status: 'invalid'; field: 'bonuses' }

const MIN_BONUS_VALUE = 1
/** 一件装备最多两条 bonus。界面与校验共用这一个上限，避免两边各写一个数漂移。 */
export const MANUAL_QUOTE_MAX_BONUSES = 2

/** 面板值必须为正：0 与负数不是可估算的武器。 */
function isPositive(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0
}

/** 用同一套模型算一次手动试算；不满足覆盖条件时给出可展示的原因，绝不返回半份结果。 */export function valuateManualQuote(input: ManualQuoteInput, model: ValuationModel): ManualQuoteResult {
  if (input.name === '') return { status: 'incomplete', field: 'name' }
  if (!model.modelsByName.has(input.name)) return { status: 'unsupported', field: 'name' }

  if (!isPositive(input.damage)) return { status: 'incomplete', field: 'damage' }
  if (!isPositive(input.accuracy)) return { status: 'incomplete', field: 'accuracy' }

  if (input.bonuses.length > MANUAL_QUOTE_MAX_BONUSES) return { status: 'invalid', field: 'bonuses' }

  for (const bonus of input.bonuses) {
    if (bonus.type === '' || bonus.value < MIN_BONUS_VALUE) return { status: 'incomplete', field: 'bonus' }
    if (!model.effectsByName.has(bonus.type)) return { status: 'unsupported', field: 'bonus' }
  }

  const valuation = valuateSubject(
    {
      name: input.name,
      damage: input.damage,
      accuracy: input.accuracy,
      bonuses: input.bonuses,
    },
    model,
  )

  // 上面已经逐项确认过覆盖条件，走到这里仍为 null 说明输入与模型不一致（不该发生）。
  if (!valuation) return { status: 'unsupported', field: 'bonus' }
  return { status: 'ok', valuation }
}

/**
 * 面板下拉的型号候选：直接取模型资产的 name 表，按名称字母序稳定排序。
 * 名称匹配是精确的（大小写、空格敏感），所以只能选、不能自由输入。
 */
export function listModelNames(model: ValuationModel): string[] {
  return [...model.modelsByName.keys()].sort((a, b) => a.localeCompare(b, 'en'))
}

/** 面板下拉的 bonus 候选，同上。 */
export function listBonusNames(model: ValuationModel): string[] {
  return [...model.effectsByName.keys()].sort((a, b) => a.localeCompare(b, 'en'))
}
