// 武器参考价与强度推理：纯函数、无 I/O、无 DOM、无框架依赖。
// 算法口径与 tz-org/whiteknight 的 estimator_api.py 逐位对齐。
import type { Bonus, Listing } from './types'

export const SUPPORTED_VALUATION_MODEL_VERSION = 1

export type EffectTier = 'Yellow' | 'Orange' | 'Red'

export type QuantilePair = readonly [number, number]

export interface EffectTiers {
  red?: readonly [number, number]
  orange?: readonly [number, number]
  yellow?: readonly [number, number]
}

export interface WeaponModelEntry {
  name: string
  alpha: number
  or: number
  rd: number
  u: number
  do: number
  ttkM: number
  h: QuantilePair[]
  ef: Record<string, number>
  dmP: QuantilePair[]
  acP: QuantilePair[]
}

export interface EffectModelEntry {
  name: string
  cls: 'func' | 'out'
  tiers: EffectTiers | null
  b1: number
  s1: number
  b2?: number
  s2?: number
  sz?: number
  sz2?: number
  sz3?: number
  vr?: QuantilePair | null
  fa?: number
  p1: QuantilePair[]
  p2?: QuantilePair[]
}

export interface ResidualQuantiles {
  p10: number
  p25: number
  p50: number
  p75: number
  p90: number
}

export interface RegressionCoef {
  b0: number
  time: number
  gu: number
  gh: QuantilePair[]
  dualH?: QuantilePair[]
  funcNoTtk?: boolean
  pctl: number
  pctl50: number
  pctl80: number
  pctl95: number
  pdiff?: number
  orap: number
  redp: number
  redlift?: number
  duallift?: number
  dualp: number
  dualp60?: number
  dualp80?: number
  dualp90?: number
  dualO: number
  dualR: number
  dout?: number
  doutp2?: number
  wpair?: number
  v1p50: number
  v1p80: number
  v1p95: number
  v2p50: number
  v2p80: number
  v2p95: number
}

export interface TtkSurrogate {
  b0: number
  dmg: number
  acc: number
  dmg2: number
  acc2: number
  dac: number
  e12?: number
  eo?: number
  er?: number
  p12: Record<string, number>
  model: Record<string, number>
  eff: Record<string, readonly number[]>
  specM?: Record<string, readonly [number, number]>
}

export interface ValuationModel {
  version: number
  baselineDate: string
  sourceHash: string
  weeks: number
  coef: RegressionCoef
  resid: ResidualQuantiles
  residSeg: Record<string, ResidualQuantiles>
  duals: Record<string, number>
  weakSet: ReadonlySet<string>
  ttk: TtkSurrogate
  effpct: Record<string, QuantilePair[]>
  modelsByName: ReadonlyMap<string, WeaponModelEntry>
  effectsByName: ReadonlyMap<string, EffectModelEntry>
}

export interface WeaponValuation {
  median: number
  p10: number
  p25: number
  p75: number
  p90: number
  /** 面板分位（0–1），damage 与 accuracy 分位均值。 */
  panelPct: number
  /** 标准口径 TTK（带 bonus）。 */
  ttk: number
  /** 本型号白板（无 bonus）标准口径 TTK。 */
  ttkWhiteboard: number
  /** TTK 降幅百分比：(1 - ttk / ttkWhiteboard) * 100。 */
  ttkReductionPct: number
  /** 相对型号中位 TTK 的对数位置：ln(ttk) - ln(ttkM)。 */
  ttkLogDelta: number
  primaryTier: EffectTier | null
  warnings: string[]
}

export type ModelValidationResult =
  | { ok: true; model: ValuationModel }
  | { ok: false; reason: 'unsupported-version' | 'invalid-format' }

const TIER_RANK: Record<EffectTier, number> = {
  Yellow: 1,
  Orange: 2,
  Red: 3,
}

const TIER_KEY_ORDER = ['red', 'orange', 'yellow'] as const
const TIER_KEY_MAP: Record<(typeof TIER_KEY_ORDER)[number], EffectTier> = {
  red: 'Red',
  orange: 'Orange',
  yellow: 'Yellow',
}

const DEEP_WATER_WARNING = 'M-15A4 极深水区(u<-0.40)存在市场天花板，模型中位价可能偏高约 1.5~2 倍'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isOptionalFiniteNumber(value: unknown): boolean {
  return value === undefined || isFiniteNumber(value)
}

function isQuantilePair(value: unknown): value is QuantilePair {
  return Array.isArray(value) && value.length === 2 && isFiniteNumber(value[0]) && isFiniteNumber(value[1])
}

function isQuantileTable(value: unknown, nonEmpty: boolean): value is QuantilePair[] {
  if (!Array.isArray(value)) return false
  if (nonEmpty && value.length === 0) return false
  for (const pair of value) {
    if (!isQuantilePair(pair)) return false
  }
  return true
}

function isFiniteNumberRecord(value: unknown): value is Record<string, number> {
  if (!isRecord(value)) return false
  for (const v of Object.values(value)) {
    if (!isFiniteNumber(v)) return false
  }
  return true
}

function isResidualQuantiles(value: unknown): value is ResidualQuantiles {
  if (!isRecord(value)) return false
  return (
    isFiniteNumber(value.p10) &&
    isFiniteNumber(value.p25) &&
    isFiniteNumber(value.p50) &&
    isFiniteNumber(value.p75) &&
    isFiniteNumber(value.p90)
  )
}

function isValidEffectTiers(value: unknown): value is EffectTiers | null {
  if (value === null || value === undefined) return true
  if (!isRecord(value)) return false
  for (const key of TIER_KEY_ORDER) {
    const range = value[key]
    if (range !== undefined && !isQuantilePair(range)) return false
  }
  return true
}

function isValidWeaponModel(value: unknown): value is WeaponModelEntry {
  if (!isRecord(value)) return false
  return (
    typeof value.name === 'string' &&
    value.name.length > 0 &&
    isFiniteNumber(value.alpha) &&
    isFiniteNumber(value.or) &&
    isFiniteNumber(value.rd) &&
    isFiniteNumber(value.u) &&
    isFiniteNumber(value.do) &&
    isFiniteNumber(value.ttkM) &&
    value.ttkM > 0 &&
    isQuantileTable(value.dmP, true) &&
    isQuantileTable(value.acP, true) &&
    isQuantileTable(value.h, false) &&
    isFiniteNumberRecord(value.ef)
  )
}

function isValidEffectModel(value: unknown): value is EffectModelEntry {
  if (!isRecord(value)) return false
  return (
    typeof value.name === 'string' &&
    value.name.length > 0 &&
    (value.cls === 'func' || value.cls === 'out') &&
    isValidEffectTiers(value.tiers) &&
    isFiniteNumber(value.b1) &&
    isFiniteNumber(value.s1) &&
    isOptionalFiniteNumber(value.b2) &&
    isOptionalFiniteNumber(value.s2) &&
    isOptionalFiniteNumber(value.sz) &&
    isOptionalFiniteNumber(value.sz2) &&
    isOptionalFiniteNumber(value.sz3) &&
    (value.vr === undefined || value.vr === null || isQuantilePair(value.vr)) &&
    isOptionalFiniteNumber(value.fa) &&
    isQuantileTable(value.p1, true) &&
    (value.p2 === undefined || isQuantileTable(value.p2, true))
  )
}

function isValidRegressionCoef(value: unknown): value is RegressionCoef {
  if (!isRecord(value)) return false
  return (
    isFiniteNumber(value.b0) &&
    isFiniteNumber(value.time) &&
    isFiniteNumber(value.gu) &&
    isQuantileTable(value.gh, false) &&
    (value.dualH === undefined || isQuantileTable(value.dualH, false)) &&
    (value.funcNoTtk === undefined || typeof value.funcNoTtk === 'boolean') &&
    isFiniteNumber(value.pctl) &&
    isFiniteNumber(value.pctl50) &&
    isFiniteNumber(value.pctl80) &&
    isFiniteNumber(value.pctl95) &&
    isOptionalFiniteNumber(value.pdiff) &&
    isFiniteNumber(value.orap) &&
    isFiniteNumber(value.redp) &&
    isOptionalFiniteNumber(value.redlift) &&
    isOptionalFiniteNumber(value.duallift) &&
    isFiniteNumber(value.dualp) &&
    isOptionalFiniteNumber(value.dualp60) &&
    isOptionalFiniteNumber(value.dualp80) &&
    isOptionalFiniteNumber(value.dualp90) &&
    isFiniteNumber(value.dualO) &&
    isFiniteNumber(value.dualR) &&
    isOptionalFiniteNumber(value.dout) &&
    isOptionalFiniteNumber(value.doutp2) &&
    isOptionalFiniteNumber(value.wpair) &&
    isFiniteNumber(value.v1p50) &&
    isFiniteNumber(value.v1p80) &&
    isFiniteNumber(value.v1p95) &&
    isFiniteNumber(value.v2p50) &&
    isFiniteNumber(value.v2p80) &&
    isFiniteNumber(value.v2p95)
  )
}

function isValidTtkSurrogate(value: unknown): value is TtkSurrogate {
  if (!isRecord(value)) return false
  if (
    !isFiniteNumber(value.b0) ||
    !isFiniteNumber(value.dmg) ||
    !isFiniteNumber(value.acc) ||
    !isFiniteNumber(value.dmg2) ||
    !isFiniteNumber(value.acc2) ||
    !isFiniteNumber(value.dac) ||
    !isOptionalFiniteNumber(value.e12) ||
    !isOptionalFiniteNumber(value.eo) ||
    !isOptionalFiniteNumber(value.er) ||
    !isFiniteNumberRecord(value.p12) ||
    !isFiniteNumberRecord(value.model) ||
    !isRecord(value.eff)
  ) {
    return false
  }
  for (const coefs of Object.values(value.eff)) {
    if (!Array.isArray(coefs) || coefs.length < 2 || !coefs.every(isFiniteNumber)) {
      return false
    }
  }
  if (value.specM !== undefined) {
    if (!isRecord(value.specM)) return false
    for (const pair of Object.values(value.specM)) {
      if (!isQuantilePair(pair)) return false
    }
  }
  return true
}

/** 校验静态模型资产 JSON 并构建查找索引；区分版本不支持与结构损坏。 */
export function validateValuationModelPayload(raw: unknown): ModelValidationResult {
  if (!isRecord(raw)) return { ok: false, reason: 'invalid-format' }

  if (raw.version !== SUPPORTED_VALUATION_MODEL_VERSION) {
    if (typeof raw.version === 'number') return { ok: false, reason: 'unsupported-version' }
    return { ok: false, reason: 'invalid-format' }
  }

  if (
    typeof raw.baselineDate !== 'string' ||
    raw.baselineDate.length === 0 ||
    typeof raw.sourceHash !== 'string' ||
    raw.sourceHash.length === 0 ||
    !isFiniteNumber(raw.weeks) ||
    !isValidRegressionCoef(raw.coef) ||
    !isResidualQuantiles(raw.resid) ||
    !isRecord(raw.residSeg) ||
    !isFiniteNumberRecord(raw.duals) ||
    !Array.isArray(raw.weak) ||
    !isValidTtkSurrogate(raw.ttk) ||
    !isRecord(raw.effpct) ||
    !Array.isArray(raw.models) ||
    raw.models.length === 0 ||
    !Array.isArray(raw.effects) ||
    raw.effects.length === 0
  ) {
    return { ok: false, reason: 'invalid-format' }
  }

  for (const seg of Object.values(raw.residSeg)) {
    if (!isResidualQuantiles(seg)) return { ok: false, reason: 'invalid-format' }
  }

  for (const table of Object.values(raw.effpct)) {
    if (!isQuantileTable(table, true)) return { ok: false, reason: 'invalid-format' }
  }

  const modelsByName = new Map<string, WeaponModelEntry>()
  for (const item of raw.models) {
    if (!isValidWeaponModel(item)) return { ok: false, reason: 'invalid-format' }
    modelsByName.set(item.name, item)
  }

  const effectsByName = new Map<string, EffectModelEntry>()
  for (const item of raw.effects) {
    if (!isValidEffectModel(item)) return { ok: false, reason: 'invalid-format' }
    if (!Object.prototype.hasOwnProperty.call(raw.ttk.eff, item.name)) {
      return { ok: false, reason: 'invalid-format' }
    }
    effectsByName.set(item.name, item)
  }

  const weakSet = new Set<string>()
  for (const name of raw.weak) {
    if (typeof name !== 'string') return { ok: false, reason: 'invalid-format' }
    weakSet.add(name)
  }

  return {
    ok: true,
    model: {
      version: raw.version,
      baselineDate: raw.baselineDate,
      sourceHash: raw.sourceHash,
      weeks: raw.weeks,
      coef: raw.coef,
      resid: raw.resid,
      residSeg: raw.residSeg as Record<string, ResidualQuantiles>,
      duals: raw.duals,
      weakSet,
      ttk: raw.ttk,
      effpct: raw.effpct as Record<string, QuantilePair[]>,
      modelsByName,
      effectsByName,
    },
  }
}

/** 快捷解析：成功返回 ValuationModel，失败返回 null。 */
export function parseValuationModel(raw: unknown): ValuationModel | null {
  const result = validateValuationModelPayload(raw)
  return result.ok ? result.model : null
}

function clamp01(v: number): number {
  if (v < 0) return 0
  if (v > 1) return 1
  return v
}

/** 经验分位表二分线性插值（超出边界返回端值）。 */
function valPct(pairs: readonly QuantilePair[], value: number): number {
  if (pairs.length === 0) return 0.5
  if (value <= pairs[0][0]) return pairs[0][1]
  const last = pairs[pairs.length - 1]
  if (value >= last[0]) return last[1]

  let lo = 0
  let hi = pairs.length - 1
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1
    if (pairs[mid][0] <= value) lo = mid
    else hi = mid
  }
  const [x0, p0] = pairs[lo]
  const [x1, p1] = pairs[hi]
  return x1 > x0 ? p0 + ((p1 - p0) * (value - x0)) / (x1 - x0) : p0
}

/** 档位跃迁用下界二分查表（不插值，与源实现一致）。 */
function floorPct(pairs: readonly QuantilePair[], value: number): number | null {
  if (pairs.length === 0) return null
  let lo = 0
  let hi = pairs.length - 1
  let best = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (pairs[mid][0] <= value) {
      best = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return best >= 0 ? pairs[best][1] : null
}

/** 按特效数值落进模型的档位区间判定档位；落在间隙时取下界最近档位。 */
function tierOf(model: ValuationModel, effectName: string, value: number): EffectTier | null {
  if (!effectName || !value) return null
  const eff = model.effectsByName.get(effectName)
  if (!eff || !eff.tiers) return null

  const tiers = eff.tiers
  for (const key of TIER_KEY_ORDER) {
    const range = tiers[key]
    if (range && value >= range[0] && value <= range[1]) {
      return TIER_KEY_MAP[key]
    }
  }

  const keys = TIER_KEY_ORDER.filter((k) => tiers[k] !== undefined)
  if (keys.length === 0) return null
  keys.sort((a, b) => {
    const da = Math.abs(value - tiers[a]![0])
    const db = Math.abs(value - tiers[b]![0])
    return da - db || a.localeCompare(b)
  })
  return TIER_KEY_MAP[keys[0]]
}

type TieredBonus = readonly [name: string, value: number, tier: EffectTier | null]

/** 白板（无 bonus）标准口径对数 TTK。 */
function baseTtkLog(model: ValuationModel, mo: WeaponModelEntry, dmg: number, acc: number): number {
  const P = model.ttk
  return (
    P.b0 +
    (P.model[mo.name] ?? 0) +
    P.dmg * dmg +
    P.acc * acc +
    P.dmg2 * dmg * dmg +
    P.acc2 * acc * acc +
    P.dac * dmg * acc
  )
}

/** 标准口径 TTK 代理式：复用已算好的白板对数 TTK 与已判定档位的 bonus 元组。 */
function ttkFromBase(
  model: ValuationModel,
  modelName: string,
  lnBase: number,
  b1: TieredBonus,
  b2: TieredBonus,
): number {
  const P = model.ttk
  let z = lnBase

  for (const [e, v] of [b1, b2]) {
    if (!e) continue
    const c = P.eff[e]
    if (!c) continue
    const vn = v / 100
    z += c[0] + c[1] * vn + (c[2] || 0) * vn * vn + (c[3] || 0) * lnBase
    if (e === 'Specialist' && P.specM) {
      const sc = P.specM[modelName]
      if (sc) z += sc[0] + sc[1] * vn
    }
  }

  const [e1, v1, t1] = b1
  const [e2, v2, t2] = b2
  if (e1 && e2) {
    z += (P.e12 || 0) * (v1 / 100) * (v2 / 100)
    const pk = e1 <= e2 ? `${e1}|${e2}` : `${e2}|${e1}`
    if (P.p12[pk]) z += P.p12[pk]
  }

  const nO = (e1 && t1 === 'Orange' ? 1 : 0) + (e2 && t2 === 'Orange' ? 1 : 0)
  const nR = (e1 && t1 === 'Red' ? 1 : 0) + (e2 && t2 === 'Red' ? 1 : 0)
  z += nO * (P.eo || 0) + nR * (P.er || 0)

  return Math.exp(z)
}

/**
 * 估值所需的最小输入：一个武器的型号名、面板值与 bonus。
 * 与「拍卖条目」解耦——手动试算没有 id / price / 结束时间，但走同一套算法。
 */
export interface ValuationSubject {
  name: string
  damage: number | null
  accuracy: number | null
  bonuses: readonly Bonus[]
}

/** 计算单条武器挂单的参考价与强度；不满足覆盖条件返回 null。 */
export function valuateWeapon(listing: Listing, model: ValuationModel): WeaponValuation | null {
  if (listing.kind !== 'Weapon') return null

  return valuateSubject(
    {
      name: listing.name,
      damage: listing.stats.damage,
      accuracy: listing.stats.accuracy,
      bonuses: listing.bonuses,
    },
    model,
  )
}

/** 计算一件武器的参考价与强度；不满足覆盖条件返回 null。 */
export function valuateSubject(subject: ValuationSubject, model: ValuationModel): WeaponValuation | null {
  const mo = model.modelsByName.get(subject.name)
  if (!mo) return null

  const { damage, accuracy } = subject
  if (damage === null || accuracy === null || !Number.isFinite(damage) || !Number.isFinite(accuracy)) {
    return null
  }

  // 只要有任一 bonus 未被模型收录，整条不给估值（避免漏算特效导致系统性低估）。
  for (const bonus of subject.bonuses) {
    if (!model.effectsByName.has(bonus.type) || !Number.isFinite(bonus.value)) return null
  }

  const e1 = subject.bonuses[0]?.type ?? ''
  const b1 = subject.bonuses[0]?.value ?? 0
  const e2 = subject.bonuses[1]?.type ?? ''
  const b2 = subject.bonuses[1]?.value ?? 0

  const dmP = valPct(mo.dmP, damage)
  const acP = valPct(mo.acP, accuracy)
  const pctl = clamp01((dmP + acP) / 2)
  const pdiff = acP - dmP

  const t1 = tierOf(model, e1, b1)
  const t2 = tierOf(model, e2, b2)
  const rank1 = t1 ? TIER_RANK[t1] : 0
  const rank2 = t2 ? TIER_RANK[t2] : 0

  let tierT: EffectTier | null
  let eMain: string
  let bMain: number
  if (rank2 > rank1) {
    tierT = t2
    eMain = e2
    bMain = b2
  } else {
    tierT = t1
    eMain = e1
    bMain = b1
  }

  const eff1 = e1 ? model.effectsByName.get(e1) : undefined
  const eff2 = e2 ? model.effectsByName.get(e2) : undefined
  const func1 = eff1?.cls === 'func'
  const func2 = eff2?.cls === 'func'
  const q1 = eff1 ? valPct(eff1.p1, b1) : 0
  const q2 = eff2 ? valPct(eff2.p2 ?? eff2.p1, b2) : 0
  const funcZ = (ef: EffectModelEntry | undefined, v: number): number => {
    if (!ef?.vr || ef.vr[1] <= ef.vr[0]) return 0
    return Math.min(1.5, Math.max(0, (v - ef.vr[0]) / (ef.vr[1] - ef.vr[0])))
  }
  const z1 = func1 ? funcZ(eff1, b1) : 0
  const z2 = func2 ? funcZ(eff2, b2) : 0

  const lnBase = baseTtkLog(model, mo, damage, accuracy)
  const ttkWhiteboard = Math.exp(lnBase)
  const ttk = ttkFromBase(model, mo.name, lnBase, [e1, b1, t1], [e2, b2, t2])
  const ttkReductionPct = ttkWhiteboard > 0 ? (1 - ttk / ttkWhiteboard) * 100 : 0
  const ttkLogDelta = mo.ttkM ? Math.log(ttk) - Math.log(mo.ttkM) : 0

  const { coef } = model
  const isDual = Boolean(e1 && e2)
  const hasOut = Boolean((e1 && !func1) || (e2 && !func2) || (!e1 && !e2))
  const funcNoTtk = Boolean(coef.funcNoTtk)

  let tt = 0
  if (!funcNoTtk || hasOut) {
    tt = (coef.gu || 0) * ttkLogDelta
    for (const [k, v] of coef.gh) {
      if (funcNoTtk && k >= 0.35 && !isDual) continue
      tt += v * Math.max(0, -(ttkLogDelta + k))
    }
    if (isDual && coef.dualH) {
      for (const [k, v] of coef.dualH) {
        tt += v * Math.max(0, -(ttkLogDelta + k))
      }
    }
    tt += (mo.u || 0) * ttkLogDelta
    for (const [k, v] of mo.h) {
      if (funcNoTtk && k >= 0.35 && !isDual) continue
      tt += v * Math.max(0, -(ttkLogDelta + k))
    }
  }

  let lp =
    coef.b0 +
    mo.alpha +
    tt +
    (eMain && mo.ef[eMain] ? mo.ef[eMain] : 0) +
    coef.pctl * pctl +
    coef.pctl50 * Math.max(0, pctl - 0.5) +
    coef.pctl80 * Math.max(0, pctl - 0.8) +
    coef.pctl95 * Math.max(0, pctl - 0.95) +
    ((coef.pdiff || 0) + (eff1?.fa || 0) + (eff2?.fa || 0)) * pdiff +
    coef.time * model.weeks +
    (eff1
      ? eff1.b1 +
        eff1.s1 * q1 +
        (eff1.sz || 0) * z1 +
        (eff1.sz2 || 0) * z1 * z1 +
        (eff1.sz3 || 0) * Math.max(0, z1 - 0.5) * Math.max(0, z1 - 0.5)
      : 0) +
    (eff2
      ? (eff2.b2 ?? eff2.b1) +
        (eff2.s2 ?? eff2.s1) * q2 +
        (eff2.sz || 0) * z2 +
        (eff2.sz2 || 0) * z2 * z2 +
        (eff2.sz3 || 0) * Math.max(0, z2 - 0.5) * Math.max(0, z2 - 0.5)
      : 0) +
    (func1
      ? coef.v1p50 * Math.max(0, q1 - 0.5) + coef.v1p80 * Math.max(0, q1 - 0.8) + coef.v1p95 * Math.max(0, q1 - 0.95)
      : 0) +
    (func2
      ? coef.v2p50 * Math.max(0, q2 - 0.5) + coef.v2p80 * Math.max(0, q2 - 0.8) + coef.v2p95 * Math.max(0, q2 - 0.95)
      : 0)

  if (tierT === 'Orange') {
    lp += coef.orap + (mo.or || 0)
  } else if (tierT === 'Red') {
    lp += coef.redp + (mo.rd || 0) + (coef.redlift || 0)
  }

  // 档位跃迁：主特效数值经验分位 > 94% 时向上档平滑过渡。
  if (eMain && bMain > 0) {
    const tbl = model.effpct[eMain] ?? model.effectsByName.get(eMain)?.p1
    const pc = tbl ? floorPct(tbl, bMain) : null
    if (pc !== null && pc > 0.94) {
      const w = Math.min(1, (pc - 0.94) / 0.06)
      if (tierT === 'Yellow') {
        lp += w * (coef.orap + (mo.or || 0))
      } else if (tierT === 'Orange') {
        lp += w * (coef.redp - coef.orap + ((mo.rd || 0) - (mo.or || 0)) + (coef.redlift || 0))
      }
    }
  }

  if (e1 && e2) {
    const pairKey = e1 <= e2 ? `${e1}+${e2}` : `${e2}+${e1}`
    lp +=
      coef.dualp +
      (coef.dualp60 || 0) * Math.max(0, pctl - 0.6) +
      (coef.dualp80 || 0) * Math.max(0, pctl - 0.8) +
      (coef.dualp90 || 0) * Math.max(0, pctl - 0.9) +
      (tierT === 'Orange' ? coef.dualO : 0) +
      (tierT === 'Red' ? coef.dualR : 0) +
      (model.duals[pairKey] || 0)
  }

  if (e1 && e2 && !func1 && !func2) {
    lp += (coef.dout || 0) + (coef.doutp2 || 0) * pctl + (mo.do || 0)
    if (model.weakSet.has(e1) || model.weakSet.has(e2)) {
      lp += coef.wpair || 0
    }
    if (pctl >= 0.9 && ttkLogDelta <= -0.2) {
      lp += coef.duallift || 0
    }
  }

  const median = Math.exp(lp)
  const segKey = `${tierT ?? 'None'}|${e1 && e2 ? 1 : 0}`
  const seg = model.residSeg[segKey] ?? model.resid
  const p10 = median * Math.exp(seg.p10)
  const p25 = median * Math.exp(seg.p25)
  const p75 = median * Math.exp(seg.p75)
  const p90 = median * Math.exp(seg.p90)

  const warnings: string[] = []
  if (mo.name === 'ArmaLite M-15A4' && tierT === 'Red' && ttkLogDelta < -0.4) {
    warnings.push(DEEP_WATER_WARNING)
  }

  return {
    median,
    p10,
    p25,
    p75,
    p90,
    panelPct: pctl,
    ttk,
    ttkWhiteboard,
    ttkReductionPct,
    ttkLogDelta,
    primaryTier: tierT,
    warnings,
  }
}

/** 批量为条目列表计算估值，返回 listing.id → WeaponValuation 的映射。 */
export function valuateListings(
  listings: readonly Listing[],
  model: ValuationModel | null,
): Map<number, WeaponValuation> {
  const result = new Map<number, WeaponValuation>()
  if (!model) return result
  for (const listing of listings) {
    const valuation = valuateWeapon(listing, model)
    if (valuation) result.set(listing.id, valuation)
  }
  return result
}
