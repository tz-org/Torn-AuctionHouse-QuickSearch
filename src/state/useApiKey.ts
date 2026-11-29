// key 的持久化与校验：成功才落盘，失败按错误类型上报、不写入。
import { ref, type Ref } from 'vue'
import { createApiClient } from '../api/client'
import { ApiError } from '../api/errors'

/** 存储键由架构约定固定，跨 ticket 不改。 */
export const API_KEY_STORAGE_KEY = 'tah.key'

export interface KeyStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface KeyValidator {
  validateKey(key: string): Promise<void>
}

export interface ApiKeyState {
  key: Ref<string | null>
  error: Ref<ApiError | null>
  validating: Ref<boolean>
  /** 校验通过返回 true；空输入、校验失败返回 false。 */
  save: (raw: string) => Promise<boolean>
  clear: () => void
}

function defaultStore(): KeyStore | null {
  return typeof localStorage === 'undefined' ? null : localStorage
}

export function useApiKey(
  options: { validator?: KeyValidator; storage?: KeyStore | null } = {},
): ApiKeyState {
  const storage = options.storage === undefined ? defaultStore() : options.storage
  const validator = options.validator ?? createApiClient()

  const key = ref<string | null>(storage?.getItem(API_KEY_STORAGE_KEY) ?? null)
  const error = ref<ApiError | null>(null)
  const validating = ref(false)

  async function save(raw: string): Promise<boolean> {
    const candidate = raw.trim()
    if (candidate === '') {
      error.value = new ApiError('invalid-key')
      return false
    }

    validating.value = true
    error.value = null
    try {
      await validator.validateKey(candidate)
      storage?.setItem(API_KEY_STORAGE_KEY, candidate)
      key.value = candidate
      return true
    } catch (caught) {
      error.value = caught instanceof ApiError ? caught : new ApiError('unknown')
      return false
    } finally {
      validating.value = false
    }
  }

  function clear(): void {
    storage?.removeItem(API_KEY_STORAGE_KEY)
    key.value = null
    error.value = null
  }

  return { key, error, validating, save, clear }
}
