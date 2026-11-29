// 每个类别的筛选状态独立持有：切换 tab 再切回来时原样保留，互不污染。
import { computed, ref, type Ref, type WritableComputedRef } from 'vue'
import { emptyCriteria } from '../domain/filter'
import type { FilterCriteria, Kind } from '../domain/types'

export interface FilterStates {
  /** 当前类别的筛选条件，写入落到该类别自己的槽位。 */
  criteria: WritableComputedRef<FilterCriteria>
  /** 当前类别是否显示已结束。 */
  showExpired: WritableComputedRef<boolean>
}

interface KindState {
  criteria: Ref<FilterCriteria>
  showExpired: Ref<boolean>
}

export function useFilterStates(activeKind: Ref<Kind>): FilterStates {
  const states = new Map<Kind, KindState>()

  function stateOf(kind: Kind): KindState {
    const existing = states.get(kind)
    if (existing) return existing

    const created: KindState = { criteria: ref(emptyCriteria()), showExpired: ref(false) }
    states.set(kind, created)
    return created
  }

  const criteria = computed<FilterCriteria>({
    get: () => stateOf(activeKind.value).criteria.value,
    set: (value) => {
      stateOf(activeKind.value).criteria.value = value
    },
  })

  const showExpired = computed<boolean>({
    get: () => stateOf(activeKind.value).showExpired.value,
    set: (value) => {
      stateOf(activeKind.value).showExpired.value = value
    },
  })

  return { criteria, showExpired }
}
