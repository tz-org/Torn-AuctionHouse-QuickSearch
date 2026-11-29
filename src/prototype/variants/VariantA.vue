<script setup lang="ts">
// PROTOTYPE 变体 A：高密度拍卖台账。
// 顶部一条命令带，下方全宽表格，列对齐固定；目标是一屏看到最多条目。
import { computed } from 'vue'
import {
  BONUS_TYPES_BY_KIND,
  COMBAT_STATS,
  ITEM_NAMES_BY_KIND,
  KIND_OPTIONS,
  RARITY_OPTIONS,
  SLOT_OPTIONS,
  SNAPSHOT_AT,
  type Listing,
} from '../fixture'
import {
  formatClock,
  formatPrice,
  formatQuality,
  formatSnapshotAge,
  formatStat,
  formatTimeLeft,
  profileUrl,
  rarityLabel,
} from '../format'
import { useFilterPanel } from '../useFilterPanel'
import { useListingPage } from '../useListingPage'
import UiChips from '../../ui/UiChips.vue'
import UiMultiSelect from '../../ui/UiMultiSelect.vue'
import UiNumber from '../../ui/UiNumber.vue'
import UiSelect from '../../ui/UiSelect.vue'
import UiSwitch from '../../ui/UiSwitch.vue'
import { notImplemented } from '../../ui/toast'

const { now, kind, showExpired, visible, pageById, expiredCount, countOf } = useListingPage()
const {
  nameChoice,
  slotChoice,
  rarityChoice,
  bonusConditions,
  bonusSet,
  qualityMin,
  qualityMax,
  typeOptions,
  addBonusCondition,
  removeBonusCondition,
  applyQualityAbove100,
  clearFilters,
} = useFilterPanel(kind)

/** 表头与单元格共用同一份「这类装备看哪几项」的次序。 */
const combatStats = computed(() => COMBAT_STATS[kind.value])
/** 名称补全与 bonus 类型都只看当前页，护甲不该出现武器词条。 */
const itemNames = computed(() => ITEM_NAMES_BY_KIND[kind.value])
const bonusTypes = computed(() => BONUS_TYPES_BY_KIND[kind.value])
const slotChips = SLOT_OPTIONS.map((slot) => ({ value: slot, label: slot }))
const rarityChips = RARITY_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
  dot: `r-${option.value}`,
}))

/** 十五分钟内结束的标红，别让整屏徽章都在叫。 */
function isSoon(listing: Listing) {
  return listing.endTime > now.value && listing.endTime - now.value < 900 /* 秒 */
}

function jump(listing: Listing) {
  const page = pageById.value.get(listing.id)
  if (!page) return
  notImplemented(`跳转到第 ${page} 页`)
}
</script>

<template>
  <section class="variant-a">
    <div class="bar">
      <div class="kinds" role="tablist" aria-label="装备分类">
        <button
          v-for="option in KIND_OPTIONS"
          :key="option.value"
          type="button"
          class="kind"
          :class="{ 'is-active': kind === option.value }"
          role="tab"
          :aria-selected="kind === option.value"
          @click="kind = option.value"
        >
          {{ option.label }}
          <span class="kind-count num">{{ countOf(option.value) }}</span>
        </button>
      </div>

      <div class="snapshot">
        <span>数据截至 <b class="num">{{ formatClock(SNAPSHOT_AT) }}</b></span>
        <span class="age num">{{ formatSnapshotAge(now, SNAPSHOT_AT) }}</span>
        <button type="button" class="btn btn-quiet" @click="notImplemented('刷新')">刷新</button>
      </div>
    </div>

    <div class="filters">
      <UiMultiSelect v-model="nameChoice" :options="itemNames" placeholder="名称" class="f-name" aria-label="按名称筛选，可多选" />

      <template v-if="kind === 'Weapon'">
        <UiChips v-model="slotChoice" :options="slotChips" class="chips" aria-label="槽位" />
        <span class="tick" />
      </template>

      <UiChips v-model="rarityChoice" :options="rarityChips" class="chips" aria-label="rarity" />

      <span class="tick" />

      <div v-for="(row, index) in bonusConditions" :key="index" class="bonus-row">
        <UiSelect v-model="row.type" :options="typeOptions(index)" placeholder="bonus 类型" searchable class="b-type" />
        <UiNumber v-model="row.min" placeholder="min" class="b-num" aria-label="bonus 下限" />
        <span class="dash">–</span>
        <UiNumber v-model="row.max" placeholder="max" class="b-num" aria-label="bonus 上限" />
        <button type="button" class="icon-btn" title="移除这一行" @click="removeBonusCondition(index)">×</button>
      </div>

      <button
        v-if="bonusConditions.length < 2"
        type="button"
        class="btn btn-dashed"
        @click="addBonusCondition"
      >
        + bonus 条件
      </button>

      <UiMultiSelect v-model="bonusSet" :options="bonusTypes" placeholder="bonus 集合" class="b-set" />

      <div class="quality">
        <span class="q-label num">quality</span>
        <UiNumber v-model="qualityMin" placeholder="起" class="q-num" aria-label="quality 下限" />
        <span class="dash">–</span>
        <UiNumber v-model="qualityMax" placeholder="止" class="q-num" aria-label="quality 上限" />
        <button type="button" class="btn btn-dashed quick" @click="applyQualityAbove100">&gt; 100</button>
      </div>

      <button type="button" class="clear" @click="clearFilters">清空</button>
    </div>

    <div class="result-line">
      <span class="count num">{{ visible.length }}</span>
      <span>条</span>
      <span v-if="expiredCount > 0 && !showExpired" class="aside">
        {{ expiredCount }} 条已结束未显示
      </span>
      <UiSwitch v-model="showExpired" label="显示已结束" class="expired-toggle" />
      <span class="sort-hint num">按结束时间升序</span>
    </div>

    <div class="table-wrap" :class="{ 'is-armor': kind === 'Armor' }">
      <div class="thead" role="row">
        <span class="c-id">条目</span>
        <span class="c-item">名称</span>
        <span v-if="kind === 'Weapon'" class="c-slot">槽位</span>
        <span v-for="stat in combatStats" :key="stat" class="c-combat">{{ stat }}</span>
        <span class="c-rarity">rarity</span>
        <span class="c-bonuses">bonuses</span>
        <span class="c-quality">quality</span>
        <span class="c-price">price</span>
        <span class="c-bids">bids</span>
        <span class="c-time">剩余</span>
        <span class="c-trade">卖家 / 最高出价</span>
        <span class="c-jump" />
      </div>

      <div
        v-for="listing in visible"
        :key="listing.id"
        class="trow"
        :class="[`r-${listing.rarity ?? 'none'}`, { 'is-expired': listing.endTime <= now }]"
      >
        <span class="c-id num">#{{ listing.id }}</span>
        <span class="c-item">
          <span class="name">{{ listing.name }}</span>
          <i v-if="listing.subType" class="sub num">{{ listing.subType }}</i>
        </span>
        <span v-if="kind === 'Weapon'" class="c-slot num">{{ listing.slot ?? '—' }}</span>
        <span v-for="stat in combatStats" :key="stat" class="c-combat num">
          {{ formatStat(listing.stats[stat]) }}
        </span>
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
        <span class="c-jump">
          <button
            v-if="listing.endTime > now"
            type="button"
            class="jump"
            :title="`跳到游戏内第 ${pageById.get(listing.id)} 页`"
            @click="jump(listing)"
          >
            第 {{ pageById.get(listing.id) }} 页
          </button>
          <span v-else class="muted">—</span>
        </span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.variant-a {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow: hidden;
  padding: 6px 18px 56px;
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
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 7px;
  color: var(--text-2);
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1;
  transition: background-color 120ms ease, color 120ms ease;
}

.kind:hover {
  background: #ebebee;
  color: var(--text);
}

.kind.is-active {
  background: var(--surface);
  box-shadow: inset 0 0 0 1px var(--accent-line);
  color: var(--accent-strong);
  font-weight: 600;
}

.kind-count {
  font-size: 11px;
  color: var(--text-3);
}

.kind.is-active .kind-count {
  color: var(--accent);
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

/* ---------- 筛选命令带 ---------- */

.filters {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  padding: 11px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
}

.f-name {
  width: 168px;
}

.filters .chips {
  align-self: center;
}

.tick {
  width: 1px;
  height: 16px;
  margin: 0 2px;
  background: var(--line);
}

.bonus-row {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.b-type {
  width: 124px;
}

.b-num {
  width: 60px;
}

.dash {
  color: var(--text-3);
  font-size: 11px;
}

.b-set {
  width: 168px;
}

.quality {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.q-label {
  margin-right: 2px;
  font-size: 11px;
  color: var(--text-3);
}

.q-num {
  width: 58px;
}

.quick {
  margin-left: 2px;
  padding: 0 8px;
  font-family: var(--mono);
  font-size: 11px;
}

.clear {
  margin-left: auto;
  color: var(--text-3);
  font-size: 12px;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.clear:hover {
  color: var(--accent);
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

.aside {
  color: var(--text-3);
}

.expired-toggle {
  margin-left: 14px;
}

.sort-hint {
  margin-left: auto;
  font-size: 11.5px;
  color: var(--text-3);
}

/* ---------- 表格 ---------- */

.table-wrap {
  --cols: 78px minmax(184px, 1.2fr) 86px 60px 66px 104px minmax(150px, 1fr) 78px 120px 44px 106px minmax(152px, 1fr) 90px;
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
}

/* 护甲页没有槽位，只有一列 armor。 */
.table-wrap.is-armor {
  --cols: 78px minmax(200px, 1.3fr) 62px 104px minmax(168px, 1.05fr) 78px 120px 44px 106px minmax(160px, 1.1fr) 90px;
}

.thead,
.trow {
  display: grid;
  grid-template-columns: var(--cols);
  align-items: center;
  min-width: 1320px;
}

.table-wrap.is-armor .thead,
.table-wrap.is-armor .trow {
  min-width: 1210px;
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
.thead .c-combat,
.thead .c-jump {
  text-align: right;
}

.trow {
  height: 42px;
  /* 行底色直接取 rarity：黄 / 橙 / 红 / 无，让稀有度在扫视时先于文字被读到 */
  background: var(--rarity-row);
  border-bottom: 1px solid color-mix(in srgb, var(--rarity) 12%, var(--line-soft));
  font-size: 12.5px;
  transition: background-color 90ms ease;
}

.trow:last-child {
  border-bottom: 0;
}

.trow:hover {
  background: var(--rarity-row-hover);
}

.trow.is-expired {
  background: var(--surface-2);
  border-bottom-color: var(--line-soft);
}

.trow.is-expired:hover {
  background: #f2f2f4;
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

.trow.is-expired .c-item .name {
  color: var(--text-3);
  text-decoration: line-through;
  text-decoration-color: var(--line-strong);
}

.trow.is-expired .c-price,
.trow.is-expired .c-quality,
.trow.is-expired .c-bids {
  color: var(--text-3);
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

.trow.is-expired .time-badge {
  border-color: var(--line-soft);
  background: var(--surface-2);
  color: var(--text-3);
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

.trow.is-expired .c-trade {
  opacity: 0.6;
}

.c-jump {
  text-align: right;
}

.jump {
  height: 24px;
  padding: 0 9px;
  border: 1px solid var(--line-strong);
  border-radius: 5px;
  background: var(--surface);
  color: var(--text-2);
  font-family: var(--mono);
  font-size: 11px;
  transition: border-color 120ms ease, color 120ms ease, background-color 120ms ease;
}

.jump:hover {
  border-color: var(--accent-line);
  background: var(--accent-soft);
  color: var(--accent-strong);
}

.muted {
  color: var(--text-3);
}
</style>
