import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/errors'
import { API_KEY_STORAGE_KEY, useApiKey, type KeyStore } from './useApiKey'

function memoryStore(initial: Record<string, string> = {}): KeyStore & { data: Record<string, string> } {
  const data = { ...initial }
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value
    },
    removeItem: (key) => {
      delete data[key]
    },
  }
}

function validator(result: 'ok' | Error) {
  return {
    validateKey: vi.fn(async () => {
      if (result instanceof Error) throw result
    }),
  }
}

describe('API key 持久化', () => {
  it('启动时读取 localStorage 中已保存的 key', () => {
    const storage = memoryStore({ [API_KEY_STORAGE_KEY]: 'saved-key' })
    const state = useApiKey({ storage, validator: validator('ok') })
    expect(state.key.value).toBe('saved-key')
  })

  it('校验通过才写入 localStorage，并去掉首尾空白', async () => {
    const storage = memoryStore()
    const client = validator('ok')
    const state = useApiKey({ storage, validator: client })

    const ok = await state.save('  valid-key  ')

    expect(ok).toBe(true)
    expect(client.validateKey).toHaveBeenCalledWith('valid-key')
    expect(state.key.value).toBe('valid-key')
    expect(storage.data[API_KEY_STORAGE_KEY]).toBe('valid-key')
    expect(state.error.value).toBeNull()
  })

  it('校验失败不写入，并按错误类型报告', async () => {
    const storage = memoryStore()
    const state = useApiKey({ storage, validator: validator(new ApiError('invalid-key')) })

    const ok = await state.save('bad-key')

    expect(ok).toBe(false)
    expect(state.key.value).toBeNull()
    expect(storage.data[API_KEY_STORAGE_KEY]).toBeUndefined()
    expect(state.error.value?.kind).toBe('invalid-key')
  })

  it('空输入不发起校验', async () => {
    const client = validator('ok')
    const state = useApiKey({ storage: memoryStore(), validator: client })

    const ok = await state.save('   ')

    expect(ok).toBe(false)
    expect(client.validateKey).not.toHaveBeenCalled()
    expect(state.error.value?.kind).toBe('invalid-key')
  })

  it('校验期间 validating 为 true', async () => {
    let release: () => void = () => {}
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    const state = useApiKey({
      storage: memoryStore(),
      validator: { validateKey: () => pending },
    })

    const saving = state.save('k')
    expect(state.validating.value).toBe(true)
    release()
    await saving
    expect(state.validating.value).toBe(false)
  })

  it('清除入口同时抹掉内存与 localStorage', async () => {
    const storage = memoryStore({ [API_KEY_STORAGE_KEY]: 'saved-key' })
    const state = useApiKey({ storage, validator: validator('ok') })

    state.clear()

    expect(state.key.value).toBeNull()
    expect(storage.data[API_KEY_STORAGE_KEY]).toBeUndefined()
  })
})
