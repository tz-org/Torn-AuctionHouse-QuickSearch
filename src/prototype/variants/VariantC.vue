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
          <span />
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
            <span class="spine" :class="`r-${listing.rarity ?? 'none'}`" />
            <span class="row-name">
              {{ listing.name }}
              <i v-if="listing.subType" class="sub num">{{ listing.subType }}</i>
            </span>
            <span class="row-s num">{{ combatText(listing) }}</span>
            <span class="row-q num">{{ formatQuality(listing.quality) }}</span>
            <span class="row-p num">{{ formatPrice(listing.price) }}</span>
            <span class="row-t num">{{ formatTimeLeft(listing.endTime, now) }}</span>
          </button>
        </div>
      </div>

      <div class="detail-pane">
        <template v-if="selected">
          <header class="docket" :class="{ 'is-expired': selected.endTime <= now }">
            <div class="tags">
              <span class="rarity" :class="`r-${selected.rarity ?? 'none'}`">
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
  </section>
</template>

<style scoped>
.variant-c {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding-bottom: 52px;
}

/* ---------- 顶栏 ---------- */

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

/* ---------- 漏斗：每层比上一层窄，层底线就是收缩的轮廓 ---------- */

.funnel {
  flex: 0 0 auto;
  padding: 10px 22px 12px;
  border-bottom: 1px solid var(--rule);
  background: var(--ink-2);
}

.band {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 6px 0;
}

.band + .band {
  border-top: 1px solid var(--rule);
}

.band-1 {
  max-width: 1080px;
}

.band-2 {
  max-width: 880px;
}

.band-2--armor {
  max-width: 540px;
}

.band-3 {
  max-width: 700px;
  flex-wrap: wrap;
}

.band-4 {
  max-width: 560px;
}

.step-no {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 17px;
  height: 17px;
  border: 1px solid var(--rule);
  color: var(--bone-3);
  font-size: 9px;
}

.step-label {
  flex: 0 0 84px;
  color: var(--bone-2);
  font-size: 10.5px;
  white-space: nowrap;
}

.name-input {
  flex: 1 1 auto;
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
  width: 116px;
}

.b-num {
  width: 56px;
}

.dash {
  color: var(--bone-3);
  font-size: 11px;
}

.b-set {
  width: 208px;
}

.q-num {
  width: 55px;
}

.quick {
  padding: 0 7px;
  font-family: var(--mono);
  font-size: 9.5px;
}

.funnel-result {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: var(--bone-3);
  font-size: 10.5px;
}

.funnel-result b {
  color: var(--bone);
  font-size: 12.5px;
}

.clear {
  color: var(--bone-3);
  font-size: 9.5px;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.clear:hover {
  color: var(--bone);
}

/* ---------- 主从分栏 ---------- */

.split {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(360px, 40%) minmax(0, 1fr);
}

.list-pane {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--rule);
}

.list-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 14px;
  height: 31px;
  padding: 0 12px;
  border-bottom: 1px solid var(--rule-soft);
  color: var(--bone-3);
  font-size: 10.5px;
}

.list-head b {
  color: var(--bone);
  font-size: 12px;
}

.list-head .ui-switch {
  margin-left: auto;
}

.rows-head {
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: 2px minmax(0, 1fr) 118px 64px 96px 82px;
  align-items: center;
  height: 23px;
  border-bottom: 1px solid var(--rule-soft);
  color: var(--bone-3);
  font-family: var(--mono);
  font-size: 9px;
  letter-spacing: 0.03em;
}

.list-pane.is-armor .rows-head {
  grid-template-columns: 2px minmax(0, 1fr) 74px 64px 96px 82px;
}

.rows-head > span {
  padding: 0 8px;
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
  display: grid;
  grid-template-columns: 2px minmax(0, 1fr) 118px 64px 96px 82px;
  align-items: center;
  width: 100%;
  height: 40px;
  border-bottom: 1px solid var(--rule-soft);
  text-align: left;
  transition: background-color 100ms ease;
}

.list-pane.is-armor .row {
  grid-template-columns: 2px minmax(0, 1fr) 74px 64px 96px 82px;
}

.row:hover {
  background: var(--ink-2);
}

.row.is-selected {
  background: var(--ink-3);
}

.row.is-selected .row-name {
  color: var(--patina);
}

.row.is-expired .row-name,
.row.is-expired .row-s,
.row.is-expired .row-q,
.row.is-expired .row-p {
  opacity: 0.5;
}

.row.is-expired .row-name {
  text-decoration: line-through;
  text-decoration-color: var(--rule-strong);
}

.row.is-expired .spine {
  opacity: 0.24;
}

.spine {
  align-self: stretch;
  background: var(--rarity);
  opacity: 0.9;
}

.row-name {
  padding: 0 10px;
  overflow: hidden;
  color: var(--bone);
  font-family: var(--serif);
  font-size: 14px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sub {
  margin-left: 6px;
  color: var(--bone-3);
  font-size: 9.5px;
  font-style: normal;
}

.row-s,
.row-q,
.row-p,
.row-t {
  padding: 0 8px;
  color: var(--bone-2);
  font-size: 10.5px;
  text-align: right;
  white-space: nowrap;
}

.row-s {
  color: var(--bone-3);
  font-size: 10px;
}

.row-q {
  color: var(--bone);
}

/* ---------- 详情单 ---------- */

.detail-pane {
  min-width: 0;
  overflow: auto;
  padding: 20px 26px 30px;
}

/* 详情按文档栏宽排版，别让右对齐的数值飘到屏幕另一头 */
.docket,
.figs,
.block {
  max-width: 800px;
}

.docket .tags {
  display: flex;
  align-items: center;
  gap: 8px;
}

.rarity {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--rarity);
  font-family: var(--mono);
  font-size: 9.5px;
}

.rarity.r-none {
  color: var(--bone-3);
}

.chip {
  padding: 1px 6px;
  border: 1px solid var(--rule);
  color: var(--bone-3);
  font-size: 9.5px;
}

.chip.chip-ended {
  border-color: var(--rule-strong);
  color: var(--bone-2);
}

.docket-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  margin-top: 8px;
}

.title-block {
  min-width: 0;
}

.title-block h2 {
  margin: 0;
  color: var(--bone);
  font-family: var(--serif);
  font-size: 30px;
  font-weight: 400;
  letter-spacing: 0.002em;
  line-height: 1.12;
}

.ids {
  margin: 6px 0 0;
  color: var(--bone-3);
  font-size: 9.5px;
}

/* 价格是详情单上唯一的大号数字 */
.hammer {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0;
  padding-left: 20px;
  border-left: 1px solid var(--rule-soft);
}

.hammer .k {
  color: var(--bone-3);
  font-size: 9px;
}

.hammer .v {
  color: var(--bone);
  font-size: 24px;
  line-height: 1.15;
  white-space: nowrap;
}

.hammer .bids {
  color: var(--bone-3);
  font-size: 9px;
}

.docket.is-expired .title-block,
.docket.is-expired .hammer {
  opacity: 0.55;
}

.docket.is-expired .title-block h2 {
  text-decoration: line-through;
  text-decoration-color: var(--rule-strong);
}

.figs {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  margin: 18px 0 2px;
  border-top: 1px solid var(--rule);
  border-bottom: 1px solid var(--rule);
}

.figs > div {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 0;
  border-left: 1px solid var(--rule-soft);
}

.figs > div:first-child {
  border-left: 0;
}

.figs > div:not(:first-child) {
  padding-left: 16px;
}

.figs .k {
  color: var(--bone-3);
  font-size: 9px;
}

.figs .v {
  color: var(--bone);
  font-size: 17px;
  white-space: nowrap;
}

.block {
  margin-top: 22px;
}

.block h3 {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 8px;
  color: var(--bone-3);
  font-family: var(--mono);
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0.04em;
}

.block h3::after {
  content: '';
  flex: 1 1 auto;
  height: 1px;
  background: var(--rule-soft);
}

.bonus-detail {
  padding: 9px 0;
  border-top: 1px solid var(--rule-soft);
}

.bonus-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.b-type {
  color: var(--bone);
  font-family: var(--mono);
  font-size: 12px;
}

.b-value {
  color: var(--bone);
  font-size: 17px;
}

.bonus-detail p {
  max-width: 64ch;
  margin: 3px 0 0;
  color: var(--bone-3);
  font-size: 11px;
  line-height: 1.65;
}

.none {
  color: var(--bone-3);
  font-size: 11.5px;
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 0;
}

.meta-grid > div {
  padding: 8px 0;
  border-top: 1px solid var(--rule-soft);
}

.meta-grid > div:nth-child(even) {
  padding-left: 16px;
  border-left: 1px solid var(--rule-soft);
}

.meta-grid > div.meta-wide {
  grid-column: 1 / -1;
  padding-left: 0;
  border-left: 0;
}

.meta-grid dt {
  color: var(--bone-3);
  font-size: 9.5px;
}

.meta-grid dd {
  margin: 3px 0 0;
  color: var(--bone-2);
  font-size: 12px;
}

.muted {
  color: var(--bone-3);
}

.meta-grid dd .muted {
  margin-left: 6px;
}

.jump-primary {
  min-width: 220px;
  height: 32px;
  margin-top: 24px;
  font-size: 12px;
}

.empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: var(--bone-3);
  font-size: 11.5px;
}

@media (max-width: 900px) {
  .split {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(180px, 38%) minmax(0, 1fr);
  }

  .list-pane {
    border-right: 0;
    border-bottom: 1px solid var(--rule);
  }

  .detail-pane {
    padding: 16px 18px 26px;
  }

  .title-block h2 {
    font-size: 24px;
  }
}
</style>
