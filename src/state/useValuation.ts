// 估值模型状态：后台加载、去重、失败降级为 error，不向调用方抛错。
import { ref, shallowRef, type Ref, type ShallowRef } from 'vue'
import type { ValuationModel, ValuationStatus } from '../domain/valuation'
import type { ValuationModelLoader } from '../api/valuationModel'

export type { ValuationModelLoader }

export interface ValuationState {
  model: ShallowRef<ValuationModel | null>
  status: Ref<ValuationStatus>
  /** 只尝试一次：成功后持有模型，失败后不再重试，也不把错误抛给调用方。 */
  load: () => Promise<void>
}

export function useValuation(loader: ValuationModelLoader): ValuationState {
  const model = shallowRef<ValuationModel | null>(null)
  const status = ref<ValuationStatus>('idle')

  async function load(): Promise<void> {
    // idle 之外一律短路：loading 去重、ready 幂等、error 不再自动重试。
    if (status.value !== 'idle') return
    status.value = 'loading'
    try {
      model.value = await loader.load()
      status.value = 'ready'
    } catch {
      // 模型是附加能力：失败时列表照常可用，仅估值列退化为 —。
      model.value = null
      status.value = 'error'
    }
  }

  return { model, status, load }
}
