import { describe, expect, it, vi } from 'vitest'
import type { ValuationModel } from '../domain/valuation'
import { useValuation } from './useValuation'

function model(version = 'v1'): ValuationModel {
  return {
    schema: 1,
    version,
    baseline: '2026-11-18',
    sourceHash: 'abc',
    weeks: 1,
    n: 1,
    r2Recent: 0.9,
    coef: {} as ValuationModel['coef'],
    ttk: {} as ValuationModel['ttk'],
    resid: { p10: 0, p25: 0, p50: 0, p75: 0, p90: 0 },
    residSeg: {},
    effpct: {},
    duals: {},
    weak: [],
    models: [],
    effects: [],
  }
}

describe('估值模型状态：加载', () => {
  it('初始为 idle、无模型', () => {
    const state = useValuation({ load: vi.fn() })
    expect(state.status.value).toBe('idle')
    expect(state.model.value).toBeNull()
  })

  it('成功后 ready 并持有模型', async () => {
    const load = vi.fn(async () => model())
    const state = useValuation({ load })

    await state.load()

    expect(state.status.value).toBe('ready')
    expect(state.model.value?.version).toBe('v1')
  })

  it('loading / ready 期间重复调用不重复请求', async () => {
    let resolve!: (value: ValuationModel) => void
    const load = vi.fn(
      () =>
        new Promise<ValuationModel>((res) => {
          resolve = res
        }),
    )
    const state = useValuation({ load })

    const first = state.load()
    const second = state.load()
    expect(load).toHaveBeenCalledTimes(1)
    expect(state.status.value).toBe('loading')

    resolve(model())
    await Promise.all([first, second])
    await state.load()

    expect(load).toHaveBeenCalledTimes(1)
    expect(state.status.value).toBe('ready')
  })
})

describe('估值模型状态：失败降级', () => {
  it('失败时 status=error、model 为空且不抛给调用方', async () => {
    const load = vi.fn(async () => {
      throw new Error('boom')
    })
    const state = useValuation({ load })

    await expect(state.load()).resolves.toBeUndefined()

    expect(state.status.value).toBe('error')
    expect(state.model.value).toBeNull()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('失败后再次 load 不再请求，也不会回到 loading', async () => {
    const load = vi.fn(async () => {
      throw new Error('boom')
    })
    const state = useValuation({ load })

    await state.load()
    expect(load).toHaveBeenCalledTimes(1)
    expect(state.status.value).toBe('error')

    await state.load()
    await state.load()

    expect(load).toHaveBeenCalledTimes(1)
    expect(state.status.value).toBe('error')
    expect(state.model.value).toBeNull()
  })
})
