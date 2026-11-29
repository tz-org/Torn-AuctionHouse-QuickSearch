// API 错误分类：把网络层与 Torn 业务错误码收敛成四类可操作错误。
export type ApiErrorKind = 'invalid-key' | 'insufficient-permission' | 'rate-limited' | 'network' | 'unknown'

/** 面向用户的中文文案，全站唯一来源。 */
export const API_ERROR_MESSAGES: Record<ApiErrorKind, string> = {
  'invalid-key': 'key 无效或已过期',
  'insufficient-permission': '权限不足（需要 public 及以上）',
  'rate-limited': '请求过于频繁，请等一分钟',
  network: '网络失败',
  unknown: '请求失败，请稍后重试',
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  /** Torn 业务错误码，网络/未知错误时没有。 */
  readonly code?: number
  /** 失败发生在第几页（1 起），首页失败为 1。 */
  readonly page?: number

  constructor(kind: ApiErrorKind, options: { code?: number; page?: number; message?: string } = {}) {
    super(options.message ?? API_ERROR_MESSAGES[kind])
    this.name = 'ApiError'
    this.kind = kind
    this.code = options.code
    this.page = options.page
  }
}

/** Torn 业务码：2 无效 key、16 权限不足、5 限流。 */
export function errorKindOfCode(code: number): ApiErrorKind {
  switch (code) {
    case 2:
      return 'invalid-key'
    case 16:
      return 'insufficient-permission'
    case 5:
      return 'rate-limited'
    default:
      return 'unknown'
  }
}
