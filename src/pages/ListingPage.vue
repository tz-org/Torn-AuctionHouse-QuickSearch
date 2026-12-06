<script setup lang="ts">
// 条目页：按 kind 泛化的武器 / 护甲列表。数据由外壳（App.vue）持有，这里只做派生与展示。
import { computed, ref } from 'vue'
import { API_ERROR_MESSAGES, type ApiError } from '../api/errors'
import { applyCatalog, type Catalog } from '../domain/catalog'
import { candidateBonusTypes, candidateNames } from '../domain/candidates'
import { emptyCriteria, matches } from '../domain/filter'
import {
  formatPanelPercentile,
  formatPrice,
  formatQuality,
  formatReferenceRange,
  formatStandardTtk,
  formatStat,
  formatTimeLeft,
  formatTtkReduction,
  formatValuationWarning,
  itemIconUrl,
  profileUrl,
  rarityLabel,
} from '../domain/format'
import { isExpired, jumpTargetsOf, sortByEndTime } from '../domain/jump'
import { listingsOfKind } from '../domain/kind'
import type { FilterCriteria, Kind, Listing, Snapshot } from '../domain/types'
import { valuateListings, type ValuationModel, type WeaponValuation } from '../domain/valuation'
import type { ValuationModelStatus } from '../state/useValuationModel'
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
  valuationModel: ValuationModel | null
  valuationStatus: ValuationModelStatus
  criteria: FilterCriteria
  showExpired: boolean
  /** 真实时钟（unix 秒），父级每秒推进。 */
  now: number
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

/** 仅对武器页条目计算估值，仅随快照与模型重算（不随每秒倒计时重算）；已结束条目在展示层隐藏估值。 */
const valuations = computed<Map<number, WeaponValuation>>(() => {
  if (isArmor.value || !props.valuationModel) return new Map()
  return valuateListings(kindListings.value, props.valuationModel)
})

const refPriceHeaderTitle = computed(() => {
  const baseline = props.valuationModel
    ? `模型基线 ${props.valuationModel.baselineDate}，不含实时通胀校正。`
    : ''
  return `参考价：历史成交价中位值与 P25–P75 区间（仅供参考，非权威定价）。${baseline}未覆盖型号、缺少 damage/accuracy 或含模型未收录 bonus 类型时显示 —。`
})

const STRENGTH_HEADER_TITLE =
  'TTK（参考）：主行为标准口径 TTK 与较同型号白板降幅，副行为同型号面板分位。标准口径假设：双方 1B 属性、基础 HP 9,000、全套 Marauder Q50、配件与子弹按固定规则。仅供参考，并非具体玩家的实际回合数。'

/** 命中筛选的全部条目（含已结束）：只跑一次 matches，其余集合都由它派生。 */
const matchedAll = computed(() => kindListings.value.filter((listing) => matches(listing, criteria.value)))

/** 未结束且命中：从 matchedAll 派生，避免对重叠集合重复跑 matches。 */
const filtered = computed(() => matchedAll.value.filter((listing) => !isExpired(listing, props.now)))
const expiredCount = computed(() => matchedAll.value.length - filtered.value.length)
const visible = computed(() => sortByEndTime(showExpired.value ? matchedAll.value : filtered.value))

/** 跳转偏移只数本类别未结束条目：与筛选条件、「显示已结束」开关都无关。 */
const jumpTargets = computed(() => jumpTargetsOf(kindListings.value, props.now))

/** 展平每行展示所需的派生字段，避免模板里对同一 listing 重复查 Map。 */
const visibleRows = computed(() =>
  visible.value.map((listing) => {
    const expired = isExpired(listing, props.now)
    const valuation = expired ? undefined : valuations.value.get(listing.id)
    const warning = valuation ? formatValuationWarning(valuation.warnings) : null
    const jumpTarget = jumpTargets.value.get(listing.id)
    return { listing, expired, valuation, warning, jumpTarget }
  }),
)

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

/** 图标按 listing id 记失败：物品无图或外链被拦截时退回首字母占位，不留空格子。 */
const iconFailed = ref<Set<number>>(new Set())

function onIconError(listingId: number) {
  iconFailed.value.add(listingId)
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
        <span class="c-icon" aria-hidden="true" />
        <span class="c-item">名称</span>
        <span v-if="isArmor" class="c-combat">armor</span>
        <template v-else>
          <span class="c-combat">accuracy</span>
          <span class="c-combat">damage</span>
        </template>
        <span class="c-quality">quality</span>
        <span v-if="!isArmor" class="c-slot">槽位</span>
        <span class="c-rarity">rarity</span>
        <span v-if="!isArmor" class="c-ref-price" :title="refPriceHeaderTitle">
          <span class="th-main">
            <span>参考价</span>
            <span v-if="valuationModel" class="th-baseline num">模型基线 {{ valuationModel.baselineDate }}</span>
          </span>
          <span class="th-note">未覆盖或未收录 bonus 为 —</span>
        </span>
        <span v-if="!isArmor" class="c-strength" :title="STRENGTH_HEADER_TITLE">
          <span class="th-main">
            <span>TTK</span>
          </span>
          <span class="th-note">标准口径 · 1B属性/9k HP/Marauder Q50</span>
        </span>
        <span class="c-price">price</span>
        <span class="c-bids">bids</span>
        <span class="c-time">剩余</span>
        <span class="c-jump">跳转</span>
        <span class="c-trade">卖家 / 最高出价人</span>
      </div>

      <div
        v-for="row in visibleRows"
        :key="row.listing.id"
        class="trow"
        :class="[`r-${row.listing.rarity ?? 'none'}`, { 'is-expired': row.expired }]"
        @click="onRowClick(row.listing, $event)"
      >
        <span class="c-icon">
          <img
            v-if="!iconFailed.has(row.listing.id)"
            class="item-icon"
            :src="itemIconUrl(row.listing.itemId)"
            :title="`#${row.listing.id} ${row.listing.name}`"
            alt=""
            width="28"
            height="28"
            loading="lazy"
            decoding="async"
            @error="onIconError(row.listing.id)"
          />
          <i v-else class="item-icon is-fallback" :title="`#${row.listing.id} ${row.listing.name}`">
            {{ row.listing.name.slice(0, 1) }}
          </i>
        </span>
        <span class="c-item">
          <span class="name">{{ row.listing.name }}</span>
          <span v-if="row.listing.bonuses.length" class="bonuses">
            <span v-for="bonus in row.listing.bonuses" :key="bonus.type" class="bonus">
              <span class="b-type-name">{{ bonus.type }}</span>
              <b class="num">{{ bonus.value }}</b>
            </span>
          </span>
          <i v-if="row.listing.subType" class="sub num">{{ row.listing.subType }}</i>
        </span>
        <span v-if="isArmor" class="c-combat num">{{ formatStat(row.listing.stats.armor) }}</span>
        <template v-else>
          <span class="c-combat num">{{ formatStat(row.listing.stats.accuracy) }}</span>
          <span class="c-combat num">{{ formatStat(row.listing.stats.damage) }}</span>
        </template>
        <span class="c-quality num">{{ formatQuality(row.listing.quality) }}</span>
        <span v-if="!isArmor" class="c-slot num">{{ row.listing.slot ?? '—' }}</span>
        <span class="c-rarity">
          <span class="rarity-pill" :class="`r-${row.listing.rarity ?? 'none'}`">
            <i class="dot" />
            {{ rarityLabel(row.listing.rarity) }}
          </span>
        </span>
        <span v-if="!isArmor" class="c-ref-price num">
          <template v-if="row.valuation">
            <span class="ref-main">
              <span
                v-if="row.warning"
                class="ref-warn"
                :title="row.warning"
                aria-label="高不确定性提示"
              >⚠</span>
              <span>{{ formatPrice(Math.round(row.valuation.median)) }}</span>
            </span>
            <span class="ref-range">
              {{ formatReferenceRange(row.valuation.p25, row.valuation.p75) }}
            </span>
          </template>
          <span
            v-else-if="valuationStatus === 'loading' && !row.expired"
            class="ref-skeleton"
            aria-label="参考价加载中"
          />
          <span v-else class="muted">—</span>
        </span>
        <span v-if="!isArmor" class="c-strength num">
          <template v-if="row.valuation">
            <span class="strength-main">
              {{ formatStandardTtk(row.valuation.ttk) }} · 较白板
              {{ formatTtkReduction(row.valuation.ttkReductionPct) }}
            </span>
            <span class="strength-ttk">
              同型号面板 {{ formatPanelPercentile(row.valuation.panelPct) }}
            </span>
          </template>
          <span
            v-else-if="valuationStatus === 'loading' && !row.expired"
            class="strength-skeleton"
            aria-label="TTK 加载中"
          >
            <span class="ref-skeleton" />
            <span class="ref-skeleton is-sub" />
          </span>
          <span v-else class="muted">—</span>
        </span>
        <span class="c-price num">{{ formatPrice(row.listing.price) }}</span>
        <span class="c-bids num">{{ row.listing.bids }}</span>
        <span class="c-time">
          <span class="time-badge num" :class="{ 'is-soon': isSoon(row.listing) }">
            {{ formatTimeLeft(row.listing.endTime, now) }}
          </span>
        </span>
        <span class="c-jump">
          <a
            v-if="row.jumpTarget"
            class="jump-link num"
            :href="row.jumpTarget.url"
            target="_blank"
            rel="noopener noreferrer"
            :title="`在游戏内打开${kindLabel}拍卖行第 ${row.jumpTarget.page} 页`"
          >
            第 {{ row.jumpTarget.page }} 页
          </a>
          <span v-else class="muted" title="已结束，没有可跳转的位置">—</span>
        </span>
        <span class="c-trade">
          <span class="trader">
            <i class="role">卖家</i>
            <a
              class="who link-quiet"
              :href="profileUrl(row.listing.seller.id)"
              target="_blank"
              rel="noopener noreferrer"
              :title="`打开 ${row.listing.seller.name} 的个人主页`"
            >
              {{ row.listing.seller.name }}
            </a>
          </span>
          <span class="trader">
            <i class="role">最高出价人</i>
            <a
              v-if="row.listing.buyer"
              class="who link-quiet"
              :href="profileUrl(row.listing.buyer.id)"
              target="_blank"
              rel="noopener noreferrer"
              :title="`打开 ${row.listing.buyer.name} 的个人主页`"
            >
              {{ row.listing.buyer.name }}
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

/* 名称列最小宽 340px：实测最坏「名称 + 2 条 bonus + 带分隔线的伤害类型」需 326px（594 条武器样本）。 */
.table-wrap {
  --cols: 38px minmax(340px, 1.9fr) 62px 58px 74px 78px 100px 232px 208px 120px 40px 100px 88px minmax(148px, 1fr);
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
}

/* 护甲没有槽位列、参考价列与强度列，战斗数值只有一列 armor。 */
.table-wrap.is-armor {
  --cols: 38px minmax(320px, 2fr) 66px 74px 100px 120px 40px 100px 88px minmax(148px, 1fr);
}

.thead,
.trow {
  display: grid;
  grid-template-columns: var(--cols);
  align-items: center;
  min-width: 1686px;
}

.table-wrap.is-armor .thead,
.table-wrap.is-armor .trow {
  min-width: 1094px;
}

.thead {
  position: sticky;
  top: 0;
  z-index: 3;
  min-height: 44px;
  padding: 4px 0;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  color: var(--text-3);
  font-size: 11.5px;
  font-weight: 500;
}

.table-wrap.is-armor .thead {
  min-height: 34px;
  height: 34px;
  padding: 0;
}

.thead > span {
  padding: 0 10px;
}

.thead .c-quality,
.thead .c-ref-price,
.thead .c-strength,
.thead .c-price,
.thead .c-bids,
.thead .c-time,
.thead .c-combat {
  text-align: right;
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

.trow > span.c-icon {
  display: flex;
  align-items: center;
  padding: 0 0 0 8px;
  overflow: visible;
}

.item-icon {
  display: block;
  flex: 0 0 28px;
  width: 28px;
  height: 28px;
  border-radius: 5px;
  object-fit: contain;
  background: color-mix(in srgb, var(--text-3) 8%, transparent);
}

.item-icon.is-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-style: normal;
  font-weight: 500;
  color: var(--text-3);
  background: color-mix(in srgb, var(--text-3) 14%, transparent);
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
  padding-left: 8px;
  border-left: 1px solid var(--line-strong);
}

.c-slot {
  font-size: 11.5px;
  color: var(--text-3);
}

/* bonus 并入名称列：名字右边，与下一列（accuracy）之间留 10px 单元格内边距即可分辨。 */
.c-item .bonuses {
  display: inline-flex;
  align-items: baseline;
  flex: 0 1 auto;
  gap: 12px;
  min-width: 0;
  margin-left: 3px;
  overflow: hidden;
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

.thead .c-ref-price,
.thead .c-strength {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
  gap: 1px;
  line-height: 1.25;
}

.thead .th-main {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-3);
  white-space: nowrap;
}

.thead .th-baseline {
  font-size: 10px;
  font-weight: 400;
  color: var(--text-3);
}

.thead .th-note {
  font-size: 10px;
  font-weight: 400;
  color: var(--text-3);
  opacity: 0.85;
  white-space: nowrap;
}

.thead .c-strength .th-note {
  white-space: normal;
  text-align: right;
}

.c-quality,
.c-price {
  text-align: right;
  font-size: 12.5px;
  color: var(--text-2);
}

.trow .c-ref-price,
.trow .c-strength {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
  gap: 1px;
  line-height: 1.25;
  overflow: visible;
  text-overflow: clip;
  color: var(--text-2);
}

.ref-main,
.strength-main {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12.5px;
  color: var(--text-2);
  white-space: nowrap;
}

.ref-warn {
  font-size: 11px;
  line-height: 1;
  color: var(--r-orange);
  cursor: help;
}

.ref-range,
.strength-ttk {
  font-size: 10.5px;
  color: var(--text-3);
  white-space: nowrap;
}

.c-price {
  color: var(--text);
  font-weight: 600;
}

.strength-skeleton {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}

.ref-skeleton {
  display: inline-block;
  width: 82px;
  height: 12px;
  vertical-align: middle;
  border-radius: 4px;
  background: color-mix(in srgb, var(--text-3) 22%, transparent);
  animation: ref-skeleton-pulse 1.2s ease-in-out infinite;
}

.ref-skeleton.is-sub {
  width: 56px;
  height: 10px;
}

@keyframes ref-skeleton-pulse {
  0%,
  100% {
    opacity: 0.45;
  }
  50% {
    opacity: 0.9;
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
