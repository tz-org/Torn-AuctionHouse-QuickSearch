// 武器参考价推理：移植自 whiteknight 的 Python 定价实现（经 port_js.mjs 逐字验证）。
// 纯函数：无 I/O、无 DOM、无框架依赖，只读入参与模型。
import type { Listing } from './types'

export type ValuationStatus = 'idle' | 'loading' | 'ready' | 'error'

/** 参考价与强度指标；缺一不可。未覆盖 / 面板缺失 / 未知 bonus 时整体为 null。 */
export interface WeaponValuation {
  /** 参考价中位值。 */
  median: number
  p25: number
  p75: number
  /** 面板分位，已夹取到 [0, 1]。 */
  panelPercentile: number
  /** 标准口径 TTK。 */
  ttk: number
  /** ttk / ttk0 - 1，负值表示更快。 */
  ttkDelta: number
  /** 深水区：主特效 Red 且两条 bonus 同时存在，残差区间极宽（约 0.61x–1.27x）。 */
  deepWater: boolean
}

type PercentileTable = readonly (readonly [number, number])[]
type TierName = 'Yellow' | 'Orange' | 'Red'

/** 单条特效槽位；没有 bonus 时 type 为空串、value 为 0。 */
interface EffectSlot {
  type: string
  value: number
}

/** 面板的 damage / accuracy，均已确认非 null。 */
interface Panel {
  damage: number
  accuracy: number
}

/** 通过全部资格判定后的条目：型号、面板与两条特效槽位。 */
interface Eligible {
  mo: WeaponModel
  panel: Panel
  slots: readonly [EffectSlot, EffectSlot]
}

export interface WeaponModel {
  name: string
  cat: string
  dmP: PercentileTable
  acP: PercentileTable
  alpha: number
  or: number
  rd: number
  ef?: Record<string, number>
  u: number
  h: PercentileTable
  do: number
  ttkM: number
}

export interface ValuationEffect {
  name: string
  cls: string
  b1: number
  b2: number
  s1: number
  s2: number
  p1: PercentileTable
  p2: PercentileTable
  tiers: Partial<Record<'yellow' | 'orange' | 'red', readonly [number, number]>> | null
}

export interface ValuationCoefficients {
  b0: number
  time: number
  gu: number
  gh: PercentileTable
  v1p: number
  v2p: number
  pctl: number
  pctl50: number
  pctl80: number
  pctl95: number
  orap: number
  redp: number
  redlift: number
  duallift: number
  dualp: number
  dualp60: number
  dualp80: number
  dualp90: number
  dualO: number
  dualR: number
  dout: number
  doutp2: number
  wpair: number
  v1p50: number
  v1p80: number
  v1p95: number
  v2p50: number
  v2p80: number
  v2p95: number
}

export interface ValuationTtk {
  b0: number
  dmg: number
  acc: number
  dmg2: number
  acc2: number
  dac: number
  e12: number
  eo: number
  er: number
  p12: Record<string, number>
  model: Record<string, number>
  eff: Record<string, readonly number[]>
}

export interface ValuationResidual {
  p10: number
  p25: number
  p50: number
  p75: number
  p90: number
}

/** 静态模型资产；结构与 `scripts/export-valuation-model.mjs` 的输出一一对应。 */
export interface ValuationModel {
  schema: 1
  version: string
  baseline: string
  sourceHash: string
  weeks: number
  n: number
  r2Recent: number
  coef: ValuationCoefficients
  ttk: ValuationTtk
  resid: ValuationResidual
  residSeg: Record<string, ValuationResidual>
  effpct: Record<string, PercentileTable>
  duals: Record<string, number>
  weak: string[]
  models: WeaponModel[]
  effects: ValuationEffect[]
}

const RANK: Record<TierName, number> = { Yellow: 1, Orange: 2, Red: 3 }
const TIER_KEYS = ['red', 'orange', 'yellow'] as const
const TIER_LABEL: Record<(typeof TIER_KEYS)[number], TierName> = {
  red: 'Red',
  orange: 'Orange',
  yellow: 'Yellow',
}

/** 线性插值取经验分位；两端外夹取到边界值。逐字移植自源实现 `_valPct`。 */
function valuePercentile(pairs: PercentileTable | undefined, v: number): number {
  if (!pairs || !pairs.length) return 0.5
  if (v <= pairs[0][0]) return pairs[0][1]
  if (v >= pairs[pairs.length - 1][0]) return pairs[pairs.length - 1][1]
  let lo = 0
  let hi = pairs.length - 1
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1
    if (pairs[mid][0] <= v) lo = mid
    else hi = mid
  }
  const [x0, p0] = pairs[lo]
  const [x1, p1] = pairs[hi]
  return x1 > x0 ? p0 + ((p1 - p0) * (v - x0)) / (x1 - x0) : p0
}

/** 数值落档；区间外取最近档位起点。逐字移植自源实现 `tierOf`。 */
function tierOf(effects: Map<string, ValuationEffect>, name: string, v: number): TierName | null {
  const effect = effects.get(name)
  if (!name || !effect || !v) return null
  const tiers = effect.tiers
  if (!tiers) return null
  for (const key of TIER_KEYS) {
    const range = tiers[key]
    if (range && range[0] <= v && v <= range[1]) return TIER_LABEL[key]
  }
  // 部分特效缺少某些档位（如只有 orange / yellow）：只按实际存在的档位找最近者。
  const keys = Object.keys(tiers) as Array<keyof typeof tiers>
  const closest = keys.sort((a, b) => Math.abs(v - tiers[a]![0]) - Math.abs(v - tiers[b]![0]))
  return closest.length > 0 ? TIER_LABEL[closest[0] as (typeof TIER_KEYS)[number]] : null
}

/** TTK 代理式：对数尺度线性组合。逐字移植自源实现 `ttkOf`。 */
function ttkOf(
  model: ValuationModel,
  mo: WeaponModel,
  panel: Panel,
  slots: readonly [EffectSlot, EffectSlot],
  effects: Map<string, ValuationEffect>,
): number {
  const P = model.ttk
  const { damage: dmg, accuracy: acc } = panel
  const [{ type: e1, value: b1 }, { type: e2, value: b2 }] = slots
  let z =
    P.b0 +
    (P.model[mo.name] || 0) +
    P.dmg * dmg +
    P.acc * acc +
    P.dmg2 * dmg * dmg +
    P.acc2 * acc * acc +
    P.dac * dmg * acc
  const lnBase = z
  for (const [e, v] of [
    [e1, b1],
    [e2, b2],
  ] as const) {
    if (!e || !P.eff[e]) continue
    const c = P.eff[e]
    const vn = v / 100
    z += c[0] + c[1] * vn + (c[2] || 0) * vn * vn + (c[3] || 0) * lnBase
  }
  if (e1 && e2) {
    z += (P.e12 || 0) * (b1 / 100) * (b2 / 100)
    const pk = [e1, e2].sort().join('|')
    if (P.p12 && P.p12[pk]) z += P.p12[pk]
  }
  const nO =
    (e1 && tierOf(effects, e1, b1) === 'Orange' ? 1 : 0) + (e2 && tierOf(effects, e2, b2) === 'Orange' ? 1 : 0)
  const nR = (e1 && tierOf(effects, e1, b1) === 'Red' ? 1 : 0) + (e2 && tierOf(effects, e2, b2) === 'Red' ? 1 : 0)
  z += nO * (P.eo || 0) + nR * (P.er || 0)
  return Math.exp(z)
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/** 单条推理主流程。逐字移植自源实现 `estimate`，仅做类型化与命名清理。 */
function estimate(
  mo: WeaponModel,
  panel: Panel,
  slots: readonly [EffectSlot, EffectSlot],
  model: ValuationModel,
  effects: Map<string, ValuationEffect>,
): WeaponValuation {
  const { damage, accuracy } = panel
  const [{ type: e1, value: b1 }, { type: e2, value: b2 }] = slots
  const coef = model.coef

  const pctl = clamp01((valuePercentile(mo.dmP, damage) + valuePercentile(mo.acP, accuracy)) / 2)

  const t1 = tierOf(effects, e1, b1)
  const t2 = tierOf(effects, e2, b2)
  let tierT: TierName | null
  let eMain: string
  let bMain: number
  if ((RANK[t2 as TierName] || 0) > (RANK[t1 as TierName] || 0)) {
    tierT = t2
    eMain = e2
    bMain = b2
  } else {
    tierT = t1
    eMain = e1
    bMain = b1
  }

  const e1Def = e1 ? effects.get(e1) : undefined
  const e2Def = e2 ? effects.get(e2) : undefined
  const func1 = !!(e1 && e1Def?.cls === 'func')
  const func2 = !!(e2 && e2Def?.cls === 'func')
  const q1 = e1Def ? valuePercentile(e1Def.p1, b1) : 0
  const q2 = e2Def ? valuePercentile(e2Def.p2, b2) : 0

  const ttk = ttkOf(model, mo, panel, slots, effects)
  const ttk0 = ttkOf(
    model,
    mo,
    panel,
    [
      { type: '', value: 0 },
      { type: '', value: 0 },
    ],
    effects,
  )
  const u = mo.ttkM ? Math.log(ttk) - Math.log(mo.ttkM) : 0

  let tt = (coef.gu || 0) * u
  for (const [k, v] of coef.gh || []) tt += v * Math.max(0, -(u + k))
  tt += (mo.u || 0) * u
  for (const [k, v] of mo.h || []) tt += v * Math.max(0, -(u + k))

  let lp =
    coef.b0 +
    mo.alpha +
    tt +
    (eMain ? mo.ef?.[eMain] || 0 : 0) +
    coef.pctl * pctl +
    coef.pctl50 * Math.max(0, pctl - 0.5) +
    coef.pctl80 * Math.max(0, pctl - 0.8) +
    coef.pctl95 * Math.max(0, pctl - 0.95) +
    coef.time * model.weeks +
    (e1Def ? e1Def.b1 + e1Def.s1 * q1 : 0) +
    (e2Def ? e2Def.b2 + e2Def.s2 * q2 : 0)
  if (func1) {
    lp +=
      coef.v1p50 * Math.max(0, q1 - 0.5) +
      coef.v1p80 * Math.max(0, q1 - 0.8) +
      coef.v1p95 * Math.max(0, q1 - 0.95)
  }
  if (func2) {
    lp +=
      coef.v2p50 * Math.max(0, q2 - 0.5) +
      coef.v2p80 * Math.max(0, q2 - 0.8) +
      coef.v2p95 * Math.max(0, q2 - 0.95)
  }

  if (tierT === 'Orange') lp += coef.orap + (mo.or || 0)
  else if (tierT === 'Red') lp += coef.redp + (mo.rd || 0) + (coef.redlift || 0)

  if (eMain && bMain > 0) {
    const tbl = model.effpct?.[eMain]
    let pc: number | null = null
    if (tbl) {
      let lo = 0
      let hi = tbl.length - 1
      let best = -1
      while (lo <= hi) {
        const mid = (lo + hi) >> 1
        if (tbl[mid][0] <= bMain) {
          best = mid
          lo = mid + 1
        } else {
          hi = mid - 1
        }
      }
      if (best >= 0) pc = tbl[best][1]
    }
    if (pc !== null && pc > 0.94) {
      const w = Math.min(1, (pc - 0.94) / 0.06)
      if (tierT === 'Yellow') lp += w * (coef.orap + (mo.or || 0))
      else if (tierT === 'Orange') {
        lp += w * (coef.redp - coef.orap + ((mo.rd || 0) - (mo.or || 0)) + (coef.redlift || 0))
      }
    }
  }

  if (e1 && e2) {
    lp +=
      coef.dualp +
      (coef.dualp60 || 0) * Math.max(0, pctl - 0.6) +
      (coef.dualp80 || 0) * Math.max(0, pctl - 0.8) +
      (coef.dualp90 || 0) * Math.max(0, pctl - 0.9) +
      (tierT === 'Orange' ? coef.dualO : 0) +
      (tierT === 'Red' ? coef.dualR : 0) +
      (model.duals?.[[e1, e2].sort().join('+')] || 0)
  }
  if (e1 && e2 && !func1 && !func2) {
    lp += (coef.dout || 0) + (coef.doutp2 || 0) * pctl + (mo.do || 0)
    if (model.weak.includes(e1) || model.weak.includes(e2)) lp += coef.wpair || 0
  }

  const median = Math.exp(lp)
  const seg = model.residSeg?.[`${tierT || 'None'}|${e1 && e2 ? 1 : 0}`] || model.resid
  return {
    median,
    p25: median * Math.exp(seg.p25),
    p75: median * Math.exp(seg.p75),
    panelPercentile: pctl,
    ttk,
    ttkDelta: ttk / ttk0 - 1,
    deepWater: tierT === 'Red' && !!e1 && !!e2,
  }
}

function indexModel(model: ValuationModel): {
  models: Map<string, WeaponModel>
  effects: Map<string, ValuationEffect>
} {
  return {
    models: new Map(model.models.map((entry) => [entry.name, entry])),
    effects: new Map(model.effects.map((entry) => [entry.name, entry])),
  }
}

/**
 * 资格判定：两个入口共用，避免规则漂移。返回 null 表示不给估值：
 * 非武器、damage/accuracy 缺失、型号未收录、任一 bonus 类型未收录、
 * bonus 超过两条、bonus 数值非有限数。
 */
function eligibilityOf(
  listing: Listing,
  models: Map<string, WeaponModel>,
  effects: Map<string, ValuationEffect>,
): Eligible | null {
  if (listing.kind !== 'Weapon') return null
  const { damage, accuracy } = listing.stats
  if (damage === null || accuracy === null) return null
  if (listing.bonuses.length > 2) return null

  const mo = models.get(listing.name)
  if (!mo) return null
  for (const bonus of listing.bonuses) {
    if (!effects.has(bonus.type)) return null
    if (!Number.isFinite(bonus.value)) return null
  }

  const [first, second] = listing.bonuses
  return {
    mo,
    panel: { damage, accuracy },
    slots: [
      { type: first?.type ?? '', value: first?.value ?? 0 },
      { type: second?.type ?? '', value: second?.value ?? 0 },
    ],
  }
}

/** 单条估值。返回 null 的规则见 `eligibilityOf`。 */
export function valuateWeapon(listing: Listing, model: ValuationModel): WeaponValuation | null {
  const { models, effects } = indexModel(model)
  const eligible = eligibilityOf(listing, models, effects)
  if (!eligible) return null
  return estimate(eligible.mo, eligible.panel, eligible.slots, model, effects)
}

/** 批量估值：只为有估值的条目建映射，跳过 null。 */
export function valuateListings(
  listings: readonly Listing[],
  model: ValuationModel,
): Map<number, WeaponValuation> {
  const { models, effects } = indexModel(model)
  const result = new Map<number, WeaponValuation>()
  for (const listing of listings) {
    const eligible = eligibilityOf(listing, models, effects)
    if (!eligible) continue
    result.set(listing.id, estimate(eligible.mo, eligible.panel, eligible.slots, model, effects))
  }
  return result
}
