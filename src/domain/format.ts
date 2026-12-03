// 展示函数：无副作用，页面与测试共用。数值精度规则集中在这里。
import type { Rarity } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

/** 最多两位小数，去掉无意义尾零。数值类字段共用同一套写法。 */
function trim2(value: number): string {
  return value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

/** price：千位分隔符，不缩写，按 JS safe integer 处理。 */
export function formatPrice(price: number): string {
  return price.toLocaleString('en-US')
}

/** quality：最多两位小数，去掉无意义尾零。 */
export function formatQuality(quality: number | null): string {
  if (quality === null) return '—'
  return `${trim2(quality)}%`
}

/** damage / accuracy / armor：与 quality 同样的精度，但不带百分号。 */
export function formatStat(value: number | null): string {
  if (value === null) return '—'
  return trim2(value)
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

/** 页头「数据截至 HH:MM」用的短时刻，本地时区。 */
export function formatTimeOfDay(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** rarity 标签：null 是合法取值，显示为「无」。 */
export function rarityLabel(rarity: Rarity): string {
  return rarity ?? '无'
}

/** 玩家主页：Torn 用 XID 定位，id 即游戏内用户编号。 */
export function profileUrl(playerId: number): string {
  return `https://www.torn.com/profiles.php?XID=${playerId}`
}

/** 参考价中位值：四舍五入到整数，带千位分隔符，不缩写。 */
export function formatReferencePrice(value: number): string {
  return formatPrice(Math.round(value))
}

/** 参考价区间：两端都是完整千位分隔数字，中间用 en dash。 */
export function formatReferenceRange(p25: number, p75: number): string {
  return `${formatReferencePrice(p25)} – ${formatReferencePrice(p75)}`
}

/** 面板分位：一位小数、去尾零，带 P 前缀。 */
export function formatPanelPercentile(percentile: number): string {
  const pct = (percentile * 100).toFixed(1).replace(/\.0$/, '')
  return `P${pct}`
}

/** 标准口径 TTK：两位小数，恒定保留两位。 */
export function formatTtk(ttk: number): string {
  return ttk.toFixed(2)
}

/** TTK 降幅：一位小数、去尾零；负号用 U+2212，零不带符号。 */
export function formatTtkDelta(delta: number): string {
  const pct = Math.round(delta * 100 * 10) / 10
  if (pct === 0) return '0%'
  const sign = pct > 0 ? '+' : '−'
  const magnitude = Math.abs(pct).toFixed(1).replace(/\.0$/, '')
  return `${sign}${magnitude}%`
}

/** 模型基线：原样返回日期，前缀由调用处决定。 */
export function formatModelBaseline(baseline: string): string {
  return baseline
}
