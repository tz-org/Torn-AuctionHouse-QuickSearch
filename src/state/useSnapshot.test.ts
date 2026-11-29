import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/errors'
import type { Snapshot } from '../domain/types'
import { useSnapshot, type SnapshotLoader } from './useSnapshot'

function snapshot(generatedAt: number, ids: number[] = [1]): Snapshot {
  return {
    generatedAt,
    listings: ids.map((id) => ({
      id,
      itemId: 1,
      uid: id,
      name: 'Axe',
      kind: 'Weapon',
      subType: null,
      slot: null,
      rarity: null,
      bonuses: [],
      quality: 100,
      stats: { damage: null, accuracy: null, armor: null },
      price: 0,
      bids: 0,
      seller: { id: 1, name: 'seller' },
      buyer: null,
      endTime: generatedAt + id,
    })),
  }
}

function loader(...results: Array<Snapshot | Error>): SnapshotLoader & { calls: number } {
  let index = 0
  const fetchOngoingListings = vi.fn(async () => {
    const result = results[Math.min(index, results.length - 1)]
    index += 1
    if (result instanceof Error) throw result
    return result
  })
  return { fetchOngoingListings, get calls() {
    return fetchOngoingListings.mock.calls.length
  } }
}

describe('快照：加载', () => {
  it('首次加载写入快照，不产生刷新提示', async () => {
    const client = loader(snapshot(1000))
    const state = useSnapshot(client)

    await state.load('key')

    expect(state.snapshot.value?.generatedAt).toBe(1000)
    expect(state.notice.value).toBeNull()
    expect(state.status.value).toBe('ready')
  })

  it('加载中报告已加载条数与页码', async () => {
    const client: SnapshotLoader = {
      async fetchOngoingListings(_key, onProgress) {
        onProgress?.(120, 2)
        onProgress?.(240, 3)
        return snapshot(1000)
      },
    }
    const state = useSnapshot(client)

    await state.load('key')

    expect(state.loaded.value).toBe(240)
    expect(state.page.value).toBe(3)
  })

  it('加载失败留下可分类的错误，快照不被清空', async () => {
    const client = loader(snapshot(1000), new ApiError('network', { page: 4 }))
    const state = useSnapshot(client)
    await state.load('key')

    await state.refresh('key')

    expect(state.error.value?.kind).toBe('network')
    expect(state.error.value?.page).toBe(4)
    expect(state.snapshot.value?.generatedAt).toBe(1000)
  })
})

describe('快照：刷新语义', () => {
  it('auctionhouse_timestamp 相同 → 提示数据未更新，且不替换快照', async () => {
    const first = snapshot(1000, [1])
    const client = loader(first, snapshot(1000, [2]))
    const state = useSnapshot(client)
    await state.load('key')

    await state.refresh('key')

    expect(state.notice.value).toBe('unchanged')
    expect(state.snapshot.value).toBe(first)
    expect(state.snapshot.value?.listings.map((l) => l.id)).toEqual([1])
  })

  it('auctionhouse_timestamp 不同 → 替换快照并提示已有新数据', async () => {
    const client = loader(snapshot(1000, [1]), snapshot(2000, [2]))
    const state = useSnapshot(client)
    await state.load('key')

    await state.refresh('key')

    expect(state.notice.value).toBe('updated')
    expect(state.snapshot.value?.generatedAt).toBe(2000)
    expect(state.snapshot.value?.listings.map((l) => l.id)).toEqual([2])
  })

  it('刷新进行中禁止重复触发', async () => {
    let release: (value: Snapshot) => void = () => {}
    const pending = new Promise<Snapshot>((resolve) => {
      release = resolve
    })
    const fetchOngoingListings = vi.fn(() => pending)
    const state = useSnapshot({ fetchOngoingListings })

    const first = state.refresh('key')
    const second = state.refresh('key')
    release(snapshot(1000))
    await Promise.all([first, second])

    expect(fetchOngoingListings).toHaveBeenCalledTimes(1)
  })
})
