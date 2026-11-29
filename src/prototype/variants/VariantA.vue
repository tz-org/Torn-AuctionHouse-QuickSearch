<script setup lang="ts">
// PROTOTYPE 变体 A：高密度拍卖台账。
// 顶部一条命令带，下方全宽表格，列对齐固定；目标是一屏看到最多条目。
import { computed, watch } from 'vue'
import {
  BONUS_TYPES,
  COMBAT_STATS,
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
import UiInput from '../../ui/UiInput.vue'
import UiMultiSelect from '../../ui/UiMultiSelect.vue'
import UiNumber from '../../ui/UiNumber.vue'
import UiSelect from '../../ui/UiSelect.vue'
import UiSwitch from '../../ui/UiSwitch.vue'
import { notImplemented } from '../../ui/toast'

const { now, kind, showExpired, visible, pageById, expiredCount, countOf } = useListingPage()
const {
  nameQuery,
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
} = useFilterPanel()

/** 表头与单元格共用同一份「这类装备看哪几项」的次序。 */
const combatStats = computed(() => COMBAT_STATS[kind.value])
const slotChips = SLOT_OPTIONS.map((slot) => ({ value: slot, label: slot }))
const rarityChips = RARITY_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
  dot: `r-${option.value}`,
}))

// 护甲没有槽位概念，切过去时清掉武器页的槽位选择。
watch(kind, (next) => {
  if (next === 'Armor') slotChoice.value = []
})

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
      <UiInput v-model="nameQuery" class="f-name" placeholder="名称" clearable aria-label="名称包含匹配" />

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

      <UiMultiSelect v-model="bonusSet" :options="BONUS_TYPES" placeholder="bonus 集合" class="b-set" />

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
        <span />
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
        <span class="c-jump">跳转</span>
      </div>

      <div
        v-for="listing in visible"
        :key="listing.id"
        class="trow"
        :class="{ 'is-expired': listing.endTime <= now }"
      >
        <span class="spine" :class="`r-${listing.rarity ?? 'none'}`" />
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
          <span class="rarity" :class="`r-${listing.rarity ?? 'none'}`">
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
        <span class="c-time num">{{ formatTimeLeft(listing.endTime, now) }}</span>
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
  overflow: hidden;
  padding-bottom: 52px;
}

/* ---------- 顶部：分类页签 + 快照信息 ---------- */

.bar {
  flex: 0 0 auto;
  display: flex;
  align-items: stretch;
  gap: 18px;
  height: 44px;
  padding: 0 14px;
  border-bottom: 1px solid var(--rule-soft);
}

.kinds {
  display: flex;
  gap: 18px;
}

.kind {
  display: flex;
  align-items: baseline;
  gap: 6px;
  border-bottom: 1px solid transparent;
  color: var(--bone-3);
  font-size: 12.5px;
  transition: color 120ms ease, border-color 120ms ease;
}

.kind:hover {
  color: var(--bone);
}

.kind.is-active {
  border-bottom-color: var(--patina);
  color: var(--bone);
}

.kind-count {
  font-size: 9.5px;
  color: var(--bone-3);
}

.kind.is-active .kind-count {
  color: var(--patina);
}

.snapshot {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 10.5px;
  color: var(--bone-3);
  white-space: nowrap;
}

.snapshot b {
  color: var(--bone-2);
  font-weight: 400;
}

.age {
  color: var(--bone-3);
}

/* ---------- 筛选命令带 ---------- */

.filters {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--rule);
  background: var(--ink-2);
}

.f-name {
  width: 128px;
}

.filters .chips {
  align-self: center;
}

.tick {
  width: 1px;
  height: 14px;
  margin: 0 2px;
  background: var(--rule);
}

.bonus-row {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.b-type {
  width: 118px;
}

.b-num {
  width: 56px;
}

.dash {
  color: var(--bone-3);
  font-size: 11px;
}

.b-set {
  width: 156px;
}

.quality {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.q-label {
  margin-right: 2px;
  font-size: 10px;
  color: var(--bone-3);
}

.q-num {
  width: 54px;
}

.quick {
  margin-left: 2px;
  padding: 0 7px;
  font-family: var(--mono);
  font-size: 10px;
}

.clear {
  margin-left: auto;
  color: var(--bone-3);
  font-size: 10.5px;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.clear:hover {
  color: var(--bone);
}

/* ---------- 结果行 ---------- */

.result-line {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 7px;
  height: 27px;
  padding: 0 14px;
  border-bottom: 1px solid var(--rule-soft);
  color: var(--bone-3);
  font-size: 10.5px;
}

.result-line .count {
  color: var(--bone);
  font-size: 12px;
}

.aside {
  color: var(--bone-3);
}

.expired-toggle {
  margin-left: 12px;
}

.sort-hint {
  margin-left: auto;
  font-size: 9.5px;
  color: var(--bone-3);
}

/* ---------- 表格 ---------- */

.table-wrap {
  --cols: 2px 70px minmax(170px, 1.15fr) 74px 56px 62px 64px minmax(160px, 0.95fr) 68px 104px 38px 84px minmax(160px, 1fr) 58px;
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
}

/* 护甲页没有槽位，只有一列 armor。 */
.table-wrap.is-armor {
  --cols: 2px 70px minmax(180px, 1.2fr) 60px 64px minmax(170px, 1fr) 68px 104px 38px 84px minmax(180px, 1.1fr) 58px;
}

.thead,
.trow {
  display: grid;
  grid-template-columns: var(--cols);
  align-items: center;
  min-width: 1176px;
}

.table-wrap.is-armor .thead,
.table-wrap.is-armor .trow {
  min-width: 1078px;
}

.thead {
  position: sticky;
  top: 0;
  z-index: 3;
  height: 27px;
  border-bottom: 1px solid var(--rule);
  background: var(--ink);
  color: var(--bone-3);
  font-family: var(--mono);
  font-size: 10px;
  letter-spacing: 0.04em;
}

.thead > span {
  padding: 0 8px;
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
  height: 36px;
  border-bottom: 1px solid var(--rule-soft);
  font-size: 12px;
}

.trow:hover {
  background: var(--ink-2);
}

.trow > span {
  padding: 0 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.spine {
  align-self: stretch;
  padding: 0 !important;
  background: var(--rarity);
  opacity: 0.9;
}

.trow.is-expired {
  color: var(--bone-3);
}

.trow.is-expired .spine {
  opacity: 0.24;
}

.c-item {
  display: flex;
  align-items: baseline;
  gap: 7px;
  min-width: 0;
}

.c-item .name {
  font-family: var(--serif);
  font-size: 14px;
  letter-spacing: 0.002em;
  color: var(--bone);
  overflow: hidden;
  text-overflow: ellipsis;
}

.trow.is-expired .c-item .name {
  color: var(--bone-3);
  text-decoration: line-through;
  text-decoration-color: var(--rule-strong);
}

.sub {
  font-size: 9.5px;
  font-style: normal;
  color: var(--bone-3);
}

.c-slot {
  font-size: 10.5px;
  color: var(--bone-3);
}

.rarity {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--mono);
  font-size: 9.5px;
  color: var(--rarity);
}

.rarity.r-none {
  color: var(--bone-3);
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
  font-family: var(--mono);
  font-size: 10px;
  color: var(--bone-3);
  overflow: hidden;
  text-overflow: ellipsis;
}

.bonus b {
  font-size: 10.5px;
  font-weight: 500;
  color: var(--bone-2);
}

.c-quality,
.c-price {
  text-align: right;
  font-size: 12px;
  color: var(--bone-2);
}

.c-price {
  color: var(--bone);
}

.c-bids {
  text-align: right;
  font-size: 10px;
  color: var(--bone-3);
}

.c-time {
  font-size: 10.5px;
  color: var(--bone-2);
}

.trow.is-expired .c-time {
  color: var(--bone-3);
}

.c-combat {
  text-align: right;
  font-size: 11px;
  color: var(--bone-2);
}

.c-trade {
  display: flex;
  flex-direction: column;
  gap: 0;
  line-height: 1.36;
  overflow: hidden;
}

.trader {
  display: flex;
  align-items: baseline;
  gap: 4px;
  min-width: 0;
}

.role {
  flex: 0 0 42px;
  font-style: normal;
  font-size: 9px;
  color: var(--bone-3);
}

.who {
  min-width: 0;
  font-size: 10.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.who-none {
  color: var(--bone-3);
  text-decoration: none;
}

.trow.is-expired .c-trade {
  opacity: 0.55;
}

.c-jump {
  text-align: right;
}

.jump {
  padding: 0;
  font-family: var(--mono);
  font-size: 9.5px;
  color: var(--patina);
  border-bottom: 1px solid transparent;
}

.jump:hover {
  border-bottom-color: var(--patina-line);
}

.muted {
  color: var(--bone-3);
}
</style>
