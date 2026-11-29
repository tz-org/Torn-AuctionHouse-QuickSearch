<script setup lang="ts">
// PROTOTYPE 变体 A：高密度表格。
// 顶部一条紧凑筛选栏，下方全宽表格，列对齐固定；目标是一屏看到最多条目。
import { computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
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

// 护甲没有槽位概念，切过去时清掉武器页的槽位选择。
watch(kind, (next) => {
  if (next === 'Armor') slotChoice.value = []
})

function notImplemented(action: string) {
  ElMessage({ message: `原型：${action}未接入`, type: 'info', grouping: true, duration: 1600 })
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
      <div class="tabs" role="tablist">
        <button
          v-for="option in KIND_OPTIONS"
          :key="option.value"
          type="button"
          class="tab"
          :class="{ 'is-active': kind === option.value }"
          role="tab"
          :aria-selected="kind === option.value"
          @click="kind = option.value"
        >
          {{ option.label }}
          <span class="tab-count num">{{ countOf(option.value) }}</span>
        </button>
      </div>

      <div class="snapshot">
        <span>数据截至 <b class="num">{{ formatClock(SNAPSHOT_AT) }}</b></span>
        <span class="age">{{ formatSnapshotAge(now, SNAPSHOT_AT) }}</span>
        <button type="button" class="ghost" @click="notImplemented('刷新')">刷新</button>
      </div>
    </div>

    <div class="filters">
      <el-input v-model="nameQuery" size="small" placeholder="名称" clearable class="f-name" />

      <template v-if="kind === 'Weapon'">
        <el-checkbox-group v-model="slotChoice" class="chips">
          <el-checkbox-button v-for="s in SLOT_OPTIONS" :key="s" :value="s">{{ s }}</el-checkbox-button>
        </el-checkbox-group>

        <span class="divider" />
      </template>

      <el-checkbox-group v-model="rarityChoice" class="chips rarity-chips">
        <el-checkbox-button v-for="opt in RARITY_OPTIONS" :key="opt.value" :value="opt.value">
          <i class="dot" :class="`r-${opt.value}`" />
          {{ opt.label }}
        </el-checkbox-button>
      </el-checkbox-group>

      <span class="divider" />

      <div v-for="(row, index) in bonusConditions" :key="index" class="bonus-row">
        <el-select v-model="row.type" size="small" placeholder="bonus 类型" class="b-type">
          <el-option v-for="t in typeOptions(index)" :key="t" :label="t" :value="t" />
        </el-select>
        <el-input-number v-model="row.min" :controls="false" size="small" placeholder="min" class="b-num" />
        <span class="dash">–</span>
        <el-input-number v-model="row.max" :controls="false" size="small" placeholder="max" class="b-num" />
        <button type="button" class="remove" title="移除这一行" @click="removeBonusCondition(index)">×</button>
      </div>

      <el-button v-if="bonusConditions.length < 2" size="small" class="add-bonus" @click="addBonusCondition">
        + bonus 条件
      </el-button>

      <el-select
        v-model="bonusSet"
        multiple
        collapse-tags
        size="small"
        placeholder="bonus 集合（命中任一）"
        class="b-set"
      >
        <el-option v-for="t in BONUS_TYPES" :key="t" :label="t" :value="t" />
      </el-select>

      <div class="quality">
        <span class="q-label">quality</span>
        <el-input-number v-model="qualityMin" :controls="false" size="small" placeholder="起" class="q-num" />
        <span class="dash">–</span>
        <el-input-number v-model="qualityMax" :controls="false" size="small" placeholder="止" class="q-num" />
        <button type="button" class="quick" @click="applyQualityAbove100">&gt; 100</button>
      </div>

      <button type="button" class="clear" @click="clearFilters">清空</button>
    </div>

    <div class="result-line">
      <span class="num">{{ visible.length }}</span> 条
      <span v-if="expiredCount > 0 && !showExpired" class="muted">（{{ expiredCount }} 条已结束未显示）</span>
      <label class="expired-toggle">
        <el-switch v-model="showExpired" size="small" />
        <span>显示已结束</span>
      </label>
      <span class="sort-hint">按结束时间升序</span>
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
        <span class="c-time num" :class="{ ended: listing.endTime <= now }">
          {{ formatTimeLeft(listing.endTime, now) }}
        </span>
        <span class="c-trade">
          <span class="trader">
            <i class="role">卖家</i>
            <a
              class="who"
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
              class="who"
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
  padding-bottom: 56px;
}

.bar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 16px;
  height: 38px;
  padding: 0 14px;
  border-bottom: 1px solid var(--line-soft);
}

.tabs {
  display: flex;
  gap: 2px;
}

.tab {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 10px;
  font-size: 12px;
  color: var(--bone-3);
  border: 1px solid transparent;
}

.tab:hover {
  color: var(--bone);
}

.tab.is-active {
  color: var(--bone);
  border-color: var(--line);
  background: var(--ink-3);
}

.tab-count {
  font-size: 10px;
  color: var(--bone-3);
}

.snapshot {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 11px;
  color: var(--bone-3);
}

.snapshot b {
  color: var(--bone-2);
  font-weight: 400;
}

.age {
  color: var(--bone-3);
}

.ghost {
  height: 22px;
  padding: 0 8px;
  border: 1px solid var(--line);
  color: var(--bone-2);
  font-size: 11px;
}

.ghost:hover {
  border-color: var(--verdigris-line);
  color: var(--verdigris);
}

.filters {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-bottom: 1px solid var(--line);
  background: var(--ink-2);
}

.f-name {
  width: 150px;
}

.chips {
  display: inline-flex;
}

.rarity-chips :deep(.el-checkbox-button__inner) {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
}

.rarity-chips .dot {
  width: 5px;
  height: 5px;
}

.divider {
  width: 1px;
  height: 16px;
  background: var(--line);
  margin: 0 3px;
}

.bonus-row {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.b-type {
  width: 116px;
}

.b-num {
  width: 58px;
}

.b-num :deep(.el-input__inner),
.q-num :deep(.el-input__inner) {
  text-align: center;
}

.dash {
  color: var(--bone-3);
  font-size: 11px;
}

.remove {
  width: 18px;
  height: 18px;
  color: var(--bone-3);
  font-size: 13px;
  line-height: 1;
}

.remove:hover {
  color: var(--r-red);
}

.add-bonus {
  --el-button-bg-color: transparent;
  border-style: dashed;
  color: var(--bone-2);
}

.b-set {
  width: 178px;
}

.quality {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.q-label {
  font-family: var(--mono);
  font-size: 11px;
  color: var(--bone-3);
}

.q-num {
  width: 54px;
}

.quick {
  height: 24px;
  padding: 0 7px;
  margin-left: 2px;
  font-family: var(--mono);
  font-size: 11px;
  color: var(--verdigris);
  border: 1px solid var(--verdigris-line);
  background: var(--verdigris-dim);
}

.clear {
  margin-left: auto;
  font-size: 11px;
  color: var(--bone-3);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.clear:hover {
  color: var(--bone);
}

.result-line {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 26px;
  padding: 0 14px;
  font-size: 11px;
  color: var(--bone-3);
  border-bottom: 1px solid var(--line-soft);
}

.result-line .num {
  color: var(--bone);
  font-size: 12px;
}

.result-line .muted {
  color: var(--bone-3);
}

.expired-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: 10px;
  color: var(--bone-2);
  cursor: pointer;
}

.sort-hint {
  margin-left: auto;
  font-family: var(--mono);
  font-size: 10px;
  color: var(--bone-3);
}

.table-wrap {
  --cols: 3px 66px minmax(148px, 1.35fr) 80px 58px 62px 68px minmax(148px, 1.05fr) 76px 108px 36px 88px 170px 62px;
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
}

/* 护甲页没有槽位列，只有一列 armor。 */
.table-wrap.is-armor {
  --cols: 3px 66px minmax(160px, 1.5fr) 66px 68px minmax(160px, 1.1fr) 76px 108px 36px 88px 180px 62px;
}

.thead,
.trow {
  display: grid;
  grid-template-columns: var(--cols);
  align-items: center;
  min-width: 1180px;
}

.table-wrap.is-armor .thead,
.table-wrap.is-armor .trow {
  min-width: 1010px;
}

.thead {
  position: sticky;
  top: 0;
  z-index: 3;
  height: 28px;
  background: var(--ink);
  border-bottom: 1px solid var(--line);
  font-family: var(--mono);
  font-size: 10px;
  color: var(--bone-3);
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
  height: 38px;
  border-bottom: 1px solid var(--line-soft);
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
  opacity: 0.85;
}

.trow.is-expired {
  color: var(--bone-3);
}

.trow.is-expired .c-item .name,
.trow.is-expired .c-quality,
.trow.is-expired .c-price {
  opacity: 0.55;
}

.trow.is-expired .spine {
  opacity: 0.22;
}

.c-item {
  display: flex;
  align-items: baseline;
  gap: 7px;
}

.c-item .name {
  font-size: 12.5px;
  color: var(--bone);
}

.trow.is-expired .c-item .name {
  color: var(--bone-2);
}

.sub {
  font-size: 10px;
  font-style: normal;
  color: var(--bone-3);
}

.c-slot {
  font-size: 11px;
  color: var(--bone-2);
}

.rarity {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--mono);
  font-size: 10px;
  color: var(--rarity);
}

.r-none {
  color: var(--bone-3);
}

.c-bonuses {
  display: flex;
  align-items: center;
  gap: 10px;
}

.bonus {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
}

.b-type-name {
  font-family: var(--mono);
  font-size: 11px;
  color: var(--bone-2);
}

.bonus b {
  font-size: 11px;
  color: var(--bone);
  font-weight: 600;
}

.c-quality,
.c-price {
  text-align: right;
  font-size: 12px;
  color: var(--bone);
}

.c-price {
  color: var(--bone-2);
}

.c-bids {
  text-align: right;
  font-size: 11px;
  color: var(--bone-3);
}

.c-time {
  font-size: 11px;
  color: var(--bone-2);
}

.c-time.ended {
  color: var(--bone-2);
}

.c-combat {
  text-align: right;
  font-size: 11.5px;
  color: var(--bone-2);
}

.c-trade {
  display: flex;
  flex-direction: column;
  gap: 0;
  line-height: 1.34;
  overflow: hidden;
}

.trader {
  display: flex;
  align-items: baseline;
  gap: 4px;
  min-width: 0;
}

.role {
  flex: 0 0 40px;
  font-style: normal;
  font-size: 9px;
  color: var(--bone-3);
}

.who {
  min-width: 0;
  font-size: 11px;
  color: var(--bone-2);
  text-decoration: underline;
  text-decoration-color: var(--line);
  text-underline-offset: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.who:hover {
  color: var(--verdigris);
  text-decoration-color: var(--verdigris-line);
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
  font-family: var(--mono);
  font-size: 10px;
  color: var(--verdigris);
  border-bottom: 1px solid transparent;
}

.jump:hover {
  border-bottom-color: var(--verdigris-line);
}

.muted {
  color: var(--bone-3);
}
</style>
