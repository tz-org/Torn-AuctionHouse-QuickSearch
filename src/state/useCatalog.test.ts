import { describe, expect, it, vi } from 'vitest'
import type { CatalogEntry } from '../domain/catalog'
import type { Listing } from '../domain/types'
import { ApiError } from '../api/errors'
import { CATALOG_STORAGE_KEY, CATALOG_VERSION, useCatalog, type CatalogSource, type CatalogStore } from './useCatalog'

function entry(overrides: Partial<CatalogEntry> = {}): CatalogEntry {
  return { itemId: 8, name: 'Axe', subType: 'Clubbing', slot: 'Primary', ...overrides }
}

function listing(overrides: Partial<Listing> = {}): Listing {
  return {
    id: 596725,
    itemId: 8,
    uid: 22129088572,
    name: 'Axe',
    kind: 'Weapon',
    subType: 'Clubbing',
    slot: null,
    rarity: 'yellow',
    bonuses: [{ type: 'Plunder', value: 22 }],
    quality: 105.92,
    stats: { damage: 40.81, accuracy: 55.78, armor: null },
    price: 126000002,
    bids: 8,
    seller: { id: 4492509, name: 'PrimeLucifer' },
    buyer: { id: 1821105, name: 'pawl' },
    endTime: 1795939123,
    ...overrides,
  }
}

/** 内存版 localStorage：测试只验证读写逻辑，不验证浏览器语义。 */
function memoryStore(initial?: string): CatalogStore & { data: Map<string, string> } {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set(CATALOG_STORAGE_KEY, initial)
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

function stored(entries: CatalogEntry[], version = CATALOG_VERSION): string {
  return JSON.stringify({ version, items: Object.fromEntries(entries.map((item) => [String(item.itemId), item])) })
}

function source(overrides: Partial<CatalogSource> = {}) {
  return {
    fetchCatalog: vi.fn(async () => [entry()]),
    fetchItemsByIds: vi.fn(async (_key: string, ids: number[]) => ids.map((id) => entry({ itemId: id, name: `Item ${id}` }))),
    ...overrides,
  }
}

describe('物品目录状态：首次加载', () => {
  it('缓存命中时不发网络请求', async () => {
    const store = memoryStore(stored([entry()]))
    const fetcher = source()

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [listing({ itemId: 8 })])

    expect(fetcher.fetchCatalog).not.toHaveBeenCalled()
    expect(state.ready.value).toBe(true)
    expect(state.catalog.value.get(8)?.slot).toBe('Primary')
  })

  it('无缓存时拉目录并写入 localStorage', async () => {
    const store = memoryStore()
    const fetcher = source({ fetchCatalog: vi.fn(async () => [entry({ itemId: 8, slot: 'Melee' })]) })

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [listing({ itemId: 8 })])

    expect(fetcher.fetchCatalog).toHaveBeenCalledTimes(1)
    expect(state.ready.value).toBe(true)
    expect(JSON.parse(store.data.get(CATALOG_STORAGE_KEY) ?? '{}')).toEqual({
      version: CATALOG_VERSION,
      items: { '8': entry({ itemId: 8, slot: 'Melee' }) },
    })
  })

  it('加载本身失败时报错但 ready 保持 false，且不写缓存', async () => {
    const store = memoryStore()
    const fetcher = source({
      fetchCatalog: vi.fn(async () => {
        throw new ApiError('network')
      }),
    })

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [listing()])

    expect(state.ready.value).toBe(false)
    expect(state.error.value).toBeInstanceOf(ApiError)
    expect(store.data.has(CATALOG_STORAGE_KEY)).toBe(false)
  })
})

describe('物品目录状态：缓存失效', () => {
  it('版本不匹配时整库重建', async () => {
    const store = memoryStore(stored([entry()], CATALOG_VERSION - 1))
    const fetcher = source({ fetchCatalog: vi.fn(async () => [entry({ itemId: 42, name: 'Rifle', slot: 'Primary' })]) })

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [])

    expect(fetcher.fetchCatalog).toHaveBeenCalledTimes(1)
    expect(state.catalog.value.has(8)).toBe(false)
    expect(state.catalog.value.get(42)?.name).toBe('Rifle')
    expect(JSON.parse(store.data.get(CATALOG_STORAGE_KEY) ?? '{}').version).toBe(CATALOG_VERSION)
  })

  it('JSON 解析失败时整库重建', async () => {
    const store = memoryStore('{not json')
    const fetcher = source()

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [])

    expect(fetcher.fetchCatalog).toHaveBeenCalledTimes(1)
    expect(state.ready.value).toBe(true)
  })

  it('items 结构非法时整库重建', async () => {
    const store = memoryStore(JSON.stringify({ version: CATALOG_VERSION, items: { '8': { name: 42 } } }))
    const fetcher = source()

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [])

    expect(fetcher.fetchCatalog).toHaveBeenCalledTimes(1)
  })
})

describe('物品目录状态：未知 id 补全', () => {
  it('快照里出现目录不认识的武器时按 id 补全并合并回缓存', async () => {
    const store = memoryStore(stored([entry({ itemId: 8 })]))
    const fetchItemsByIds = vi.fn(async (_key: string, ids: number[]) =>
      ids.map((id) => entry({ itemId: id, name: `Item ${id}`, slot: 'Secondary' })),
    )
    const fetcher = source({ fetchItemsByIds })

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [listing({ itemId: 8 }), listing({ itemId: 99 })])

    expect(fetchItemsByIds).toHaveBeenCalledTimes(1)
    expect(fetchItemsByIds.mock.calls[0][1]).toEqual([99])
    expect(state.catalog.value.get(99)?.slot).toBe('Secondary')

    const persisted = JSON.parse(store.data.get(CATALOG_STORAGE_KEY) ?? '{}')
    expect(Object.keys(persisted.items).sort()).toEqual(['8', '99'])
  })

  it('已经补全过的 id 不再重复请求', async () => {
    const store = memoryStore(stored([entry({ itemId: 8 })]))
    const fetcher = source()

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [listing({ itemId: 99 })])
    await state.ensure('k', [listing({ itemId: 99 })])

    expect(fetcher.fetchItemsByIds).toHaveBeenCalledTimes(1)
  })

  it('补全失败时保留已有目录，只报告错误', async () => {
    const store = memoryStore(stored([entry({ itemId: 8 })]))
    const fetcher = source({
      fetchItemsByIds: vi.fn(async () => {
        throw new ApiError('rate-limited')
      }),
    })

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [listing({ itemId: 99 })])

    expect(state.ready.value).toBe(true)
    expect(state.catalog.value.get(8)?.slot).toBe('Primary')
    expect(state.error.value?.kind).toBe('rate-limited')
  })

  it('护甲不需要补全：护甲没有槽位概念', async () => {
    const store = memoryStore(stored([entry({ itemId: 8 })]))
    const fetcher = source()

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [listing({ itemId: 153, kind: 'Armor', name: 'Riot Body' })])

    expect(fetcher.fetchItemsByIds).not.toHaveBeenCalled()
  })
})

describe('物品目录状态：重建', () => {
  it('重建会重新拉目录、替换整库并刷新缓存', async () => {
    const store = memoryStore(stored([entry({ itemId: 8, name: 'Old Axe' })]))
    const fetcher = source({ fetchCatalog: vi.fn(async () => [entry({ itemId: 8, name: 'New Axe' })]) })

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [])
    await state.rebuild('k')

    expect(state.ready.value).toBe(true)
    expect(state.catalog.value.get(8)?.name).toBe('New Axe')
    expect(JSON.parse(store.data.get(CATALOG_STORAGE_KEY) ?? '{}').items['8'].name).toBe('New Axe')
  })

  it('重建失败时保留旧目录，槽位仍可用', async () => {
    // 无缓存：首次 ensure 走网络建库，rebuild 再失败。
    const store = memoryStore()
    let calls = 0
    const fetcher = source({
      fetchCatalog: vi.fn(async () => {
        calls += 1
        if (calls > 1) throw new ApiError('network')
        return [entry({ itemId: 8 })]
      }),
    })

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [])
    await state.rebuild('k')

    expect(state.ready.value).toBe(true)
    expect(state.catalog.value.get(8)?.slot).toBe('Primary')
    expect(state.error.value).toBeInstanceOf(ApiError)
  })

  it('没有任何目录时不 ready，但调用方仍可展示列表', async () => {
    const store = memoryStore()
    const fetcher = source({ fetchCatalog: vi.fn(async () => []) })

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [listing()])

    expect(state.ready.value).toBe(false)
    expect(state.catalog.value.size).toBe(0)
  })
})

describe('物品目录状态：完整性', () => {
  it('全部收录时完整', async () => {
    const store = memoryStore(stored([entry({ itemId: 8 })]))
    const fetcher = source()

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [listing({ itemId: 8 })])

    expect(state.ready.value).toBe(true)
    expect(state.complete.value).toBe(true)
    expect(state.missingCount.value).toBe(0)
  })

  it('补全成功后将未收录 id 计入目录，恢复完整', async () => {
    const store = memoryStore(stored([entry({ itemId: 8 })]))
    const fetcher = source({
      fetchItemsByIds: vi.fn(async (_key: string, ids: number[]) =>
        ids.map((id) => entry({ itemId: id, name: `Item ${id}` })),
      ),
    })

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [listing({ itemId: 8 }), listing({ id: 2, itemId: 99 })])

    expect(state.complete.value).toBe(true)
    expect(state.missingCount.value).toBe(0)
  })

  it('补全失败时目录不完整，报告去重后的缺失 id 数', async () => {
    const store = memoryStore(stored([entry({ itemId: 8 })]))
    const fetcher = source({
      fetchItemsByIds: vi.fn(async () => {
        throw new ApiError('rate-limited')
      }),
    })

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [
      listing({ itemId: 8 }),
      listing({ id: 2, itemId: 99 }),
      listing({ id: 3, itemId: 99 }),
      listing({ id: 4, itemId: 100 }),
    ])

    // 列表仍可展示，但槽位筛选必须知道有 2 个 itemId 没补上。
    expect(state.ready.value).toBe(true)
    expect(state.complete.value).toBe(false)
    expect(state.missingCount.value).toBe(2)
  })

  it('补全失败后，缺失 id 从后续快照消失时恢复完整', async () => {
    const store = memoryStore(stored([entry({ itemId: 8 })]))
    const fetcher = source({
      fetchItemsByIds: vi.fn(async () => {
        throw new ApiError('rate-limited')
      }),
    })

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [listing({ itemId: 8 }), listing({ id: 2, itemId: 99 })])
    expect(state.complete.value).toBe(false)

    await state.ensure('k', [listing({ itemId: 8 })])

    expect(state.complete.value).toBe(true)
    expect(state.missingCount.value).toBe(0)
  })

  it('补全失败后重建目录成功，恢复完整', async () => {
    const store = memoryStore(stored([entry({ itemId: 8 })]))
    const fetcher = source({
      fetchCatalog: vi.fn(async () => [entry({ itemId: 8 }), entry({ itemId: 99, name: 'Item 99' })]),
      fetchItemsByIds: vi.fn(async () => {
        throw new ApiError('network')
      }),
    })

    const state = useCatalog({ source: fetcher, storage: store })
    await state.ensure('k', [listing({ itemId: 8 }), listing({ id: 2, itemId: 99 })])
    expect(state.complete.value).toBe(false)
    expect(state.missingCount.value).toBe(1)

    await state.rebuild('k')

    expect(state.ready.value).toBe(true)
    expect(state.complete.value).toBe(true)
    expect(state.missingCount.value).toBe(0)
  })
})
