<script setup lang="ts">
// 条目页：按 kind 泛化的武器 / 护甲列表。数据由外壳（App.vue）持有，这里只做派生与展示。
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { API_ERROR_MESSAGES, type ApiError } from '../api/errors'
import { applyCatalog, type Catalog } from '../domain/catalog'
import { candidateBonusTypes, candidateNames } from '../domain/candidates'
import { emptyCriteria, matches } from '../domain/filter'
import {
  MODEL_BASELINE_CAVEAT,
  STANDARD_TTK_CALIBER,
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
    ? `模型基线 ${props.valuationModel.baselineDate}，${MODEL_BASELINE_CAVEAT}。`
    : ''
  return `参考价：历史成交价中位值与 P25–P75 区间（仅供参考，非权威定价）。${baseline}未覆盖型号、缺少 damage/accuracy 或含模型未收录 bonus 类型时显示 —。`
})

const STRENGTH_HEADER_TITLE =
  `TTK（参考）：主行为标准口径 TTK 与较同型号白板降幅，副行为同型号面板分位。${STANDARD_TTK_CALIBER}仅供参考，并非具体玩家的实际回合数。`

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

/* ---------- 冻结列 ---------- */

const tableWrap = ref<HTMLElement | null>(null)
/** 是否已横向滚过起点：只有滚过才在冻结区右缘投影，未滚时不画无意义的阴影。 */
const hScrolled = ref(false)

let frozenObserver: ResizeObserver | null = null
let observedWrap: HTMLElement | null = null

/**
 * 名称列是 `--cols` 里唯一的弹性列（其余冻结列都是固定 px），
 * 所以后续冻结列的横向偏移只取决于它的右边缘。
 * 量 offsetWidth 而不是 getBoundingClientRect：冻结列被 sticky 移位后视觉位置会变，列宽不会。
 */
function syncFrozenOffsets() {
  const wrap = tableWrap.value
  const head = wrap?.querySelector<HTMLElement>('.thead')
  if (!wrap || !head) return
  const cells = Array.from(head.children) as HTMLElement[]
  const nameIndex = cells.findIndex((cell) => cell.classList.contains('c-item'))
  if (nameIndex < 0) return
  const nameEnd = cells.slice(0, nameIndex + 1).reduce((sum, cell) => sum + cell.offsetWidth, 0)
  wrap.style.setProperty('--fz-name-end', `${nameEnd}px`)
}

/** 表头重建（切页）或容器尺寸变化时都要重测，否则冻结列会错位。 */
function bindFrozenObserver() {
  const wrap = tableWrap.value
  if (wrap !== observedWrap) {
    frozenObserver?.disconnect()
    observedWrap = wrap
    if (wrap) {
      frozenObserver ??= new ResizeObserver(syncFrozenOffsets)
      frozenObserver.observe(wrap)
    }
  }
  syncFrozenOffsets()
}

function onTableScroll(event: Event) {
  const next = (event.currentTarget as HTMLElement).scrollLeft > 0
  if (next !== hScrolled.value) hScrolled.value = next
}

onMounted(bindFrozenObserver)
onBeforeUnmount(() => frozenObserver?.disconnect())

watch([tableWrap, isArmor], bindFrozenObserver, { flush: 'post' })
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

    <div
      v-if="snapshot && visible.length > 0"
      ref="tableWrap"
      class="table-wrap"
      :class="{ 'is-armor': isArmor, 'is-hscrolled': hScrolled }"
      @scroll.passive="onTableScroll"
    >
      <div class="thead" role="row">
        <span class="c-icon is-frozen" aria-hidden="true" />
        <span class="c-item is-frozen">名称</span>
        <span v-if="isArmor" class="c-combat c-armor is-frozen">armor</span>
        <template v-else>
          <span class="c-combat c-acc is-frozen">accuracy</span>
          <span class="c-combat c-dmg is-frozen">damage</span>
        </template>
        <span class="c-quality is-frozen">quality</span>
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
        <span class="c-icon is-frozen">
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
        <span class="c-item is-frozen">
          <span class="item-line">
            <span class="name">{{ row.listing.name }}</span>
            <span v-if="row.listing.bonuses.length" class="bonuses">
              <span v-for="bonus in row.listing.bonuses" :key="bonus.type" class="bonus">
                <span class="b-type-name">{{ bonus.type }}</span>
                <b class="num">{{ bonus.value }}</b>
              </span>
            </span>
            <i v-if="row.listing.subType" class="sub num">{{ row.listing.subType }}</i>
          </span>
        </span>
        <span v-if="isArmor" class="c-combat c-armor is-frozen num">{{ formatStat(row.listing.stats.armor) }}</span>
        <template v-else>
          <span class="c-combat c-acc is-frozen num">{{ formatStat(row.listing.stats.accuracy) }}</span>
          <span class="c-combat c-dmg is-frozen num">{{ formatStat(row.listing.stats.damage) }}</span>
        </template>
        <span class="c-quality is-frozen num">{{ formatQuality(row.listing.quality) }}</span>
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

/* 只动「条目列换成图标」与「名称列变宽」；其余列沿用原宽度，避免顺手压窄导致文字被裁。 */
.table-wrap {
  /* 冻结列偏移基准：图标宽固定，名称列是唯一的弹性列，其右缘由脚本量出后覆盖 --fz-name-end。
     默认值对应 --cols 的最小情形（图标 38 + 名称 340 / 护甲 320）。 */
  --fz-icon-w: 38px;
  --fz-name-end: 378px;
  --fz-acc-w: 66px;
  --fz-combat-w: 126px;
  --cols: 38px minmax(340px, 1.9fr) 66px 60px 78px 88px 104px 232px 208px 120px 44px 106px 92px minmax(152px, 1fr);
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
}

/* 护甲没有槽位列、参考价列与强度列，战斗数值只有一列 armor。 */
.table-wrap.is-armor {
  --fz-name-end: 358px;
  --fz-combat-w: 66px;
  --cols: 38px minmax(320px, 2fr) 66px 78px 104px 120px 44px 106px 92px minmax(152px, 1fr);
}

.thead,
.trow {
  display: grid;
  grid-template-columns: var(--cols);
  align-items: center;
  min-width: 1728px;
}

.table-wrap.is-armor .thead,
.table-wrap.is-armor .trow {
  min-width: 1120px;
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

/* ---------- 冻结列（Excel 冻结窗格） ---------- */

/* 名称、accuracy、damage、quality（护甲页为 armor）不随横向滚动移动。
   冻结格必须拉满行高且自身不透明：后面的列会从它们身下滑过，透明或只占内容高度都会漏字。
   行底发丝线画在 trow 的边框区（在网格项之外），因此不会被盖掉。 */
.thead > .is-frozen,
.trow > .is-frozen {
  position: sticky;
  z-index: 1;
  display: flex;
  align-items: center;
  align-self: stretch;
  justify-content: flex-start;
}

.thead > .is-frozen {
  z-index: 4; /* 高于表头自身（z-index: 3），横向滚动时冻结格要压在数据行之上 */
  background: var(--surface);
}

.trow > .is-frozen {
  background: var(--rarity-row);
}

.trow:hover > .is-frozen {
  background: var(--rarity-row-hover);
}

/* 已结束行：冻结格不降自身透明度（那会让下方滚动内容透出来），改为只压暗内容。 */
.trow.is-expired > .is-frozen,
.trow.is-expired:hover > .is-frozen {
  opacity: 1;
  background: var(--surface-3);
}

.trow.is-expired > .is-frozen .item-line,
.trow.is-expired > .is-frozen .item-icon {
  opacity: 0.55;
}

/* 冻结的纯文本格没有子元素可压暗，用与「55% 叠加在面色上」等效的颜色。 */
.trow.is-expired > .c-combat.is-frozen,
.trow.is-expired > .c-quality.is-frozen {
  color: color-mix(in srgb, var(--text-2) 55%, var(--surface-3));
}

/* 左偏移：图标固定，名称列宽由脚本量出（--fz-name-end），其后各列用 calc 接上固定列宽。 */
.thead > .c-icon.is-frozen,
.trow > .c-icon.is-frozen {
  left: 0;
}

.thead > .c-item.is-frozen,
.trow > .c-item.is-frozen {
  left: var(--fz-icon-w);
}

.thead > .c-acc.is-frozen,
.trow > .c-acc.is-frozen,
.thead > .c-armor.is-frozen,
.trow > .c-armor.is-frozen {
  left: var(--fz-name-end);
}

.thead > .c-dmg.is-frozen,
.trow > .c-dmg.is-frozen {
  left: calc(var(--fz-name-end) + var(--fz-acc-w));
}

.thead > .c-quality.is-frozen,
.trow > .c-quality.is-frozen {
  left: calc(var(--fz-name-end) + var(--fz-combat-w));
}

/* flex 容器里 text-align 不再生效，数值列要靠 justify 右对齐。 */
.thead > .c-combat.is-frozen,
.thead > .c-quality.is-frozen,
.trow > .c-combat.is-frozen,
.trow > .c-quality.is-frozen {
  justify-content: flex-end;
}

/* 横向滚过起点后，冻结区右缘加一道发丝线与投影：滚动中的列会从这条线后面滑过，
   没有它「107.82%」和紧邻列的残字会连成一片，被左裁的价格还会被误读成完整数字。
   用 inset 阴影而不是 border，避免 1px 顶位。 */
.table-wrap.is-hscrolled .thead > .c-quality.is-frozen,
.table-wrap.is-hscrolled .trow > .c-quality.is-frozen {
  box-shadow:
    inset -1px 0 0 var(--line-strong),
    10px 0 12px -9px rgba(24, 24, 27, 0.42);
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

/* 名称格里放一行「名称 + bonuses + 伤害类型」：外层负责整格垂直居中，
   内层保持基线对齐（名称 13.5px 与 bonus 11.5px 必须共基线）。 */
.c-item {
  min-width: 0;
}

.item-line {
  display: flex;
  flex: 1 1 auto;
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
