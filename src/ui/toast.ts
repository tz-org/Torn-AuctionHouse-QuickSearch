// 轻提示：原型里所有「未接入」反馈都走这里，替代组件库的 Message。
import { reactive } from 'vue'

export interface ToastItem {
  id: number
  text: string
}

export const toasts = reactive<ToastItem[]>([])

let seq = 0

export function toast(text: string) {
  const id = ++seq
  toasts.push({ id, text })
  window.setTimeout(() => {
    const index = toasts.findIndex((item) => item.id === id)
    if (index >= 0) toasts.splice(index, 1)
  }, 1900)
}

export function notImplemented(action: string) {
  toast(`原型：${action}未接入`)
}
