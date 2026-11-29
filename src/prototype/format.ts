// PROTOTYPE 展示函数：迷你、无副作用，三个变体共用。成型后迁入领域核心。
import type { Rarity } from './fixture'

const pad = (n: number) => String(n).padStart(2, '0')

/** price：千位分隔符，不缩写，按 JS safe integer 处理。 */
export function formatPrice(price: number): string {
  return price.toLocaleString('en-US')
}

/** quality：最多两位小数，去掉无意义尾零。 */
export function formatQuality(quality: number | null): string {
  if (quality === null) return '—'
  const text = quality.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
  return `${text}%`
}

/** 剩余时长：按量级选单位，最高到天。 */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (d > 0) return `${d}天 ${pad(h)}:${pad(m)}`
  if (h > 0) return m > 0 ? `${h}小时 ${pad(m)}分` : `${h}小时`
  if (m > 0) return sec > 0 ? `${m}分 ${pad(sec)}秒` : `${m}分`
  return `${sec}秒`
}

/** 剩余时间：不到结束时刻即「已结束」。 */
export function formatTimeLeft(endTime: number, now: number): string {
  if (endTime <= now) return '已结束'
  return formatDuration(endTime - now)
}

/** 数据年龄：从快照时刻到当前时刻。 */
export function formatSnapshotAge(now: number, snapshotAt: number): string {
  const seconds = Math.max(0, now - snapshotAt)
  if (seconds < 60) return '刚刚'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return minutes % 60 > 0 ? `${hours} 小时 ${minutes % 60} 分前` : `${hours} 小时前`
  return `${Math.floor(hours / 24)} 天前`
}

/** 游戏内页码：每页 10 条，从 1 起。 */
export function pageOf(eligibleIndex: number): number {
  return Math.floor(Math.max(0, eligibleIndex) / 10) + 1
}

/** 游戏内 start 偏移：每页 10 条，从 0 起。 */
export function startOffsetOf(eligibleIndex: number): number {
  return Math.floor(Math.max(0, eligibleIndex) / 10) * 10
}

/** 绝对时刻：本地时区 月-日 时:分。 */
export function formatClock(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000)
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** rarity 标签：null 是合法取值，显示为「无」。 */
export function rarityLabel(rarity: Rarity): string {
  return rarity ?? '无'
}
