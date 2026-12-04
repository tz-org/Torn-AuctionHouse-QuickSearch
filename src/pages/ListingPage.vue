<script setup lang="ts">
// 条目页：按 kind 泛化的武器 / 护甲列表。数据由外壳（App.vue）持有，这里只做派生与展示。
import { computed } from 'vue'
import { API_ERROR_MESSAGES, type ApiError } from '../api/errors'
import { applyCatalog, type Catalog } from '../domain/catalog'
import { candidateBonusTypes, candidateNames } from '../domain/candidates'
import { emptyCriteria, matches } from '../domain/filter'
import {
  formatPanelPercentile,
  formatPrice,
  formatQuality,
  formatReferencePrice,
  formatReferenceRange,
  formatStat,
  formatTimeLeft,
  formatTtk,
  formatTtkDelta,
  profileUrl,
  rarityLabel,
} from '../domain/format'
import { isExpired, jumpTargetsOf, sortByEndTime } from '../domain/jump'
import { listingsOfKind } from '../domain/kind'
import { valuateListings, type ValuationModel, type ValuationStatus, type WeaponValuation } from '../domain/valuation'
import type { FilterCriteria, Kind, Listing, Snapshot } from '../domain/types'
import FilterPanel from '../components/FilterPanel.vue'
import UiSwitch from '../ui/UiSwitch.vue'

const props = defineProps<{
  kind: Kind
  snapshot: Snapshot | null
  loading: boolean
  error: ApiError | null
  catalog: Catalog
  catalogReady: boolean
  /** 目录是否覆盖了快照里全部武器；false 时槽位筛选会漏条，必须禁用并说明。 */
  catalogComplete: boolean
  /** 未收录/补全失败的武器 itemId 数，用于「目录缺 N 个物品」提示。 */
  catalogMissing: number
  catalogLoading: boolean
  catalogError: ApiError | null
  criteria: FilterCriteria
  showExpired: boolean
  /** 真实时钟（unix 秒），父级每秒推进。 */
  now: number
  /** 武器参考价模型；未加载 / 加载失败时为 null。 */
  valuationModel: ValuationModel | null
  valuationStatus: ValuationStatus
}>()

const emit = defineEmits<{
  'update:criteria': [value: FilterCriteria]
  'update:showExpired': [value: boolean]
  rebuild: []
}>()

const isArmor = computed(() => props.kind === 'Armor')
const kindLabel = computed(() => (isArmor.value ? '护甲' : '武器'))

const criteria = computed({
  get: () => props.criteria,
  set: (value: FilterCriteria) => emit('update:criteria', value),
})

const showExpired = computed({
  get: () => props.showExpired,
  set: (value: boolean) => emit('update:showExpired', value),
})

/** 目录就绪后才 join；就绪前槽位全是 null，列表照常展示。护甲不依赖目录。 */
const joined = computed(() => {
  const listings = props.snapshot?.listings ?? []
  return props.catalogReady ? applyCatalog(listings, props.catalog) : listings
})

/** 本类别条目：护甲页不会出现武器，也不会把它们算进任何计数。 */
const kindListings = computed(() => listingsOfKind(joined.value, props.kind))

/** 已结束条目默认不显示；倒计时走到 0 时它会自动从列表消失。 */
const live = computed(() => kindListings.value.filter((listing) => !isExpired(listing, props.now)))

/**
 * 参考价只为未结束的武器计算，且只在模型就绪时；不参与筛选、命中数与跳转。
 * 未就绪 / 失败 / 未覆盖型号都不会出现在映射里，渲染时统一退回 `—`。
 */
const valuations = computed<Map<number, WeaponValuation>>(() =>
  props.valuationModel && props.valuationStatus === 'ready'
    ? valuateListings(live.value, props.valuationModel)
    : new Map<number, WeaponValuation>(),
)

/** 模型基线日期；仅在模型就绪后存在，用于列头标注。 */
const valuationBaseline = computed(() =>
  props.valuationModel && props.valuationStatus === 'ready' ? props.valuationModel.baseline : null,
)

/** 列头覆盖范围说明：可见短句在列头，完整口径放 title。 */
const refCoverageTitle = computed(
  () =>
    `参考价${valuationBaseline.value ? `基于 ${valuationBaseline.value} 的模型基线` : '模型'}；仅覆盖模型收录的武器型号。` +
    '任一 bonus 类型未收录或 damage / accuracy 缺失时整行为 —。',
)

/** 强度列头：可见 `标准口径 TTK` 标注一次，完整口径与降幅定义放 title。 */
const strengthTitle = computed(
  () =>
    '标准口径 TTK：双方 1B 属性、基础 HP 9,000、全套 Marauder Q50 中位（配件与子弹按固定规则）。' +
    '面板分位为 damage 与 accuracy 在同型号历史成交样本中的位置；TTK 降幅相对本型号白板（无 bonus）。',
)

/** 命中筛选的全部条目（含已结束）：只跑一次 matches，其余集合都由它派生。 */
const matchedAll = computed(() => kindListings.value.filter((listing) => matches(listing, criteria.value)))

/** 未结束且命中：从 matchedAll 派生，避免对重叠集合重复跑 matches。 */
const filtered = computed(() => matchedAll.value.filter((listing) => !isExpired(listing, props.now)))
const expiredCount = computed(() => matchedAll.value.length - filtered.value.length)
const visible = computed(() => sortByEndTime(showExpired.value ? matchedAll.value : filtered.value))

/** 跳转偏移只数本类别未结束条目：与筛选条件、「显示已结束」开关都无关。 */
const jumpTargets = computed(() => jumpTargetsOf(kindListings.value, props.now))

/** 名称候选来自本类别在快照中出现过的全部条目（含已结束），到期后仍能取消已选值。 */
const nameOptions = computed(() => candidateNames(kindListings.value))

/** bonus 类型候选同理：全部条目，含已结束，避免构造必然筛空的条件或无法取消。 */
const bonusTypes = computed(() => candidateBonusTypes(kindListings.value))

/** 槽位筛选依赖完整目录；护甲没有槽位概念，不传提示也不渲染控件。 */
const slotHint = computed(() => {
  if (isArmor.value) return null
  if (!props.catalogReady) {
    if (props.catalogLoading) return '物品目录加载中，槽位筛选暂不可用'
    if (props.catalogError) return `物品目录加载失败（${API_ERROR_MESSAGES[props.catalogError.kind]}），槽位筛选暂不可用`
    return '物品目录尚未就绪，槽位筛选暂不可用'
  }
  if (!props.catalogComplete) {
    return `目录缺 ${props.catalogMissing} 个物品，槽位筛选暂不可用，点「重建目录」重试`
  }
  return null
})

const catalogErrorMessage = computed(() => (props.catalogError ? API_ERROR_MESSAGES[props.catalogError.kind] : null))

function isSoon(listing: Listing) {
  return listing.endTime > props.now && listing.endTime - props.now < 900
}

/** 该条目的估值；没有估值（未覆盖 / 未就绪 / 已结束）时返回 undefined。 */
function valuationOf(listing: Listing): WeaponValuation | undefined {
  return valuations.value.get(listing.id)
}

/** 深水区标记：仅当模型判定为 Red + 双特效组时出现。 */
function isDeepWater(listing: Listing): boolean {
  return valuationOf(listing)?.deepWater === true
}

/** 参考价主行：中位值；没有估值时统一显示单个 `—`。 */
function referencePriceOf(listing: Listing): string {
  const value = valuationOf(listing)
  return value ? formatReferencePrice(value.median) : '—'
}

/** 参考价副行：P25–P75 两个完整数字；没有估值时返回 null，模板不渲染副行。 */
function referenceRangeOf(listing: Listing): string | null {
  const value = valuationOf(listing)
  return value ? formatReferenceRange(value.p25, value.p75) : null
}

/** 强度主行：`面板分位 · TTK 降幅`，如 `P97.3 · −32%`；没有估值时统一显示单个 `—`。 */
function strengthMainOf(listing: Listing): string {
  const value = valuationOf(listing)
  return value ? `${formatPanelPercentile(value.panelPercentile)} · ${formatTtkDelta(value.ttkDelta)}` : '—'
}

/** 强度副行：标准口径 TTK + 单位；没有估值时返回 null，模板不渲染副行。 */
function strengthTtkOf(listing: Listing): string | null {
  const value = valuationOf(listing)
  return value ? `${formatTtk(value.ttk)} 回合` : null
}

/** 点整行跳到游戏内分页；行内的链接与按钮自己处理点击，不触发整行跳转。 */
function onRowClick(listing: Listing, event: MouseEvent) {
  const target = jumpTargets.value.get(listing.id)
  if (!target) return
  if ((event.target as HTMLElement | null)?.closest('a, button, input, select')) return
  window.open(target.url, '_blank', 'noopener,noreferrer')
}

function clearFilters() {
  emit('update:criteria', emptyCriteria())
}
</script>

<template>
  <div class="page">
    <FilterPanel
      v-if="snapshot"
      v-model="criteria"
      :kind="kind"
      :name-options="nameOptions"
      :bonus-types="bonusTypes"
      :slot-hint="slotHint"
      :rebuilding="catalogLoading"
      :catalog-error="catalogErrorMessage"
      @clear="clearFilters"
      @rebuild="emit('rebuild')"
    />

    <div v-if="snapshot" class="result-line">
      <span>命中</span>
      <span class="count num">{{ visible.length }}</span>
      <span class="sep">/</span>
      <span class="total num">{{ live.length }}</span>
      <span>条</span>
      <span v-if="expiredCount > 0" class="aside">
        {{ showExpired ? `含 ${expiredCount} 条已结束` : `${expiredCount} 条已结束未显示` }}
      </span>
      <UiSwitch v-model="showExpired" label="显示已结束" class="expired-switch" />
      <span class="sort-hint num">按结束时间升序</span>
    </div>

    <div v-if="snapshot && visible.length > 0" class="table-wrap" :class="{ 'is-armor': isArmor }">
      <div class="thead" role="row">
        <span class="c-id">条目</span>
        <span class="c-item">名称</span>
        <span v-if="!isArmor" class="c-slot">槽位</span>
        <span v-if="isArmor" class="c-combat">armor</span>
        <template v-else>
          <span class="c-combat">damage</span>
          <span class="c-combat">accuracy</span>
        </template>
        <span class="c-rarity">rarity</span>
        <span class="c-bonuses">bonuses</span>
        <span class="c-quality">quality</span>
        <span v-if="!isArmor" class="c-refprice c-refprice-head" :title="refCoverageTitle">
          <span class="ref-head-main">参考价</span>
          <span v-if="valuationBaseline" class="ref-baseline num">模型基线 {{ valuationBaseline }}</span>
          <span class="ref-coverage">未覆盖或未收录 bonus 为 —</span>
        </span>
        <span v-if="!isArmor" class="c-strength c-strength-head" :title="strengthTitle">
          <span class="strength-head-main">强度（参考）</span>
          <span class="strength-unit">标准口径 TTK</span>
          <span class="strength-assumption">双方 1B · HP 9,000 · Q50</span>
        </span>
        <span class="c-price">price</span>
        <span class="c-bids">bids</span>
        <span class="c-time">剩余</span>
        <span class="c-jump">跳转</span>
        <span class="c-trade">卖家 / 最高出价人</span>
      </div>

      <div
        v-for="listing in visible"
        :key="listing.id"
        class="trow"
        :class="[`r-${listing.rarity ?? 'none'}`, { 'is-expired': isExpired(listing, now) }]"
        @click="onRowClick(listing, $event)"
      >
        <span class="c-id num">#{{ listing.id }}</span>
        <span class="c-item">
          <span class="name">{{ listing.name }}</span>
          <i v-if="listing.subType" class="sub num">{{ listing.subType }}</i>
        </span>
        <span v-if="!isArmor" class="c-slot num">{{ listing.slot ?? '—' }}</span>
        <span v-if="isArmor" class="c-combat num">{{ formatStat(listing.stats.armor) }}</span>
        <template v-else>
          <span class="c-combat num">{{ formatStat(listing.stats.damage) }}</span>
          <span class="c-combat num">{{ formatStat(listing.stats.accuracy) }}</span>
        </template>
        <span class="c-rarity">
          <span class="rarity-pill" :class="`r-${listing.rarity ?? 'none'}`">
            <i class="dot" />
            {{ rarityLabel(listing.rarity) }}
          </span>
        </span>
        <span class="c-bonuses">
          <template v-if="listing.bonuses.length">
            <span v-for="bonus in listing.bonuses" :key="bonus.type" class="bonus">
              <span class="b-type-name">{{ bonus.type }}</span>
              <b class="num">{{ bonus.value }}</b>
            </span>
          </template>
          <span v-else class="muted">无</span>
        </span>
        <span class="c-quality num">{{ formatQuality(listing.quality) }}</span>
        <span
          v-if="!isArmor"
          class="c-refprice num"
          :class="{ 'is-missing': valuationStatus !== 'loading' && !valuationOf(listing) }"
        >
          <span v-if="valuationStatus === 'loading'" class="ref-skeleton" aria-hidden="true">
            <i /><i />
          </span>
          <template v-else>
            <span class="ref-main">
              {{ referencePriceOf(listing)
              }}<span
                v-if="isDeepWater(listing)"
                class="deep-water"
                title="深水区：Red + 双特效组，参考价残差区间 0.61x–1.27x，实际成交可能明显偏离"
                >⚠</span
              ></span
            >
            <span v-if="referenceRangeOf(listing)" class="ref-sub">{{ referenceRangeOf(listing) }}</span>
          </template>
        </span>
        <span
          v-if="!isArmor"
          class="c-strength num"
          :class="{ 'is-missing': valuationStatus !== 'loading' && !valuationOf(listing) }"
        >
          <span v-if="valuationStatus === 'loading'" class="strength-skeleton" aria-hidden="true">
            <i /><i />
          </span>
          <template v-else>
            <span class="strength-main">{{ strengthMainOf(listing) }}</span>
            <span v-if="strengthTtkOf(listing)" class="strength-sub">{{ strengthTtkOf(listing) }}</span>
          </template>
        </span>
        <span class="c-price num">{{ formatPrice(listing.price) }}</span>
        <span class="c-bids num">{{ listing.bids }}</span>
        <span class="c-time">
          <span class="time-badge num" :class="{ 'is-soon': isSoon(listing) }">
            {{ formatTimeLeft(listing.endTime, now) }}
          </span>
        </span>
        <span class="c-jump">
          <a
            v-if="jumpTargets.get(listing.id)"
            class="jump-link num"
            :href="jumpTargets.get(listing.id)?.url"
            target="_blank"
            rel="noopener noreferrer"
            :title="`在游戏内打开${kindLabel}拍卖行第 ${jumpTargets.get(listing.id)?.page} 页`"
          >
            第 {{ jumpTargets.get(listing.id)?.page }} 页
          </a>
          <span v-else class="muted" title="已结束，没有可跳转的位置">—</span>
        </span>
        <span class="c-trade">
          <span class="trader">
            <i class="role">卖家</i>
            <a
              class="who link-quiet"
              :href="profileUrl(listing.seller.id)"
              target="_blank"
              rel="noopener noreferrer"
              :title="`打开 ${listing.seller.name} 的个人主页`"
            >
              {{ listing.seller.name }}
            </a>
          </span>
          <span class="trader">
            <i class="role">最高出价人</i>
            <a
              v-if="listing.buyer"
              class="who link-quiet"
              :href="profileUrl(listing.buyer.id)"
              target="_blank"
              rel="noopener noreferrer"
              :title="`打开 ${listing.buyer.name} 的个人主页`"
            >
              {{ listing.buyer.name }}
            </a>
            <span v-else class="who who-none">暂无出价</span>
          </span>
        </span>
      </div>
    </div>

    <div v-else class="status-panel">
      <template v-if="loading">
        <span>正在拉取全量在售…</span>
      </template>
      <template v-else-if="snapshot && live.length > 0">
        <span>没有符合条件的结果。</span>
        <span class="sub">放宽筛选条件，或清空筛选回到全量列表。</span>
        <button type="button" class="btn btn-quiet" @click="clearFilters">清空筛选</button>
      </template>
      <template v-else-if="snapshot">
        <span>没有在售条目。</span>
        <span class="sub">当前快照里的{{ kindLabel }}都已结束，等刷新后再看。</span>
      </template>
      <template v-else-if="error">
        <span>加载失败，请重试。</span>
        <span class="sub">没有可用数据时不会自动重试。</span>
      </template>
      <template v-else>
        <span>准备加载…</span>
      </template>
    </div>
  </div>
</template>

<style scoped>
.page {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow: hidden;
}

/* ---------- 结果行 ---------- */

.result-line {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 7px;
  height: 22px;
  padding: 0 4px;
  color: var(--text-3);
  font-size: 12px;
}

.result-line .count {
  color: var(--text);
  font-size: 14px;
  font-weight: 600;
}

.result-line .sep {
  color: var(--text-3);
}

.result-line .total {
  color: var(--text-2);
  font-size: 12.5px;
}

.aside {
  color: var(--text-3);
}

.sort-hint {
  margin-left: 4px;
  font-size: 11.5px;
  color: var(--text-3);
}

/* 开关把「显示已结束」推到右侧，紧跟排序提示 */
.expired-switch {
  margin-left: auto;
  font-size: 11.5px;
}

/* ---------- 表格 ---------- */

.table-wrap {
  --cols: 78px minmax(184px, 1.2fr) 86px 60px 66px 104px minmax(150px, 1fr) 78px 240px 168px 120px 44px 106px 92px minmax(152px, 1fr);
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
}

/* 护甲没有槽位列，战斗数值只有一列 armor。 */
.table-wrap.is-armor {
  --cols: 78px minmax(200px, 1.3fr) 66px 104px minmax(160px, 1fr) 78px 120px 44px 106px 92px minmax(152px, 1fr);
}

.thead,
.trow {
  display: grid;
  grid-template-columns: var(--cols);
  align-items: center;
  min-width: 1728px;
}

/* 护甲列结构固定，不因武器新增参考价列而变宽。 */
.table-wrap.is-armor .thead,
.table-wrap.is-armor .trow {
  min-width: 1310px;
}

.thead {
  position: sticky;
  top: 0;
  z-index: 3;
  min-height: 34px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  color: var(--text-3);
  font-size: 11.5px;
  font-weight: 500;
}

.thead > span {
  padding: 0 10px;
}

.thead .c-quality,
.thead .c-price,
.thead .c-refprice,
.thead .c-strength,
.thead .c-bids,
.thead .c-time,
.thead .c-combat {
  text-align: right;
}

/* 列头：显示模型基线日期 + 覆盖范围短句；变高可接受，护甲页无此单元格。 */
.thead .c-refprice-head {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 1px;
  padding: 6px 10px;
  line-height: 1.3;
  white-space: normal;
}

.ref-head-main {
  color: var(--text-2);
}

.ref-baseline {
  font-style: normal;
  font-size: 10.5px;
  font-weight: 400;
  color: var(--text-2);
}

.ref-coverage {
  font-size: 10px;
  font-weight: 400;
  color: var(--text-3);
  white-space: nowrap;
}

/* 强度列头：`标准口径 TTK` 只在此处可见一次，完整口径放 title。 */
.thead .c-strength-head {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 1px;
  padding: 6px 10px;
  line-height: 1.3;
  white-space: normal;
}

.strength-head-main {
  color: var(--text-2);
}

.strength-unit {
  font-size: 10px;
  font-weight: 400;
  color: var(--text-3);
  white-space: nowrap;
}

.strength-assumption {
  font-size: 10px;
  font-weight: 400;
  color: var(--text-3);
  white-space: nowrap;
}

.trow {
  height: 42px;
  background: var(--rarity-row);
  border-bottom: 1px solid color-mix(in srgb, var(--rarity) 12%, var(--line-soft));
  font-size: 12.5px;
  cursor: pointer;
  transition: background-color 90ms ease;
}

.trow:last-child {
  border-bottom: 0;
}

.trow:hover {
  background: var(--rarity-row-hover);
}

/* 已结束：原位灰显，保留位置参照；不再可点 */
.trow.is-expired,
.trow.is-expired:hover {
  background: var(--surface-3);
  border-bottom-color: var(--line-soft);
  cursor: default;
}

.trow.is-expired > span {
  opacity: 0.55;
}

.trow > span {
  padding: 0 10px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.c-id {
  font-size: 11.5px;
  color: var(--text-3);
}

.c-item {
  display: flex;
  align-items: baseline;
  gap: 7px;
  min-width: 0;
}

.c-item .name {
  font-size: 13.5px;
  font-weight: 500;
  letter-spacing: -0.005em;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
}

.sub {
  font-size: 11px;
  font-style: normal;
  color: var(--text-3);
}

.c-slot {
  font-size: 11.5px;
  color: var(--text-3);
}

.c-bonuses {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.bonus {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  min-width: 0;
}

.b-type-name {
  font-size: 11.5px;
  color: var(--text-2);
  overflow: hidden;
  text-overflow: ellipsis;
}

.bonus b {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text);
}

.c-quality,
.c-price {
  text-align: right;
  font-size: 12.5px;
  color: var(--text-2);
}

.c-price {
  color: var(--text);
  font-weight: 600;
}

/* 参考价单元格：主行中位值 + 副行 P25–P75，两行都完整可见（列宽 240px）。
   只作用于数据行，避免把表头字号一并放大。 */
.trow .c-refprice {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
  gap: 1px;
  line-height: 1.3;
  text-align: right;
  font-size: 12.5px;
  color: var(--text-2);
}

.c-refprice .ref-main {
  color: var(--text);
  font-weight: 600;
  white-space: nowrap;
}

.c-refprice .ref-sub {
  font-size: 11px;
  color: var(--text-3);
  white-space: nowrap;
}

/* 深水区标记：克制、不换行，不改变主行两行结构。 */
.deep-water {
  margin-left: 3px;
  font-size: 11px;
  font-weight: 400;
  color: var(--text-3);
  white-space: nowrap;
  cursor: help;
}

.c-refprice.is-missing {
  color: var(--text-3);
}

.c-refprice.is-missing .ref-main {
  font-weight: 400;
}

/* 强度单元格：主行 面板分位 · TTK 降幅，副行 标准口径 TTK；列宽 168px。
   只作用于数据行，表头字号由 .thead 统一。 */
.trow .c-strength {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
  gap: 1px;
  line-height: 1.3;
  text-align: right;
  font-size: 12.5px;
  color: var(--text-2);
}

.c-strength .strength-main {
  color: var(--text);
  font-weight: 600;
  white-space: nowrap;
}

.c-strength .strength-sub {
  font-size: 11px;
  color: var(--text-3);
  white-space: nowrap;
}

.c-strength.is-missing {
  color: var(--text-3);
}

.c-strength.is-missing .strength-main {
  font-weight: 400;
}

/* 模型加载中的骨架：占住与真实数值相同的两行高度，避免列结构抖动。 */
.ref-skeleton,
.strength-skeleton {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
  width: 100%;
  vertical-align: middle;
}

.ref-skeleton i,
.strength-skeleton i {
  display: block;
  width: 76%;
  height: 9px;
  border-radius: 3px;
  background: linear-gradient(90deg, var(--surface-3) 25%, var(--line-soft) 37%, var(--surface-3) 63%);
  background-size: 400% 100%;
  animation: ref-shimmer 1.4s ease infinite;
}

.ref-skeleton i:last-child,
.strength-skeleton i:last-child {
  width: 56%;
  height: 7px;
  opacity: 0.75;
}

@keyframes ref-shimmer {
  from {
    background-position: 100% 50%;
  }
  to {
    background-position: 0 50%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ref-skeleton i,
  .strength-skeleton i {
    animation: none;
  }
}

.c-bids {
  text-align: right;
  font-size: 11.5px;
  color: var(--text-3);
}

.c-time {
  text-align: right;
}

.time-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 62px;
  height: 23px;
  padding: 0 7px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--surface);
  color: var(--text-2);
  font-size: 11px;
  white-space: nowrap;
}

.time-badge.is-soon {
  border-color: #f6d5d5;
  background: #fdf5f5;
  color: var(--bad);
}

/* ---------- 跳转 ---------- */

.jump-link {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 7px;
  border: 1px solid var(--line-strong);
  border-radius: 5px;
  background: var(--surface);
  color: var(--text-2);
  font-size: 11px;
  white-space: nowrap;
  transition: border-color 120ms ease, background-color 120ms ease, color 120ms ease;
}

.jump-link:hover {
  border-color: var(--accent-line);
  background: var(--accent-soft);
  color: var(--accent-strong);
}

.c-combat {
  text-align: right;
  font-size: 12px;
  color: var(--text-2);
}

.c-trade {
  display: flex;
  flex-direction: column;
  gap: 0;
  line-height: 1.4;
  overflow: hidden;
}

.trader {
  display: flex;
  align-items: baseline;
  gap: 5px;
  min-width: 0;
}

.role {
  flex: 0 0 58px;
  font-style: normal;
  font-size: 10.5px;
  color: var(--text-3);
}

.who {
  min-width: 0;
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.who-none {
  color: var(--text-3);
  text-decoration: none;
}

.muted {
  color: var(--text-3);
}

/* ---------- 空态 / 加载 / 失败 ---------- */

.status-panel {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text-2);
  font-size: 13.5px;
}

.status-panel .sub {
  font-size: 12px;
  color: var(--text-3);
}
</style>
