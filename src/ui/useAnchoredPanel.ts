// 下拉弹层的定位与关闭逻辑：贴住触发器、空间不够就翻到上方、
// 滚出视口或点到外面就收起。弹层统一 teleport 到 body，避免被面板的 overflow 裁剪。
import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

export interface PanelPosition {
  left: number
  top: number
  width: number
  maxHeight: number
}

const PANEL_MAX_HEIGHT = 264
const VIEWPORT_GAP = 8

export function useAnchoredPanel(anchor: Ref<HTMLElement | undefined>, panel: Ref<HTMLElement | undefined>) {
  const open = ref(false)
  const pos = ref<PanelPosition>({ left: 0, top: 0, width: 0, maxHeight: PANEL_MAX_HEIGHT })

  function place(minWidth = 0) {
    const rect = anchor.value?.getBoundingClientRect()
    if (!rect) return
    const width = Math.max(180, minWidth, rect.width)
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_GAP
    const spaceAbove = rect.top - VIEWPORT_GAP
    const openUp = spaceBelow < 140 && spaceAbove > spaceBelow
    const maxHeight = Math.max(80, Math.min(PANEL_MAX_HEIGHT, openUp ? spaceAbove : spaceBelow))
    pos.value = {
      left: Math.max(VIEWPORT_GAP, Math.min(rect.left, window.innerWidth - width - VIEWPORT_GAP)),
      top: openUp ? Math.max(VIEWPORT_GAP, rect.top - maxHeight) : rect.bottom + 4,
      width,
      maxHeight,
    }
  }

  function onPointerDown(event: PointerEvent) {
    if (!open.value) return
    const target = event.target as Node
    if (anchor.value?.contains(target) || panel.value?.contains(target)) return
    open.value = false
  }

  // 弹层内部滚动不应该把自己关掉，只处理外部滚动。
  function onScroll(event: Event) {
    if (!open.value) return
    if (panel.value?.contains(event.target as Node)) return
    open.value = false
  }

  function close() {
    open.value = false
  }

  onMounted(() => {
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
  })

  onBeforeUnmount(() => {
    document.removeEventListener('pointerdown', onPointerDown, true)
    window.removeEventListener('scroll', onScroll, true)
    window.removeEventListener('resize', close)
  })

  return { open, pos, place, close }
}
