// PROTOTYPE 每秒推进的真实时钟：剩余时间以它为基准，不用快照时刻。
import { onBeforeUnmount, onMounted, ref } from 'vue'

export function useNow() {
  const now = ref(Math.floor(Date.now() / 1000))
  let timer: number | undefined

  onMounted(() => {
    now.value = Math.floor(Date.now() / 1000)
    timer = window.setInterval(() => {
      now.value = Math.floor(Date.now() / 1000)
    }, 1000)
  })

  onBeforeUnmount(() => {
    if (timer !== undefined) window.clearInterval(timer)
  })

  return now
}
