// PROTOTYPE 筛选面板状态：控件真实可交互，但不接任何筛选逻辑。
// 空值统一用 undefined（数值输入控件的空态）；领域模型里对应的空端是 null。
import { ref, watch, type Ref } from 'vue'
import {
  BONUS_TYPES_BY_KIND,
  ITEM_NAMES_BY_KIND,
  type Kind,
  type RarityFilter,
  type SlotCategory,
} from './fixture'

export interface BonusConditionDraft {
  type: string
  min: number | undefined
  max: number | undefined
}

/** 「quality > 100」档：最小值为 100.01，以避开恰好 100 的条目。 */
export const QUALITY_ABOVE_100 = 100.01

export function useFilterPanel(kind: Ref<Kind>) {
  const nameChoice = ref<string[]>([])
  const slotChoice = ref<SlotCategory[]>([])
  const rarityChoice = ref<RarityFilter[]>([])
  const bonusConditions = ref<BonusConditionDraft[]>([])
  const bonusSet = ref<string[]>([])
  const qualityMin = ref<number | undefined>()
  const qualityMax = ref<number | undefined>()

  // 同一件装备的两条 bonus 类型必然不同，第二行下拉排除第一行已选值。
  function typeOptions(index: number): string[] {
    const pool = BONUS_TYPES_BY_KIND[kind.value]
    const other = bonusConditions.value[1 - index]?.type
    return other ? pool.filter((type) => type !== other) : pool
  }

  // 名称与 bonus 候选都是按页给的：切页时丢掉不属于新页的选择，护甲页再清掉槽位。
  watch(kind, (next) => {
    const names = new Set(ITEM_NAMES_BY_KIND[next])
    nameChoice.value = nameChoice.value.filter((name) => names.has(name))

    const types = new Set(BONUS_TYPES_BY_KIND[next])
    bonusSet.value = bonusSet.value.filter((type) => types.has(type))
    for (const condition of bonusConditions.value) {
      if (condition.type && !types.has(condition.type)) condition.type = ''
    }

    if (next === 'Armor') slotChoice.value = []
  })

  function addBonusCondition() {
    if (bonusConditions.value.length >= 2) return
    bonusConditions.value.push({ type: '', min: undefined, max: undefined })
  }

  function removeBonusCondition(index: number) {
    bonusConditions.value.splice(index, 1)
  }

  function applyQualityAbove100() {
    qualityMin.value = QUALITY_ABOVE_100
    qualityMax.value = undefined
  }

  function clearFilters() {
    nameChoice.value = []
    slotChoice.value = []
    rarityChoice.value = []
    bonusConditions.value = []
    bonusSet.value = []
    qualityMin.value = undefined
    qualityMax.value = undefined
  }

  return {
    nameChoice,
    slotChoice,
    rarityChoice,
    bonusConditions,
    bonusSet,
    qualityMin,
    qualityMax,
    typeOptions,
    addBonusCondition,
    removeBonusCondition,
    applyQualityAbove100,
    clearFilters,
  }
}
