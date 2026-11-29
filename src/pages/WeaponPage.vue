<script setup lang="ts">
// 武器页：真实数据通路。key → 全量快照 → 物品目录 join → 名称/槽位筛选 → 按结束时间升序展示。
import { computed, ref, watch } from 'vue'
import { createApiClient } from '../api/client'
import { API_ERROR_MESSAGES } from '../api/errors'
import { applyCatalog } from '../domain/catalog'
import { matches } from '../domain/filter'
import {
  formatPrice,
  formatQuality,
  formatSnapshotAge,
  formatStat,
  formatTimeLeft,
  formatTimeOfDay,
  profileUrl,
  rarityLabel,
} from '../domain/format'
import { isExpired, jumpTargetsOf, sortByEndTime } from '../domain/jump'
import type { FilterCriteria, Listing } from '../domain/types'
import { useApiKey } from '../state/useApiKey'
import { useCatalog } from '../state/useCatalog'
import { useNow } from '../state/useNow'
import { useSnapshot } from '../state/useSnapshot'
import { toast } from '../ui/toast'
import FilterPanel from '../components/FilterPanel.vue'
import KeyGate from '../components/KeyGate.vue'
import UiSwitch from '../ui/UiSwitch.vue'

const client = createApiClient()
const now = useNow()
const { key, error: keyError, validating, save, clear } = useApiKey({ validator: client })
const { snapshot, error, notice, loaded, page, loading, load, refresh } = useSnapshot(client)
const {
  catalog,
  ready: catalogReady,
  loading: catalogLoading,
  error: catalogError,
  ensure: ensureCatalog,
  rebuild: rebuildCatalog,
} = useCatalog({ source: client })

function emptyCriteria(): FilterCriteria {
  return {
    names: [],
    slots: [],
    rarities: [],
    bonusConditions: [],
    bonusSet: [],
    qualityMin: null,
    qualityMax: null,
  }
}

const criteria = ref<FilterCriteria>(emptyCriteria())

watch(
  key,
  (value) => {
    if (value) void load(value)
  },
  { immediate: true },
)

/** 目录就绪后才 join；就绪前槽位全是 null，列表照常展示。 */
const joined = computed(() => {
  const listings = snapshot.value?.listings ?? []
  return catalogReady.value ? applyCatalog(listings, catalog.value) : listings
})

/** 已结束条目默认不显示；倒计时走到 0 时它会自动从列表消失。 */
const live = computed(() => joined.value.filter((listing) => !isExpired(listing, now.value)))
const filtered = computed(() => live.value.filter((listing) => matches(listing, criteria.value)))

/** 「显示已结束」只影响展示：打开后把命中的已结束条目原位插回，偏移不受影响。 */
const showExpired = ref(false)
const matchedAll = computed(() => joined.value.filter((listing) => matches(listing, criteria.value)))
const expiredCount = computed(() => matchedAll.value.length - filtered.value.length)
const visible = computed(() => sortByEndTime(showExpired.value ? matchedAll.value : filtered.value))

/** 跳转偏移只数未结束条目：与筛选条件、「显示已结束」开关都无关。 */
const jumpTargets = computed(() => jumpTargetsOf(joined.value, now.value))

/** 名称候选只取当前快照里出现过的值，去重后按字母序。 */
const nameOptions = computed(() => [...new Set(live.value.map((listing) => listing.name))].sort((a, b) => a.localeCompare(b)))

/** bonus 类型候选同理：只列当前页真实出现过的类型，避免构造必然筛空的条件。 */
const bonusTypes = computed(() =>
  [...new Set(live.value.flatMap((listing) => listing.bonuses.map((bonus) => bonus.type)))].sort((a, b) =>
    a.localeCompare(b),
  ),
)

/** 槽位筛选依赖目录；未就绪时禁用并说明原因，而不是静默失效。 */
const slotHint = computed(() => {
  if (catalogReady.value) return null
  if (catalogLoading.value) return '物品目录加载中，槽位筛选暂不可用'
  if (catalogError.value) return '物品目录加载失败，槽位筛选暂不可用'
  return '物品目录尚未就绪，槽位筛选暂不可用'
})

// 快照到位时建目录；目录就绪后再补一次，覆盖「加载期间又来了新快照」的情况。
watch(
  [key, () => snapshot.value],
  () => {
    if (!key.value || !snapshot.value) return
    void ensureCatalog(key.value, snapshot.value.listings)
  },
  { immediate: true },
)

watch(catalogReady, (ready) => {
  if (!ready || !key.value || !snapshot.value) return
  void ensureCatalog(key.value, snapshot.value.listings)
})

function isSoon(listing: Listing) {
  return listing.endTime > now.value && listing.endTime - now.value < 900
}

/** 点整行跳到游戏内分页；行内的链接与按钮自己处理点击，不触发整行跳转。 */
function onRowClick(listing: Listing, event: MouseEvent) {
  const target = jumpTargets.value.get(listing.id)
  if (!target) return
  if ((event.target as HTMLElement | null)?.closest('a, button, input, select')) return
  window.open(target.url, '_blank', 'noopener,noreferrer')
}

async function onSubmit(raw: string) {
  await save(raw)
}

function retry() {
  if (!key.value) return
  void refresh(key.value)
}

function onRefresh() {
  if (!key.value) return
  void refresh(key.value)
}

function clearFilters() {
  criteria.value = emptyCriteria()
}

async function onRebuildCatalog() {
  if (!key.value) return
  await rebuildCatalog(key.value)
  toast(catalogError.value ? API_ERROR_MESSAGES[catalogError.value.kind] : '物品目录已重建')
}
</script>

<template>
  <KeyGate v-if="!key" :error="keyError" :validating="validating" @submit="onSubmit" />

  <section v-else class="page">
    <div class="bar">
      <div class="kinds" role="tablist" aria-label="装备分类">
        <button type="button" class="kind is-active" role="tab" aria-selected="true">武器</button>
      </div>

      <div class="snapshot">
        <template v-if="snapshot">
          <span>数据截至 <b class="num">{{ formatTimeOfDay(snapshot.generatedAt) }}</b></span>
          <span class="age num">{{ formatSnapshotAge(now, snapshot.generatedAt) }}</span>
        </template>
        <span v-else class="age">尚未加载</span>

        <span v-if="notice" class="notice" :class="notice">
          {{ notice === 'unchanged' ? '数据未更新' : '已有新数据' }}
        </span>

        <button type="button" class="btn btn-quiet" :disabled="loading" @click="onRefresh">
          {{ loading ? '刷新中…' : '刷新' }}
        </button>
        <button type="button" class="btn btn-quiet" @click="clear">清除 key</button>
      </div>
    </div>

    <div v-if="error" class="alert" role="alert">
      <span class="alert-msg">{{ API_ERROR_MESSAGES[error.kind] }}</span>
      <span v-if="error.page" class="alert-page num">第 {{ error.page }} 页失败</span>
      <span v-if="error.kind === 'insufficient-permission'" class="alert-hint">
        去 Torn 的 API key 设置页把权限调到 public 或以上。
      </span>
      <button type="button" class="btn" :disabled="loading" @click="retry">重试</button>
      <button
        v-if="error.kind === 'invalid-key' || error.kind === 'insufficient-permission'"
        type="button"
        class="btn btn-quiet"
        @click="clear"
      >
        重新输入 key
      </button>
    </div>

    <div v-if="loading && snapshot" class="progress">
      已加载 <b class="num">{{ loaded }}</b> 条 · 第 <b class="num">{{ Math.max(page, 1) }}</b> 页
    </div>

    <FilterPanel
      v-if="snapshot"
      v-model="criteria"
      :name-options="nameOptions"
      :bonus-types="bonusTypes"
      :slot-hint="slotHint"
      :rebuilding="catalogLoading"
      :catalog-error="catalogError ? API_ERROR_MESSAGES[catalogError.kind] : null"
      @clear="clearFilters"
      @rebuild="onRebuildCatalog"
    />

    <div v-if="snapshot" class="result-line">
      <span>命中</span>
      <span class="count num">{{ filtered.length }}</span>
      <span class="sep">/</span>
      <span class="total num">{{ live.length }}</span>
      <span>条</span>
      <span v-if="expiredCount > 0" class="aside">
        {{ showExpired ? `含 ${expiredCount} 条已结束` : `${expiredCount} 条已结束未显示` }}
      </span>
      <UiSwitch v-model="showExpired" label="显示已结束" class="expired-switch" />
      <span class="sort-hint num">按结束时间升序</span>
    </div>

    <div v-if="snapshot && visible.length > 0" class="table-wrap">
      <div class="thead" role="row">
        <span class="c-id">条目</span>
        <span class="c-item">名称</span>
        <span class="c-slot">槽位</span>
        <span class="c-combat">damage</span>
        <span class="c-combat">accuracy</span>
        <span class="c-rarity">rarity</span>
        <span class="c-bonuses">bonuses</span>
        <span class="c-quality">quality</span>
        <span class="c-price">price</span>
        <span class="c-bids">bids</span>
        <span class="c-time">剩余</span>
        <span class="c-jump">跳转</span>
        <span class="c-trade">卖家 / 最高出价</span>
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
        <span class="c-slot num">{{ listing.slot ?? '—' }}</span>
        <span class="c-combat num">{{ formatStat(listing.stats.damage) }}</span>
        <span class="c-combat num">{{ formatStat(listing.stats.accuracy) }}</span>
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
            :title="`在游戏内打开${listing.kind === 'Armor' ? '护甲' : '武器'}拍卖行第 ${jumpTargets.get(listing.id)?.page} 页`"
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
            <i class="role">最高出价</i>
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
        <span class="sub num">已加载 {{ loaded }} 条 · 第 {{ Math.max(page, 1) }} 页</span>
      </template>
      <template v-else-if="snapshot && live.length > 0">
        <span>没有符合条件的结果。</span>
        <span class="sub">放宽筛选条件，或清空筛选回到全量列表。</span>
        <button type="button" class="btn btn-quiet" @click="clearFilters">清空筛选</button>
      </template>
      <template v-else-if="error">
        <span>加载失败，请重试。</span>
        <span class="sub">没有可用数据时不会自动重试。</span>
      </template>
      <template v-else-if="snapshot">
        <span>没有在售条目。</span>
        <span class="sub">当前快照里的武器都已结束，等刷新后再看。</span>
      </template>
      <template v-else>
        <span>准备加载…</span>
      </template>
    </div>
  </section>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow: hidden;
  padding: 6px 18px 20px;
}

/* ---------- 顶部：分类页签 + 快照信息 ---------- */

.bar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 18px;
  height: 40px;
}

.kinds {
  display: flex;
  gap: 4px;
}

.kind {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 14px;
  border-radius: 7px;
  color: var(--accent-strong);
  font-size: 13.5px;
  font-weight: 600;
}

.kind.is-active {
  background: var(--surface);
  box-shadow: inset 0 0 0 1px var(--accent-line);
}

.snapshot {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12.5px;
  color: var(--text-3);
  white-space: nowrap;
}

.snapshot b {
  color: var(--text-2);
  font-weight: 500;
}

.age {
  color: var(--text-3);
}

.notice {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-size: 11.5px;
}

.notice.unchanged {
  background: var(--surface-3);
  color: var(--text-2);
}

/* ---------- 提示与进度 ---------- */

.alert {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border: 1px solid #f6d5d5;
  border-radius: 9px;
  background: #fdf5f5;
  color: var(--bad);
  font-size: 12.5px;
}

.alert-page {
  color: var(--text-3);
  font-size: 11.5px;
}

.alert-hint {
  color: var(--text-2);
}

.alert .btn {
  margin-left: auto;
}

.progress {
  flex: 0 0 auto;
  padding: 0 4px;
  color: var(--text-3);
  font-size: 12px;
}

.progress b {
  color: var(--text-2);
  font-weight: 500;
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
  --cols: 78px minmax(184px, 1.2fr) 86px 60px 66px 104px minmax(150px, 1fr) 78px 120px 44px 106px 92px minmax(152px, 1fr);
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
}

.thead,
.trow {
  display: grid;
  grid-template-columns: var(--cols);
  align-items: center;
  min-width: 1310px;
}

.thead {
  position: sticky;
  top: 0;
  z-index: 3;
  height: 34px;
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
  flex: 0 0 46px;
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
