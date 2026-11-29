// 物品目录状态：localStorage 长期缓存（不设 TTL）+ 未知 id 补全 + 手动重建。
import { ref, shallowRef, type Ref, type ShallowRef } from 'vue'
import { createApiClient } from '../api/client'
import { ApiError } from '../api/errors'
import { toCatalog, type Catalog, type CatalogEntry } from '../domain/catalog'
import { SLOT_CATEGORIES, type Listing, type SlotCategory } from '../domain/types'

/** 存储键与结构版本由架构约定固定；版本不匹配即整库重建。 */
export const CATALOG_STORAGE_KEY = 'tah.catalog'
export const CATALOG_VERSION = 1

export interface CatalogStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** 只暴露目录需要的两个请求，便于测试注入。 */
export interface CatalogSource {
  fetchCatalog(key: string): Promise<CatalogEntry[]>
  fetchItemsByIds(key: string, ids: number[]): Promise<CatalogEntry[]>
}

export interface CatalogState {
  catalog: ShallowRef<Catalog>
  /** 目录可用（槽位筛选才有意义）。重建期间为 false。 */
  ready: Ref<boolean>
  /** 快照里每个武器 itemId 都已收录槽位；不完整时槽位筛选必须禁用并说明原因。 */
  complete: Ref<boolean>
  /** 快照里出现但目录未收录（补全失败或尚未补）的武器 itemId 数，去重后计数。 */
  missingCount: Ref<number>
  loading: Ref<boolean>
  error: Ref<ApiError | null>
  /** 首次需要时加载；随后补齐快照里目录不认识的武器 itemId。 */
  ensure: (key: string, listings: Listing[]) => Promise<void>
  /** 清空缓存并重新拉整库；失败时保留上一份可用目录。 */
  rebuild: (key: string) => Promise<void>
}

const SLOT_VALUES = new Set<string>(SLOT_CATEGORIES)

function defaultStore(): CatalogStore | null {
  return typeof localStorage === 'undefined' ? null : localStorage
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toApiError(caught: unknown): ApiError {
  return caught instanceof ApiError ? caught : new ApiError('unknown')
}

/** 校验持久化结构；任何一处不合法都返回 null，交由调用方整库重建。 */
function readCache(storage: CatalogStore | null): CatalogEntry[] | null {
  if (!storage) return null

  let raw: string | null
  try {
    raw = storage.getItem(CATALOG_STORAGE_KEY)
  } catch {
    return null
  }
  if (raw === null) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(parsed) || parsed.version !== CATALOG_VERSION || !isRecord(parsed.items)) return null

  const entries: CatalogEntry[] = []
  for (const [key, value] of Object.entries(parsed.items)) {
    const entry = parseStoredEntry(key, value)
    if (!entry) return null
    entries.push(entry)
  }

  // 空目录等于没缓存：否则所有槽位都会永远是 null。
  return entries.length > 0 ? entries : null
}

function parseStoredEntry(key: string, value: unknown): CatalogEntry | null {
  if (!isRecord(value)) return null

  const itemId = Number(key)
  if (!Number.isInteger(itemId) || itemId <= 0) return null
  if (value.itemId !== itemId) return null
  if (typeof value.name !== 'string' || value.name === '') return null
  if (value.subType !== null && typeof value.subType !== 'string') return null

  const slot = value.slot
  if (slot !== null && !(typeof slot === 'string' && SLOT_VALUES.has(slot))) return null

  return {
    itemId,
    name: value.name,
    subType: value.subType as string | null,
    slot: slot as SlotCategory | null,
  }
}

export function useCatalog(
  options: { source?: CatalogSource; storage?: CatalogStore | null } = {},
): CatalogState {
  const storage = options.storage === undefined ? defaultStore() : options.storage
  const source = options.source ?? createApiClient()

  const catalog = shallowRef<Catalog>(new Map())
  const ready = ref(false)
  const complete = ref(false)
  const missingCount = ref(0)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  /** 已尝试过读缓存；之后的重试只走网络。 */
  let cacheChecked = false
  /** 本会话已经请求过、但服务端没回来的 id，避免每次快照刷新都重问。 */
  const requested = new Set<number>()
  /** 最近一次 ensure 传入的快照条目，用于重建/补全后重新计算完整性。 */
  let lastListings: Listing[] = []

  /** 快照里出现、但目录还没有槽位归属的武器 itemId（去重）。 */
  function missingWeaponIds(listings: Listing[]): number[] {
    const missing = new Set<number>()
    for (const listing of listings) {
      if (listing.kind !== 'Weapon') continue
      if (catalog.value.has(listing.itemId)) continue
      missing.add(listing.itemId)
    }
    return [...missing]
  }

  /** ready 只说明目录非空；完整还要求快照里的每个武器 itemId 都收录了。 */
  function refreshCompleteness(): void {
    missingCount.value = missingWeaponIds(lastListings).length
    complete.value = ready.value && missingCount.value === 0
  }

  function adopt(entries: CatalogEntry[]): void {
    catalog.value = toCatalog(entries)
    ready.value = entries.length > 0
    refreshCompleteness()
  }

  function persist(): void {
    if (!storage) return
    const items: Record<string, CatalogEntry> = {}
    for (const [itemId, entry] of catalog.value) items[String(itemId)] = entry
    try {
      storage.setItem(CATALOG_STORAGE_KEY, JSON.stringify({ version: CATALOG_VERSION, items }))
    } catch {
      // 存不下（隐私模式 / 配额）不影响本次会话使用，静默降级为内存缓存。
    }
  }

  /** 全量拉取；空响应不覆盖已有目录。 */
  async function loadAll(key: string): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const entries = await source.fetchCatalog(key)
      if (entries.length === 0) return
      requested.clear()
      adopt(entries)
      persist()
    } catch (caught) {
      error.value = toApiError(caught)
    } finally {
      loading.value = false
    }
  }

  async function fillMissing(key: string, ids: number[]): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const entries = await source.fetchItemsByIds(key, ids)
      for (const id of ids) requested.add(id)
      if (entries.length === 0) return

      const merged = new Map(catalog.value)
      for (const entry of entries) merged.set(entry.itemId, entry)
      catalog.value = merged
      ready.value = true
      persist()
    } catch (caught) {
      // 补全失败不影响已有目录与列表，但完整性会因此为 false（见 finally）。
      error.value = toApiError(caught)
    } finally {
      refreshCompleteness()
      loading.value = false
    }
  }

  /** 快照里出现、目录不认识、本会话也还没问过的武器 id。 */
  function unknownWeaponIds(listings: Listing[]): number[] {
    const unknown: number[] = []
    const seen = new Set<number>()
    for (const listing of listings) {
      if (listing.kind !== 'Weapon') continue
      const { itemId } = listing
      if (catalog.value.has(itemId) || requested.has(itemId) || seen.has(itemId)) continue
      seen.add(itemId)
      unknown.push(itemId)
    }
    return unknown
  }

  async function ensure(key: string, listings: Listing[]): Promise<void> {
    if (loading.value) {
      // 加载/补全进行中：记下最新快照，等本轮结束时的 refreshCompleteness 使用。
      lastListings = listings
      return
    }
    lastListings = listings

    if (!cacheChecked) {
      cacheChecked = true
      const cached = readCache(storage)
      if (cached) adopt(cached)
    }

    if (!ready.value) {
      if (!key) return
      await loadAll(key)
      if (!ready.value) return
    }

    // 快照可能换了：先按最新条目重算完整性，再决定是否还要补 id。
    refreshCompleteness()

    const unknown = unknownWeaponIds(listings)
    if (unknown.length === 0 || !key) return
    await fillMissing(key, unknown)
  }

  async function rebuild(key: string): Promise<void> {
    if (loading.value) return

    const previous = catalog.value
    const wasReady = ready.value
    cacheChecked = true
    requested.clear()
    ready.value = false

    loading.value = true
    error.value = null
    try {
      const entries = await source.fetchCatalog(key)
      if (entries.length === 0) {
        // 拿不到任何目录：恢复上一份，不让筛选凭空失效。
        catalog.value = previous
        ready.value = wasReady
        return
      }
      adopt(entries)
      persist()
    } catch (caught) {
      error.value = toApiError(caught)
      catalog.value = previous
      ready.value = wasReady
    } finally {
      refreshCompleteness()
      loading.value = false
    }
  }

  return { catalog, ready, complete, missingCount, loading, error, ensure, rebuild }
}
