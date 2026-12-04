import { describe, expect, it, vi } from 'vitest'
import validPayload from '../../public/data/valuation-2026-11-18.214c1a00.json'
import { ValuationModelError, type ValuationModelLoader } from '../api/valuationModel'
import { parseValuationModel, type ValuationModel } from '../domain/valuation'
import { useValuationModel } from './useValuationModel'

const validModel = parseValuationModel(validPayload) as ValuationModel

describe('估值模型状态（useValuationModel）', () => {
  it('成功加载后置为 ready，且后续重复调用 load 不再重复请求', async () => {
    const fetchValuationModel = vi.fn(async () => validModel)
    const state = useValuationModel({ fetchValuationModel })

    expect(state.status.value).toBe('idle')
    expect(state.model.value).toBeNull()

    await state.load()
    await state.load()

    expect(fetchValuationModel).toHaveBeenCalledTimes(1)
    expect(state.status.value).toBe('ready')
    expect(state.model.value).toBe(validModel)
    expect(state.error.value).toBeNull()
  })

  it('加载失败静默降级为 error 且 model 保持 null，不向外抛错', async () => {
    const loader: ValuationModelLoader = {
      fetchValuationModel: vi.fn(async () => {
        throw new ValuationModelError('network')
      }),
    }
    const state = useValuationModel(loader)

    await expect(state.load()).resolves.toBeUndefined()

    expect(state.status.value).toBe('error')
    expect(state.model.value).toBeNull()
    expect(state.error.value?.kind).toBe('network')
  })

  it('加载失败后保持 error 状态，后续快照刷新再次调用 load 不重复请求', async () => {
    const fetchValuationModel = vi.fn(async () => {
      throw new ValuationModelError('unsupported-version')
    })
    const state = useValuationModel({ fetchValuationModel })

    await state.load()
    await state.load()
    await state.load()

    expect(fetchValuationModel).toHaveBeenCalledTimes(1)
    expect(state.status.value).toBe('error')
    expect(state.model.value).toBeNull()
    expect(state.error.value?.kind).toBe('unsupported-version')
  })

  it('加载进行中不重复触发并发请求', async () => {
    let release: (value: ValuationModel) => void = () => {}
    const pending = new Promise<ValuationModel>((resolve) => {
      release = resolve
    })
    const fetchValuationModel = vi.fn(() => pending)
    const state = useValuationModel({ fetchValuationModel })

    const first = state.load()
    const second = state.load()
    expect(state.loading.value).toBe(true)

    release(validModel)
    await Promise.all([first, second])

    expect(fetchValuationModel).toHaveBeenCalledTimes(1)
    expect(state.status.value).toBe('ready')
  })
})
