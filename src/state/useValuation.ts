// 估值模型状态：后台加载、去重、失败降级为 error，不向调用方抛错。
import { ref, shallowRef, type Ref, type ShallowRef } from 'vue'
import type { ValuationModel, ValuationStatus } from '../domain/valuation'
import type { ValuationModelLoader } from '../api/valuationModel'

export type { ValuationModelLoader }

export interface ValuationState {
  model: ShallowRef<ValuationModel | null>
  status: Ref<ValuationStatus>
  /** 只成功加载一次；loading / ready 时直接返回，失败不自动重试。 */
  load: () => Promise<void>
}

export function useValuation(loader: ValuationModelLoader): ValuationState {
  const model = shallowRef<ValuationModel | null>(null)
  const status = ref<ValuationStatus>('idle')

  async function load(): Promise<void> {
    if (status.value === 'loading' || status.value === 'ready') return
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
