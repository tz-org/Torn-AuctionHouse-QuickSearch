// 估值模型状态：后台异步加载一次，失败时静默降级为 null，不阻塞列表。
import { computed, ref, shallowRef, type ComputedRef, type Ref, type ShallowRef } from 'vue'
import {
  ValuationModelError,
  createValuationModelLoader,
  type ValuationModelLoader,
} from '../api/valuationModel'
import type { ValuationModel } from '../domain/valuation'

export type ValuationModelStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface ValuationModelState {
  model: ShallowRef<ValuationModel | null>
  status: Ref<ValuationModelStatus>
  loading: ComputedRef<boolean>
  error: Ref<ValuationModelError | null>
  /** 幂等加载：仅在 idle 时拉取一次；加载中、已就绪或已失败后均不再重复请求。 */
  load: () => Promise<void>
  /** 仅在 error 时重试一次。与 load 的幂等语义分开，避免快照刷新顺手触发重试。 */
  retry: () => Promise<void>
}

export function useValuationModel(
  loader: ValuationModelLoader = createValuationModelLoader(),
): ValuationModelState {
  // 模型包含 101 个型号的完整分位表，必须用 shallowRef 避免深层响应式代理开销。
  const model = shallowRef<ValuationModel | null>(null)
  const status = ref<ValuationModelStatus>('idle')
  const error = ref<ValuationModelError | null>(null)
  const loading = computed(() => status.value === 'loading')

  async function load(): Promise<void> {
    if (status.value !== 'idle') return

    status.value = 'loading'
    error.value = null

    try {
      model.value = await loader.fetchValuationModel()
      status.value = 'ready'
    } catch (caught) {
      model.value = null
      error.value =
        caught instanceof ValuationModelError ? caught : new ValuationModelError('invalid-format')
      status.value = 'error'
    }
  }

  async function retry(): Promise<void> {
    if (status.value !== 'error') return
    status.value = 'idle'
    await load()
  }

  return {
    model,
    status,
    loading,
    error,
    load,
    retry,
  }
}
