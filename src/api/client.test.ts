import { describe, expect, it, vi } from 'vitest'
import { ApiError, API_ERROR_MESSAGES, type ApiErrorKind } from './errors'
import { createApiClient } from './client'

/** 一条可被标准化的原始条目。 */
function rawListing(id: number, type = 'Weapon') {
  return {
    id,
    seller: { id: 10, name: 'seller' },
    buyer: { id: 11, name: 'buyer' },
    timestamp: 1_795_939_123 + id,
    price: 1000 + id,
    bids: 1,
    item: {
      id: 8,
      name: 'Axe',
      type,
      sub_type: 'Clubbing',
      uid: 1000 + id,
      stats: { damage: 40, accuracy: 55, armor: null, quality: 105 },
      bonuses: [{ id: 1, title: 'Plunder', description: 'x', value: 22 }],
      rarity: 'yellow',
    },
  }
}

interface PageOptions {
  ids: Array<number | string>
  next?: string | null
  timestamp?: number
  timestampKey?: boolean
}

/** 构造一个 auctionhouse 响应页；ids 里的字符串按 (id, type) 处理。 */
function page({ ids, next = null, timestamp = 1_795_941_223, timestampKey = true }: PageOptions) {
  const auctionhouse = ids.map((entry) =>
    typeof entry === 'string' ? rawListing(Number(entry), 'Clothing') : rawListing(entry),
  )
  return {
    auctionhouse,
    ...(timestampKey ? { auctionhouse_timestamp: timestamp } : {}),
    _metadata: { links: { next } },
  }
}

function jsonResponse(body: unknown, init: { ok?: boolean; status?: number } = {}): Response {
  return {
    ok: init.ok ?? true,
    status: init.status ?? 200,
    json: async () => body,
  } as unknown as Response
}

describe('API 客户端：请求形状', () => {
  it('打到固定端点，带 Authorization: ApiKey 头，key 不出现在 URL', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init })
      return jsonResponse(page({ ids: [1] }))
    }) as unknown as typeof fetch

    const client = createApiClient(fetchImpl)
    await client.fetchOngoingListings('SECRET-KEY')

    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://api.torn.com/v2/market/auctionhouse?cat=ongoing&limit=100&sort=ASC')
    expect(calls[0].url).not.toContain('SECRET-KEY')
    expect(calls[0].init?.headers).toMatchObject({ Authorization: 'ApiKey SECRET-KEY' })
  })

  it('快照生成时刻来自 auctionhouse_timestamp', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(page({ ids: [1], timestamp: 1_700_000_123 }))) as unknown as typeof fetch
    const snapshot = await createApiClient(fetchImpl).fetchOngoingListings('k')
    expect(snapshot.generatedAt).toBe(1_700_000_123)
  })
})

describe('API 客户端：翻页', () => {
  it('跟随 links.next 直到 null，末页停止', async () => {
    const next1 = 'https://api.torn.com/v2/market/auctionhouse?cat=ongoing&limit=100&sort=ASC&from=100'
    const next2 = 'https://api.torn.com/v2/market/auctionhouse?cat=ongoing&limit=100&sort=ASC&from=200'
    const urls: string[] = []
    const responses = [
      page({ ids: [1, 2], next: next1 }),
      page({ ids: [3, 4], next: next2 }),
      page({ ids: [5, 6] }),
    ]
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      urls.push(String(url))
      return jsonResponse(responses[urls.length - 1])
    }) as unknown as typeof fetch

    const snapshot = await createApiClient(fetchImpl).fetchOngoingListings('k')

    expect(urls).toHaveLength(3)
    expect(urls[1]).toBe(next1)
    expect(urls[2]).toBe(next2)
    expect(snapshot.listings.map((l) => l.id)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('跨页按 id 去重（from 是闭区间，边界条目会重复）', async () => {
    const next = 'https://api.torn.com/v2/market/auctionhouse?from=2'
    const responses = [page({ ids: [1, 2, 3], next }), page({ ids: [3, 4], next: null })]
    let call = 0
    const fetchImpl = vi.fn(async () => jsonResponse(responses[call++])) as unknown as typeof fetch

    const snapshot = await createApiClient(fetchImpl).fetchOngoingListings('k')

    expect(snapshot.listings.map((l) => l.id)).toEqual([1, 2, 3, 4])
  })

  it('进度回调按页报告累计条数与页码', async () => {
    const next1 = 'https://api.torn.com/v2/market/auctionhouse?from=2'
    const next2 = 'https://api.torn.com/v2/market/auctionhouse?from=3'
    const responses = [page({ ids: [1, 2], next: next1 }), page({ ids: [3, 4], next: next2 }), page({ ids: [5] })]
    let call = 0
    const fetchImpl = vi.fn(async () => jsonResponse(responses[call++])) as unknown as typeof fetch
    const progress: Array<[number, number]> = []

    await createApiClient(fetchImpl).fetchOngoingListings('k', (loaded, current) => progress.push([loaded, current]))

    expect(progress).toEqual([
      [2, 1],
      [4, 2],
      [5, 3],
    ])
  })

  it('非装备条目被过滤，不影响计数', async () => {
    const responses = [page({ ids: [1, '2', 3] })]
    const fetchImpl = vi.fn(async () => jsonResponse(responses[0])) as unknown as typeof fetch
    const snapshot = await createApiClient(fetchImpl).fetchOngoingListings('k')
    expect(snapshot.listings.map((l) => l.id)).toEqual([1, 3])
  })

  it('结果按结束时间升序', async () => {
    // rawListing 的 endTime = 1795939123 + id，id 越大越晚。
    const responses = [page({ ids: [5, 1, 3] })]
    const fetchImpl = vi.fn(async () => jsonResponse(responses[0])) as unknown as typeof fetch
    const snapshot = await createApiClient(fetchImpl).fetchOngoingListings('k')
    expect(snapshot.listings.map((l) => l.id)).toEqual([1, 3, 5])
  })
})

describe('API 客户端：错误分类', () => {
  const cases: Array<[number, ApiErrorKind]> = [
    [2, 'invalid-key'],
    [16, 'insufficient-permission'],
    [5, 'rate-limited'],
  ]

  it.each(cases)('业务错误码 %i → %s', async (code, kind) => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ error: { code, error: 'raw message' } }, { ok: false, status: 200 }),
    ) as unknown as typeof fetch

    const error = await createApiClient(fetchImpl)
      .fetchOngoingListings('k')
      .catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).kind).toBe(kind)
    expect((error as ApiError).code).toBe(code)
    expect((error as ApiError).message).toBe(API_ERROR_MESSAGES[kind])
  })

  it('fetch 抛错 → network', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch

    const error = await createApiClient(fetchImpl)
      .fetchOngoingListings('k')
      .catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).kind).toBe('network')
  })

  it('未识别的业务码 → unknown', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ error: { code: 99, error: 'weird' } })) as unknown as typeof fetch
    const error = await createApiClient(fetchImpl)
      .fetchOngoingListings('k')
      .catch((e: unknown) => e)
    expect((error as ApiError).kind).toBe('unknown')
  })

  it('失败发生在第几页就报告第几页', async () => {
    const next = 'https://api.torn.com/v2/market/auctionhouse?from=2'
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url) === next) return jsonResponse({ error: { code: 5, error: 'slow down' } })
      return jsonResponse(page({ ids: [1, 2], next }))
    }) as unknown as typeof fetch

    const error = await createApiClient(fetchImpl)
      .fetchOngoingListings('k')
      .catch((e: unknown) => e)

    expect((error as ApiError).page).toBe(2)
  })
})
