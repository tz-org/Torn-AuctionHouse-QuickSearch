// PROTOTYPE 列表状态：三个变体共用的取数、时钟与跳转页码。
// 只共享状态，不共享布局容器。
import { computed, ref } from 'vue'
import { listingsOfKind, type Kind } from './fixture'
import { pageOf } from './format'
import { useNow } from './useNow'

export function useListingPage(initialKind: Kind = 'Weapon') {
  const now = useNow()
  const kind = ref<Kind>(initialKind)
  const showExpired = ref(false)

  const all = computed(() => listingsOfKind(kind.value))
  const live = computed(() => all.value.filter((l) => l.endTime > now.value))
  const visible = computed(() => (showExpired.value ? all.value : live.value))
  const indexById = computed(() => new Map(live.value.map((l, index) => [l.id, index])))
  const pageById = computed(() => new Map(live.value.map((l, index) => [l.id, pageOf(index)])))
  const expiredCount = computed(() => all.value.length - live.value.length)

  function countOf(target: Kind): number {
    return listingsOfKind(target).filter((l) => l.endTime > now.value).length
  }

  return { now, kind, showExpired, all, live, visible, indexById, pageById, expiredCount, countOf }
}
