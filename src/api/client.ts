// 唯一负责网络与协议的模块。构造时注入 fetch，测试无需真实网络。
import type { CatalogEntry } from '../domain/catalog'
import { normalizeListings, type RawListing } from '../domain/normalize'
import { sortByEndTime } from '../domain/jump'
import type { Listing, SlotCategory, Snapshot } from '../domain/types'
import { API_ERROR_MESSAGES, ApiError, errorKindOfCode, type ApiErrorKind } from './errors'

export const API_BASE = 'https://api.torn.com/v2'

const AUCTIONHOUSE_URL = `${API_BASE}/market/auctionhouse?cat=ongoing&limit=100&sort=ASC`
const AUCTIONHOUSE_PROBE_URL = `${API_BASE}/market/auctionhouse?cat=ongoing&limit=1&sort=ASC`

/** 目录按类目逐次拉取：`cat=All` 的 details 为 null，拿不到槽位。 */
const CATALOG_CATEGORIES = ['Primary', 'Secondary', 'Melee', 'Temporary', 'Armor'] as const
/** `/torn/{ids}/items` 单次最多 25 个 id。 */
const ITEMS_BATCH_SIZE = 25

const SLOTS = new Set<string>(['Primary', 'Secondary', 'Melee', 'Temporary'])

export type { CatalogEntry }

export interface ApiClient {
  /** 跟随 _metadata.links.next 拉完所有页，返回去重、升序的 Snapshot。 */
  fetchOngoingListings(
    key: string,
    onProgress?: (loaded: number, page: number) => void,
  ): Promise<Snapshot>
  /** 用一次 limit=1 的轻量请求验证 key；失败抛 ApiError。 */
  validateKey(key: string): Promise<void>
  /** 拉四类武器目录 + 护甲类目，返回去重后的目录条目；护甲条目槽位为 null。 */
  fetchCatalog(key: string): Promise<CatalogEntry[]>
  /** 按 id 批量补物品（每批 ≤ 25）：目录里出现新物品时补全。 */
  fetchItemsByIds(key: string, ids: number[]): Promise<CatalogEntry[]>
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

/** 目录响应的单个物品；`details` 可能缺失或为 null。 */
interface RawCatalogItem {
  id?: unknown
  name?: unknown
  sub_type?: unknown
  details?: { category?: unknown } | null
}

function readSlot(value: unknown): SlotCategory | null {
  return typeof value === 'string' && SLOTS.has(value) ? (value as SlotCategory) : null
}

/**
 * 单条目录物品归一。解析不出槽位时记 null（仍保留名称与 subType）；
 * 拿不到 id 或名称的条目直接丢弃——它们在目录里没有用途。
 */
function parseCatalogItem(raw: unknown, fallbackId?: number): CatalogEntry | null {
  if (typeof raw !== 'object' || raw === null) return null
  const item = raw as RawCatalogItem
  const itemId = typeof item.id === 'number' ? item.id : fallbackId
  if (typeof itemId !== 'number' || !Number.isInteger(itemId) || itemId <= 0) return null
  if (typeof item.name !== 'string' || item.name === '') return null

  return {
    itemId,
    name: item.name,
    subType: typeof item.sub_type === 'string' ? item.sub_type : null,
    slot: readSlot(item.details?.category),
  }
}

/** `items` 可能是数组（目录类目），也可能是按 id 键控的对象（批量补物品）。 */
function parseCatalogItems(body: unknown): CatalogEntry[] {
  const items = (body as { items?: unknown } | null)?.items
  const entries: CatalogEntry[] = []

  if (Array.isArray(items)) {
    for (const raw of items) {
      const entry = parseCatalogItem(raw)
      if (entry) entries.push(entry)
    }
    return entries
  }

  if (typeof items === 'object' && items !== null) {
    for (const [key, raw] of Object.entries(items)) {
      const entry = parseCatalogItem(raw, Number(key))
      if (entry) entries.push(entry)
    }
  }

  return entries
}

export function createApiClient(fetchImpl: FetchLike = fetch): ApiClient {
  async function requestJson<T>(key: string, url: string, page?: number): Promise<T> {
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
    return body as T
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
      const body: AuctionHouseResponse = await requestJson<AuctionHouseResponse>(key, url, page)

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

  async function fetchCatalog(key: string): Promise<CatalogEntry[]> {
    const entries: CatalogEntry[] = []
    const seen = new Set<number>()

    // 类目之间串行：一次目录建立只发生一次，不值得为省几秒并发打满配额。
    for (const category of CATALOG_CATEGORIES) {
      const body = await requestJson<{ items?: unknown }>(key, `${API_BASE}/torn/items?cat=${category}`)
      for (const entry of parseCatalogItems(body)) {
        if (seen.has(entry.itemId)) continue
        seen.add(entry.itemId)
        entries.push(entry)
      }
    }

    return entries
  }

  async function fetchItemsByIds(key: string, ids: number[]): Promise<CatalogEntry[]> {
    if (ids.length === 0) return []

    const unique = [...new Set(ids)]
    const entries: CatalogEntry[] = []

    for (let start = 0; start < unique.length; start += ITEMS_BATCH_SIZE) {
      const batch = unique.slice(start, start + ITEMS_BATCH_SIZE)
      const body = await requestJson<{ items?: unknown }>(key, `${API_BASE}/torn/${batch.join(',')}/items`)
      entries.push(...parseCatalogItems(body))
    }

    return entries
  }

  return { fetchOngoingListings, validateKey, fetchCatalog, fetchItemsByIds }
}
