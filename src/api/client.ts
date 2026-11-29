// 唯一负责网络与协议的模块。构造时注入 fetch，测试无需真实网络。
import { normalizeListings, type RawListing } from '../domain/normalize'
import { sortByEndTime } from '../domain/jump'
import type { Listing, SlotCategory, Snapshot } from '../domain/types'
import { API_ERROR_MESSAGES, ApiError, errorKindOfCode, type ApiErrorKind } from './errors'

export const API_BASE = 'https://api.torn.com/v2'

const AUCTIONHOUSE_URL = `${API_BASE}/market/auctionhouse?cat=ongoing&limit=100&sort=ASC`
const AUCTIONHOUSE_PROBE_URL = `${API_BASE}/market/auctionhouse?cat=ongoing&limit=1&sort=ASC`

/** 物品目录条目；ticket #5 建目录与缓存时使用。 */
export interface CatalogEntry {
  itemId: number
  name: string
  subType: string | null
  slot: SlotCategory | null
}

export interface ApiClient {
  /** 跟随 _metadata.links.next 拉完所有页，返回去重、升序的 Snapshot。 */
  fetchOngoingListings(
    key: string,
    onProgress?: (loaded: number, page: number) => void,
  ): Promise<Snapshot>
  /** 用一次 limit=1 的轻量请求验证 key；失败抛 ApiError。 */
  validateKey(key: string): Promise<void>
  /** 物品目录：ticket #5 实现并接线。 */
  fetchCatalog(): Promise<CatalogEntry[]>
  /** 按 id 批量补物品：ticket #5 实现并接线。 */
  fetchItemsByIds(ids: number[]): Promise<CatalogEntry[]>
}

interface AuctionHouseResponse {
  auctionhouse?: RawListing[]
  auctionhouse_timestamp?: number
  _metadata?: { links?: { next?: string | null } }
}

type FetchLike = typeof fetch

function readErrorCode(body: unknown): number | null {
  if (typeof body !== 'object' || body === null) return null
  const error = (body as { error?: unknown }).error
  if (typeof error !== 'object' || error === null) return null
  const code = (error as { code?: unknown }).code
  return typeof code === 'number' ? code : null
}

export function createApiClient(fetchImpl: FetchLike = fetch): ApiClient {
  async function requestJson(key: string, url: string, page: number): Promise<AuctionHouseResponse> {
    let response: Response
    try {
      response = await fetchImpl(url, { headers: { Authorization: `ApiKey ${key}` } })
    } catch {
      throw new ApiError('network', { page })
    }

    let body: unknown
    try {
      body = await response.json()
    } catch {
      throw new ApiError('unknown', { page })
    }

    const businessCode = readErrorCode(body)
    if (businessCode !== null) {
      const kind: ApiErrorKind = errorKindOfCode(businessCode)
      throw new ApiError(kind, { code: businessCode, page, message: API_ERROR_MESSAGES[kind] })
    }

    if (!response.ok) throw new ApiError('unknown', { page })
    return body as AuctionHouseResponse
  }

  async function fetchOngoingListings(
    key: string,
    onProgress?: (loaded: number, page: number) => void,
  ): Promise<Snapshot> {
    const collected = new Map<number, Listing>()
    let generatedAt: number | null = null
    let url: string | null = AUCTIONHOUSE_URL
    let page = 1

    while (url) {
      const body = await requestJson(key, url, page)

      if (generatedAt === null && typeof body.auctionhouse_timestamp === 'number') {
        generatedAt = body.auctionhouse_timestamp
      }

      for (const listing of normalizeListings(body.auctionhouse ?? [])) {
        // from 是闭区间，页边界条目会重复返回，按 id 去重。
        if (!collected.has(listing.id)) collected.set(listing.id, listing)
      }

      onProgress?.(collected.size, page)

      url = body._metadata?.links?.next ?? null
      page += 1
    }

    return {
      listings: sortByEndTime([...collected.values()]),
      generatedAt: generatedAt ?? Math.floor(Date.now() / 1000),
    }
  }

  async function validateKey(key: string): Promise<void> {
    await requestJson(key, AUCTIONHOUSE_PROBE_URL, 1)
  }

  return {
    fetchOngoingListings,
    validateKey,
    // ticket #5 才会用到；先留签名，本 ticket 不引入未测试的网络路径。
    async fetchCatalog(): Promise<CatalogEntry[]> {
      throw new Error('fetchCatalog 将在 ticket #5 实现')
    },
    async fetchItemsByIds(_ids: number[]): Promise<CatalogEntry[]> {
      throw new Error('fetchItemsByIds 将在 ticket #5 实现')
    },
  }
}
