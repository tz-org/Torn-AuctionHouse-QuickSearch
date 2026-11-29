// 快照状态：全量拉取、进度、错误与「刷新是否真的拿到新数据」的判定。
import { computed, ref, shallowRef, type Ref } from 'vue'
import { ApiError } from '../api/errors'
import { createApiClient } from '../api/client'
import type { Snapshot } from '../domain/types'

export type SnapshotStatus = 'idle' | 'loading' | 'ready' | 'error'
/** unchanged：服务端返回同一份冻结快照；updated：确实拿到了新快照。 */
export type SnapshotNotice = 'unchanged' | 'updated' | null

/** 只暴露快照拉取这一个能力，便于测试注入。 */
export interface SnapshotLoader {
  fetchOngoingListings(
    key: string,
    onProgress?: (loaded: number, page: number) => void,
  ): Promise<Snapshot>
}

export interface SnapshotState {
  snapshot: Ref<Snapshot | null>
  status: Ref<SnapshotStatus>
  error: Ref<ApiError | null>
  notice: Ref<SnapshotNotice>
  loaded: Ref<number>
  page: Ref<number>
  loading: Ref<boolean>
  load: (key: string) => Promise<void>
  refresh: (key: string) => Promise<void>
}

export function useSnapshot(loader: SnapshotLoader = createApiClient()): SnapshotState {
  // 快照是几百条只读数据，用 shallowRef 避免逐条做响应式代理。
  const snapshot = shallowRef<Snapshot | null>(null)
  const status = ref<SnapshotStatus>('idle')
  const error = ref<ApiError | null>(null)
  const notice = ref<SnapshotNotice>(null)
  const loaded = ref(0)
  const page = ref(0)
  const loading = computed(() => status.value === 'loading')

  async function fetchSnapshot(key: string): Promise<void> {
    // 刷新进行中禁止重复触发：一次刷新就是一次全量重拉。
    if (status.value === 'loading') return

    status.value = 'loading'
    error.value = null
    notice.value = null
    loaded.value = 0
    page.value = 0

    try {
      const next = await loader.fetchOngoingListings(key, (count, currentPage) => {
        loaded.value = count
        page.value = currentPage
      })

      const previous = snapshot.value
      if (previous === null) {
        snapshot.value = next
        notice.value = null
      } else if (previous.generatedAt === next.generatedAt) {
        // 服务端冻结快照未推进：保留旧快照，页头时刻不更新。
        notice.value = 'unchanged'
      } else {
        snapshot.value = next
        notice.value = 'updated'
      }
      status.value = 'ready'
    } catch (caught) {
      error.value = caught instanceof ApiError ? caught : new ApiError('unknown')
      status.value = 'error'
    }
  }

  return {
    snapshot,
    status,
    error,
    notice,
    loaded,
    page,
    loading,
    load: fetchSnapshot,
    refresh: fetchSnapshot,
  }
}
