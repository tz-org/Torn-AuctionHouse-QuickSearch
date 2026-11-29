<script setup lang="ts">
// PROTOTYPE 变体 C：主从分栏。
// 上方漏斗式逐步收窄（名称 → 槽位与 rarity → bonus → quality），下方紧凑列表 + 拍品详情单。
import { computed, ref, watch } from 'vue'
import {
  BONUS_TYPES,
  COMBAT_STATS,
  KIND_OPTIONS,
  RARITY_OPTIONS,
  SLOT_OPTIONS,
  SNAPSHOT_AT,
  kindLabel,
  type Listing,
} from '../fixture'
import {
  formatClock,
  formatPrice,
  formatQuality,
  formatSnapshotAge,
  formatStat,
  formatTimeLeft,
  pageOf,
  profileUrl,
  rarityLabel,
  startOffsetOf,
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

const { now, kind, showExpired, live, visible, indexById, countOf } = useListingPage()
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

const selectedId = ref<number | null>(null)
const selected = computed<Listing | null>(
  () =>
    visible.value.find((l) => l.id === selectedId.value) ??
    live.value[0] ??
    visible.value[0] ??
    null,
)
const selectedIndex = computed(() =>
  selected.value ? (indexById.value.get(selected.value.id) ?? null) : null,
)
const selectedPage = computed(() => (selectedIndex.value === null ? null : pageOf(selectedIndex.value)))
const selectedOffset = computed(() =>
  selectedIndex.value === null ? null : startOffsetOf(selectedIndex.value),
)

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

/** 列表行里的战斗数值：武器两列合成一格，护甲单值。 */
function combatText(listing: Listing): string {
  return COMBAT_STATS[listing.kind].map((key) => formatStat(listing.stats[key])).join(' / ')
}

/** 十五分钟内结束的标红。 */
function isSoon(listing: Listing) {
  return listing.endTime > now.value && listing.endTime - now.value < 900 /* 秒 */
}
</script>

<template>
  <section class="variant-c">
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

    <div class="funnel">
      <div class="band band-1">
        <span class="step-no num">1</span>
        <span class="step-label">名称</span>
        <UiInput v-model="nameQuery" class="name-input" placeholder="名称包含匹配" clearable aria-label="名称包含匹配" />
      </div>

      <div class="band band-2" :class="{ 'band-2--armor': kind === 'Armor' }">
        <span class="step-no num">2</span>
        <span class="step-label">{{ kind === 'Weapon' ? '槽位与 rarity' : 'rarity' }}</span>
        <template v-if="kind === 'Weapon'">
          <UiChips v-model="slotChoice" :options="slotChips" aria-label="槽位" />
          <span class="tick" />
        </template>
        <UiChips v-model="rarityChoice" :options="rarityChips" aria-label="rarity" />
      </div>

      <div class="band band-3">
        <span class="step-no num">3</span>
        <span class="step-label">bonus</span>
        <div v-for="(row, index) in bonusConditions" :key="index" class="bonus-row">
          <UiSelect v-model="row.type" :options="typeOptions(index)" placeholder="类型" searchable class="b-type" />
          <UiNumber v-model="row.min" placeholder="min" class="b-num" aria-label="bonus 下限" />
          <span class="dash">–</span>
          <UiNumber v-model="row.max" placeholder="max" class="b-num" aria-label="bonus 上限" />
          <button type="button" class="icon-btn" title="移除这一行" @click="removeBonusCondition(index)">×</button>
        </div>
        <button
          v-if="bonusConditions.length < 2"
          type="button"
          class="btn btn-dashed add"
          @click="addBonusCondition"
        >
          + 条件
        </button>
        <UiMultiSelect v-model="bonusSet" :options="BONUS_TYPES" placeholder="集合（命中任一）" class="b-set" />
      </div>

      <div class="band band-4">
        <span class="step-no num">4</span>
        <span class="step-label">quality</span>
        <UiNumber v-model="qualityMin" placeholder="起" class="q-num" aria-label="quality 下限" />
        <span class="dash">–</span>
        <UiNumber v-model="qualityMax" placeholder="止" class="q-num" aria-label="quality 上限" />
        <button type="button" class="btn btn-dashed quick" @click="applyQualityAbove100">&gt; 100</button>
        <span class="funnel-result">
          <b class="num">{{ visible.length }}</b> 条
          <button type="button" class="clear" @click="clearFilters">清空</button>
        </span>
      </div>
    </div>

    <div class="split">
      <div class="list-pane" :class="{ 'is-armor': kind === 'Armor' }">
        <div class="list-head">
          <span><b class="num">{{ visible.length }}</b> 条</span>
          <UiSwitch v-model="showExpired" label="显示已结束" />
        </div>

        <div class="rows-head">
          <span>名称</span>
          <span class="rh-r">{{ COMBAT_STATS[kind].join(' / ') }}</span>
          <span class="rh-r">quality</span>
          <span class="rh-r">price</span>
          <span class="rh-r">剩余</span>
        </div>

        <div class="rows">
          <button
            v-for="listing in visible"
            :key="listing.id"
            type="button"
            class="row"
            :class="{ 'is-selected': selected?.id === listing.id, 'is-expired': listing.endTime <= now }"
            @click="selectedId = listing.id"
          >
            <span class="row-name">
              <i class="row-dot dot" :class="`r-${listing.rarity ?? 'none'}`" />
              {{ listing.name }}
              <i v-if="listing.subType" class="sub num">{{ listing.subType }}</i>
            </span>
            <span class="row-s num">{{ combatText(listing) }}</span>
            <span class="row-q num">{{ formatQuality(listing.quality) }}</span>
            <span class="row-p num">{{ formatPrice(listing.price) }}</span>
            <span class="row-t">
              <span class="time-badge num" :class="{ 'is-soon': isSoon(listing) }">
                {{ formatTimeLeft(listing.endTime, now) }}
              </span>
            </span>
          </button>
        </div>
      </div>

      <div class="detail-pane">
        <div class="detail-card">
          <template v-if="selected">
            <header class="docket" :class="{ 'is-expired': selected.endTime <= now }">
              <div class="tags">
                <span class="rarity-pill" :class="`r-${selected.rarity ?? 'none'}`">
                  <i class="dot" />
                  {{ rarityLabel(selected.rarity) }}
                </span>
                <span class="chip">{{ kindLabel(selected.kind) }}</span>
                <span v-if="selected.slot" class="chip num">{{ selected.slot }}</span>
                <span v-if="selected.endTime <= now" class="chip chip-ended">已结束</span>
              </div>

              <div class="docket-main">
                <div class="title-block">
                  <h2>{{ selected.name }}</h2>
                  <p class="ids num">#{{ selected.id }} · uid {{ selected.uid }}</p>
                </div>
                <div class="hammer">
                  <span class="k num">price</span>
                  <span class="v num">{{ formatPrice(selected.price) }}</span>
                  <span class="bids num">{{ selected.bids }} bids</span>
                </div>
              </div>
            </header>

            <div class="figs">
              <div v-for="stat in COMBAT_STATS[selected.kind]" :key="stat">
                <span class="k num">{{ stat }}</span>
                <span class="v num">{{ formatStat(selected.stats[stat]) }}</span>
              </div>
              <div>
                <span class="k num">quality</span>
                <span class="v num">{{ formatQuality(selected.quality) }}</span>
              </div>
            </div>

            <section class="block">
              <h3>bonuses</h3>
              <div v-for="bonus in selected.bonuses" :key="bonus.type" class="bonus-detail">
                <div class="bonus-head">
                  <span class="b-type">{{ bonus.type }}</span>
                  <span class="b-value num">{{ bonus.value }}</span>
                </div>
                <p v-if="bonus.description">{{ bonus.description }}</p>
              </div>
              <p v-if="!selected.bonuses.length" class="none">该装备没有 bonus。</p>
            </section>

            <section class="block">
              <h3>交易信息</h3>
              <dl class="meta-grid">
                <div>
                  <dt>卖家</dt>
                  <dd>
                    <a
                      class="who link-quiet"
                      :href="profileUrl(selected.seller.id)"
                      target="_blank"
                      rel="noopener noreferrer"
                      :title="`打开 ${selected.seller.name} 的个人主页`"
                    >
                      {{ selected.seller.name }}
                    </a>
                    <span class="muted num">#{{ selected.seller.id }}</span>
                  </dd>
                </div>
                <div>
                  <dt>最高出价</dt>
                  <dd>
                    <template v-if="selected.buyer">
                      <a
                        class="who link-quiet"
                        :href="profileUrl(selected.buyer.id)"
                        target="_blank"
                        rel="noopener noreferrer"
                        :title="`打开 ${selected.buyer.name} 的个人主页`"
                      >
                        {{ selected.buyer.name }}
                      </a>
                      <span class="muted num">#{{ selected.buyer.id }}</span>
                    </template>
                    <span v-else class="muted">暂无出价</span>
                  </dd>
                </div>
                <div>
                  <dt>结束</dt>
                  <dd class="num">{{ formatClock(selected.endTime) }}</dd>
                </div>
                <div>
                  <dt>剩余</dt>
                  <dd class="num">{{ formatTimeLeft(selected.endTime, now) }}</dd>
                </div>
                <div class="meta-wide">
                  <dt>跳转偏移</dt>
                  <dd class="num">
                    <template v-if="selectedPage !== null">第 {{ selectedPage }} 页，start={{ selectedOffset }}</template>
                    <template v-else>已结束，不参与偏移</template>
                  </dd>
                </div>
              </dl>
            </section>

            <button
              type="button"
              class="btn btn-primary jump-primary"
              :disabled="selectedPage === null"
              @click="selectedPage && notImplemented(`跳转到第 ${selectedPage} 页`)"
            >
              <template v-if="selectedPage !== null">跳到游戏内第 {{ selectedPage }} 页</template>
              <template v-else>已结束，无法跳转</template>
            </button>
          </template>
          <div v-else class="empty">在左侧列表选择一条拍卖</div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.variant-c {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow: hidden;
  padding: 6px 18px 56px;
}

/* ---------- 顶栏 ---------- */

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
  align-items: baseline;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 7px;
  color: var(--text-2);
  font-size: 13.5px;
  font-weight: 500;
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

/* ---------- 漏斗：每层比上一层窄，层底线就是收缩的轮廓 ---------- */

.funnel {
  flex: 0 0 auto;
  padding: 6px 18px 10px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
}

.band {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 0;
  padding: 7px 0;
}

.band + .band {
  border-top: 1px solid var(--line-soft);
}

.band-1 {
  max-width: 1080px;
}

.band-2 {
  max-width: 1000px;
}

.band-2--armor {
  max-width: 560px;
}

.band-3 {
  max-width: 860px;
  flex-wrap: wrap;
}

.band-4 {
  max-width: 700px;
}

.step-no {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-size: 10.5px;
  font-weight: 600;
}

.step-label {
  flex: 0 0 84px;
  color: var(--text-2);
  font-size: 12px;
  white-space: nowrap;
}

.name-input {
  flex: 1 1 auto;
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
  width: 120px;
}

.b-num {
  width: 60px;
}

.dash {
  color: var(--text-3);
  font-size: 11px;
}

.b-set {
  width: 216px;
}

.q-num {
  width: 58px;
}

.quick {
  padding: 0 8px;
  font-family: var(--mono);
  font-size: 11px;
}

.funnel-result {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: var(--text-3);
  font-size: 11.5px;
}

.funnel-result b {
  color: var(--text);
  font-size: 13.5px;
  font-weight: 600;
}

.clear {
  color: var(--text-3);
  font-size: 11.5px;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.clear:hover {
  color: var(--accent);
}

/* ---------- 主从分栏 ---------- */

.split {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(420px, 44%) minmax(0, 1fr);
  gap: 12px;
}

.list-pane {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
}

.list-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 14px;
  height: 40px;
  padding: 0 14px;
  border-bottom: 1px solid var(--line-soft);
  color: var(--text-3);
  font-size: 12px;
}

.list-head b {
  color: var(--text);
  font-size: 14px;
  font-weight: 600;
}

.list-head .ui-switch {
  margin-left: auto;
}

.rows-head {
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 122px 68px 102px 108px;
  align-items: center;
  height: 30px;
  border-bottom: 1px solid var(--line);
  background: var(--surface-2);
  color: var(--text-3);
  font-size: 11.5px;
}

.list-pane.is-armor .rows-head {
  grid-template-columns: minmax(0, 1fr) 76px 68px 102px 108px;
}

.rows-head > span {
  padding: 0 10px;
}

.rows-head .rh-r {
  text-align: right;
}

.rows {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
}

.row {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 122px 68px 102px 108px;
  align-items: center;
  width: 100%;
  height: 42px;
  border-bottom: 1px solid var(--line-soft);
  text-align: left;
  transition: background-color 100ms ease;
}

.list-pane.is-armor .row {
  grid-template-columns: minmax(0, 1fr) 76px 68px 102px 108px;
}

.row:hover {
  background: var(--surface-2);
}

.row.is-selected {
  background: var(--accent-soft);
}

.row.is-selected::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 3px;
  background: var(--accent);
}

.row.is-selected .row-name {
  color: var(--accent-strong);
}

.row.is-expired .row-name,
.row.is-expired .row-s,
.row.is-expired .row-q,
.row.is-expired .row-p {
  opacity: 0.5;
}

.row.is-expired .row-name {
  text-decoration: line-through;
  text-decoration-color: var(--line-strong);
}

.row-name {
  padding: 0 12px;
  overflow: hidden;
  color: var(--text);
  font-size: 13.5px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-dot {
  margin-right: 7px;
}

.sub {
  margin-left: 6px;
  color: var(--text-3);
  font-size: 10.5px;
  font-style: normal;
}

.row-s,
.row-q,
.row-p {
  padding: 0 10px;
  color: var(--text-2);
  font-size: 11.5px;
  text-align: right;
  white-space: nowrap;
}

.row-s {
  color: var(--text-3);
  font-size: 11px;
}

.row-q {
  color: var(--text);
}

.row-p {
  color: var(--text);
  font-weight: 600;
}

.row-t {
  display: flex;
  justify-content: flex-end;
  padding: 0 10px;
}

.time-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 58px;
  height: 23px;
  padding: 0 7px;
  border: 1px solid var(--line);
  border-radius: 5px;
  color: var(--text-2);
  font-size: 11px;
  white-space: nowrap;
}

.time-badge.is-soon {
  border-color: #f6d5d5;
  background: #fdf5f5;
  color: var(--bad);
}

.row.is-expired .time-badge {
  border-color: var(--line-soft);
  background: var(--surface-2);
  color: var(--text-3);
}

/* ---------- 详情单 ---------- */

.detail-pane {
  min-width: 0;
  overflow: auto;
}

.detail-card {
  min-height: 100%;
  padding: 22px 26px 28px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
}

/* 详情按文档栏宽排版，别让右对齐的数值飘到屏幕另一头 */
.docket,
.figs,
.block,
.jump-primary {
  max-width: 760px;
}

.docket .tags {
  display: flex;
  align-items: center;
  gap: 8px;
}

.chip {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--surface-3);
  color: var(--text-2);
  font-size: 11px;
}

.chip.chip-ended {
  background: #fdeeee;
  color: var(--bad);
}

.docket-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  margin-top: 12px;
}

.title-block {
  min-width: 0;
}

.title-block h2 {
  margin: 0;
  color: var(--text);
  font-size: 30px;
  font-weight: 600;
  letter-spacing: -0.022em;
  line-height: 1.14;
}

.ids {
  margin: 6px 0 0;
  color: var(--text-3);
  font-size: 11px;
}

/* 价格是详情单上唯一的大号数字 */
.hammer {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0;
  padding-left: 20px;
  border-left: 1px solid var(--line-soft);
}

.hammer .k {
  color: var(--text-3);
  font-size: 10.5px;
}

.hammer .v {
  color: var(--text);
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.15;
  white-space: nowrap;
}

.hammer .bids {
  color: var(--text-3);
  font-size: 10.5px;
}

.docket.is-expired .title-block,
.docket.is-expired .hammer {
  opacity: 0.55;
}

.docket.is-expired .title-block h2 {
  text-decoration: line-through;
  text-decoration-color: var(--line-strong);
}

.figs {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  margin: 20px 0 2px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface-2);
}

.figs > div {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 11px 14px;
  border-left: 1px solid var(--line-soft);
}

.figs > div:first-child {
  border-left: 0;
}

.figs .k {
  color: var(--text-3);
  font-size: 10.5px;
}

.figs .v {
  color: var(--text);
  font-size: 18px;
  font-weight: 500;
  white-space: nowrap;
}

.block {
  margin-top: 24px;
}

.block h3 {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 4px;
  color: var(--text-3);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.block h3::after {
  content: '';
  flex: 1 1 auto;
  height: 1px;
  background: var(--line-soft);
}

.bonus-detail {
  padding: 11px 0;
  border-top: 1px solid var(--line-soft);
}

.bonus-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.b-type {
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
}

.b-value {
  color: var(--text);
  font-size: 18px;
  font-weight: 600;
}

.bonus-detail p {
  max-width: 64ch;
  margin: 4px 0 0;
  color: var(--text-3);
  font-size: 12px;
  line-height: 1.65;
}

.none {
  color: var(--text-3);
  font-size: 12.5px;
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 20px;
  margin: 0;
}

.meta-grid > div {
  padding: 10px 0;
  border-top: 1px solid var(--line-soft);
}

.meta-grid > div.meta-wide {
  grid-column: 1 / -1;
}

.meta-grid dt {
  color: var(--text-3);
  font-size: 10.5px;
}

.meta-grid dd {
  margin: 3px 0 0;
  color: var(--text-2);
  font-size: 12.5px;
}

.muted {
  color: var(--text-3);
}

.meta-grid dd .muted {
  margin-left: 6px;
}

.jump-primary {
  min-width: 240px;
  height: 36px;
  margin-top: 26px;
  font-size: 13px;
}

.empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: var(--text-3);
  font-size: 12.5px;
}

@media (max-width: 900px) {
  .split {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(200px, 40%) minmax(0, 1fr);
  }

  .detail-card {
    padding: 18px 18px 24px;
  }

  .title-block h2 {
    font-size: 24px;
  }
}
</style>
