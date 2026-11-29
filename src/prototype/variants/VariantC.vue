<script setup lang="ts">
// PROTOTYPE 变体 C：主从分栏。
// 上方漏斗式逐步收窄（名称 → 槽位与 rarity → bonus → quality），下方紧凑列表 + 详情面板。
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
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
  selected.value ? indexById.value.get(selected.value.id) ?? null : null,
)
const selectedPage = computed(() => (selectedIndex.value === null ? null : pageOf(selectedIndex.value)))
const selectedOffset = computed(() =>
  selectedIndex.value === null ? null : startOffsetOf(selectedIndex.value),
)

// 护甲没有槽位概念，切过去时清掉武器页的槽位选择。
watch(kind, (next) => {
  if (next === 'Armor') slotChoice.value = []
})

function notImplemented(action: string) {
  ElMessage({ message: `原型：${action}未接入`, type: 'info', grouping: true, duration: 1600 })
}

/** 列表行里的战斗数值：武器两列合成一格，护甲单值。 */
function combatText(listing: Listing): string {
  return COMBAT_STATS[listing.kind].map((key) => formatStat(listing.stats[key])).join(' / ')
}
</script>

<template>
  <section class="variant-c">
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
        <span>{{ formatSnapshotAge(now, SNAPSHOT_AT) }}</span>
        <button type="button" class="ghost" @click="notImplemented('刷新')">刷新</button>
      </div>
    </div>

    <div class="funnel">
      <div class="band band-1">
        <span class="step-no num">1</span>
        <span class="step-label">名称</span>
        <el-input v-model="nameQuery" size="small" placeholder="名称包含匹配" clearable class="name-input" />
      </div>

      <div class="band band-2" :class="{ 'band-2--armor': kind === 'Armor' }">
        <span class="step-no num">2</span>
        <span class="step-label">{{ kind === 'Weapon' ? '槽位与 rarity' : 'rarity' }}</span>
        <template v-if="kind === 'Weapon'">
          <el-checkbox-group v-model="slotChoice" class="chips">
            <el-checkbox-button v-for="s in SLOT_OPTIONS" :key="s" :value="s">{{ s }}</el-checkbox-button>
          </el-checkbox-group>
          <span class="divider" />
        </template>
        <el-checkbox-group v-model="rarityChoice" class="chips">
          <el-checkbox-button v-for="opt in RARITY_OPTIONS" :key="opt.value" :value="opt.value">
            <i class="dot" :class="`r-${opt.value}`" />
            {{ opt.label }}
          </el-checkbox-button>
        </el-checkbox-group>
      </div>

      <div class="band band-3">
        <span class="step-no num">3</span>
        <span class="step-label">bonus</span>
        <div v-for="(row, index) in bonusConditions" :key="index" class="bonus-row">
          <el-select v-model="row.type" size="small" placeholder="类型" class="b-type">
            <el-option v-for="t in typeOptions(index)" :key="t" :label="t" :value="t" />
          </el-select>
          <el-input-number v-model="row.min" :controls="false" size="small" placeholder="min" class="b-num" />
          <span class="dash">–</span>
          <el-input-number v-model="row.max" :controls="false" size="small" placeholder="max" class="b-num" />
          <button type="button" class="remove" title="移除这一行" @click="removeBonusCondition(index)">×</button>
        </div>
        <el-button v-if="bonusConditions.length < 2" size="small" class="add" @click="addBonusCondition">
          + 条件
        </el-button>
        <el-select v-model="bonusSet" multiple collapse-tags size="small" placeholder="集合（命中任一）" class="b-set">
          <el-option v-for="t in BONUS_TYPES" :key="t" :label="t" :value="t" />
        </el-select>
      </div>

      <div class="band band-4">
        <span class="step-no num">4</span>
        <span class="step-label">quality</span>
        <el-input-number v-model="qualityMin" :controls="false" size="small" placeholder="起" class="q-num" />
        <span class="dash">–</span>
        <el-input-number v-model="qualityMax" :controls="false" size="small" placeholder="止" class="q-num" />
        <button type="button" class="quick" @click="applyQualityAbove100">&gt; 100</button>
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
          <label class="expired-toggle">
            <el-switch v-model="showExpired" size="small" />
            <span>显示已结束</span>
          </label>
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
          <header class="detail-head" :class="{ 'is-expired': selected.endTime <= now }">
            <div class="tags">
              <span class="rarity" :class="`r-${selected.rarity ?? 'none'}`">
                <i class="dot" />
                {{ rarityLabel(selected.rarity) }}
              </span>
              <span class="chip">{{ kindLabel(selected.kind) }}</span>
              <span v-if="selected.slot" class="chip num">{{ selected.slot }}</span>
              <span v-if="selected.endTime <= now" class="chip ended">已结束</span>
            </div>
            <h2>{{ selected.name }}</h2>
            <div class="ids num">
              <span>#{{ selected.id }}</span>
              <span>uid {{ selected.uid }}</span>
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
            <div>
              <span class="k num">price</span>
              <span class="v num">{{ formatPrice(selected.price) }}</span>
            </div>
            <div>
              <span class="k num">bids</span>
              <span class="v num">{{ selected.bids }}</span>
            </div>
          </div>

          <section class="block">
            <h3>bonuses</h3>
            <div v-for="bonus in selected.bonuses" :key="bonus.type" class="bonus-detail">
              <div class="bonus-head">
                <span class="b-type-name num">{{ bonus.type }}</span>
                <span class="b-value num">{{ bonus.value }}</span>
              </div>
              <p v-if="bonus.description">{{ bonus.description }}</p>
            </div>
            <p v-if="!selected.bonuses.length" class="none">该装备没有 bonus，rarity 为 null。</p>
          </section>

          <section class="block">
            <h3>条目</h3>
            <dl class="meta-grid">
              <div>
                <dt>卖家</dt>
                <dd>
                  <a
                    class="who"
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
                      class="who"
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
              <div>
                <dt>跳转偏移</dt>
                <dd class="num">
                  <template v-if="selectedPage !== null">第 {{ selectedPage }} 页，start={{ selectedOffset }}</template>
                  <template v-else>已结束，不参与偏移</template>
                </dd>
              </div>
            </dl>
          </section>

          <el-button
            type="primary"
            class="jump-primary"
            :disabled="selectedPage === null"
            @click="selectedPage && notImplemented(`跳转到第 ${selectedPage} 页`)"
          >
            <template v-if="selectedPage !== null">跳到游戏内第 {{ selectedPage }} 页</template>
            <template v-else>已结束，无法跳转</template>
          </el-button>
        </template>
        <div v-else class="empty">从左侧列表选择条目</div>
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
  padding-bottom: 56px;
}

.bar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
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

.funnel {
  flex: 0 0 auto;
  padding: 10px 20px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--ink-2);
}

.band {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 auto;
  padding: 5px 0;
}

.band-1 {
  max-width: 1060px;
}

.band-2 {
  max-width: 860px;
}

.band-2--armor {
  max-width: 560px;
}

.band-3 {
  max-width: 660px;
  flex-wrap: wrap;
}

.band-4 {
  max-width: 470px;
}

.step-no {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: 1px solid var(--line);
  font-size: 9px;
  color: var(--bone-3);
}

.step-label {
  flex: 0 0 96px;
  font-size: 11px;
  color: var(--bone-2);
  white-space: nowrap;
}

.name-input {
  flex: 1 1 auto;
}

.chips {
  display: inline-flex;
}

.chips :deep(.el-checkbox-button__inner) {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.chips .dot {
  width: 5px;
  height: 5px;
}

.divider {
  width: 1px;
  height: 16px;
  background: var(--line);
  margin: 0 2px;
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

.add {
  border-style: dashed;
  background: transparent;
  color: var(--bone-2);
}

.b-set {
  width: 220px;
}

.q-num {
  width: 56px;
}

.quick {
  height: 24px;
  padding: 0 7px;
  font-family: var(--mono);
  font-size: 10px;
  color: var(--verdigris);
  border: 1px solid var(--verdigris-line);
  background: var(--verdigris-dim);
}

.funnel-result {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--bone-3);
}

.funnel-result b {
  font-size: 13px;
  color: var(--bone);
}

.clear {
  font-size: 10px;
  color: var(--bone-3);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.clear:hover {
  color: var(--bone);
}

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
  border-right: 1px solid var(--line);
}

.list-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 14px;
  height: 30px;
  padding: 0 12px;
  border-bottom: 1px solid var(--line-soft);
  font-size: 11px;
  color: var(--bone-3);
}

.list-head b {
  font-size: 12px;
  color: var(--bone);
}

.expired-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  color: var(--bone-2);
  cursor: pointer;
}

.rows-head {
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: 3px minmax(0, 1fr) 118px 66px 96px 84px;
  align-items: center;
  height: 22px;
  border-bottom: 1px solid var(--line-soft);
  font-family: var(--mono);
  font-size: 9.5px;
  color: var(--bone-3);
}

.list-pane.is-armor .rows-head {
  grid-template-columns: 3px minmax(0, 1fr) 74px 66px 96px 84px;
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
  grid-template-columns: 3px minmax(0, 1fr) 118px 66px 96px 84px;
  align-items: center;
  width: 100%;
  height: 40px;
  text-align: left;
  border-bottom: 1px solid var(--line-soft);
}

.list-pane.is-armor .row {
  grid-template-columns: 3px minmax(0, 1fr) 74px 66px 96px 84px;
}

.row:hover {
  background: var(--ink-2);
}

.row.is-selected {
  background: var(--ink-3);
}

.row.is-selected .row-name {
  color: var(--verdigris);
}

.row.is-expired {
  color: var(--bone-3);
}

.row.is-expired .row-name,
.row.is-expired .row-s,
.row.is-expired .row-q,
.row.is-expired .row-p {
  opacity: 0.55;
}

.row.is-expired .spine {
  opacity: 0.22;
}

.spine {
  align-self: stretch;
  background: var(--rarity);
  opacity: 0.85;
}

.row-name {
  padding: 0 10px;
  font-size: 12.5px;
  color: var(--bone);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sub {
  margin-left: 6px;
  font-size: 10px;
  font-style: normal;
  color: var(--bone-3);
}

.row-s,
.row-q,
.row-p,
.row-t {
  padding: 0 8px;
  text-align: right;
  font-size: 11px;
  color: var(--bone-2);
  white-space: nowrap;
}

.row-s {
  font-size: 10.5px;
  color: var(--bone-3);
}

.row-q {
  color: var(--bone);
}

.detail-pane {
  min-width: 0;
  overflow: auto;
  padding: 18px 24px 28px;
}

.detail-head .tags {
  display: flex;
  align-items: center;
  gap: 8px;
}

.rarity {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--mono);
  font-size: 10px;
  color: var(--rarity);
}

.rarity.r-none {
  color: var(--bone-3);
}

.chip {
  font-size: 10px;
  color: var(--bone-3);
  border: 1px solid var(--line);
  padding: 1px 6px;
}

.chip.ended {
  color: var(--bone-2);
  border-color: #3a3227;
}

.detail-head h2 {
  margin: 8px 0 4px;
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--bone);
}

.ids {
  display: flex;
  gap: 14px;
  font-size: 10px;
  color: var(--bone-3);
}

.detail-head.is-expired h2,
.detail-head.is-expired .ids {
  opacity: 0.55;
}

.figs {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  margin: 16px 0 4px;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
}

.figs > div {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 0;
  border-left: 1px solid var(--line-soft);
}

.figs > div:first-child {
  border-left: 0;
}

.figs > div:not(:first-child) {
  padding-left: 16px;
}

.fig .k,
.figs .k {
  font-size: 9.5px;
  color: var(--bone-3);
}

.figs .v {
  font-size: 17px;
  color: var(--bone);
  white-space: nowrap;
}

.block {
  margin-top: 20px;
}

.block h3 {
  margin: 0 0 8px;
  font-family: var(--mono);
  font-size: 11px;
  font-weight: 500;
  color: var(--bone-3);
}

.bonus-detail {
  padding: 9px 0;
  border-top: 1px solid var(--line-soft);
}

.bonus-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.b-type-name {
  font-size: 13px;
  color: var(--bone);
}

.b-value {
  font-size: 17px;
  font-weight: 600;
  color: var(--bone);
}

.bonus-detail p {
  margin: 3px 0 0;
  max-width: 62ch;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--bone-3);
}

.none {
  font-size: 12px;
  color: var(--bone-3);
}

.meta-grid {
  margin: 0;
  display: grid;
  gap: 0;
}

.meta-grid > div {
  display: grid;
  grid-template-columns: 86px minmax(0, 1fr);
  align-items: baseline;
  padding: 6px 0;
  border-top: 1px solid var(--line-soft);
}

.meta-grid dt {
  font-size: 11px;
  color: var(--bone-3);
}

.meta-grid dd {
  margin: 0;
  font-size: 12px;
  color: var(--bone-2);
}

.muted {
  color: var(--bone-3);
}

.who {
  color: var(--bone);
  text-decoration: underline;
  text-decoration-color: var(--line);
  text-underline-offset: 2px;
}

.who:hover {
  color: var(--verdigris);
  text-decoration-color: var(--verdigris-line);
}

.meta-grid dd .muted {
  margin-left: 6px;
}

.jump-primary {
  margin-top: 22px;
  min-width: 200px;
}

.empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-size: 12px;
  color: var(--bone-3);
}

@media (max-width: 900px) {
  .split {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(180px, 38%) minmax(0, 1fr);
  }

  .list-pane {
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }

  .detail-pane {
    display: block;
    padding: 14px 16px 24px;
  }
}
</style>
