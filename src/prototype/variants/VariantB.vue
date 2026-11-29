<script setup lang="ts">
// PROTOTYPE 变体 B：常驻筛选侧栏 + 拍品卡片。
// 目标不是一屏塞满，而是可浏览、可扫视：一屏约 9 张卡，bonus 是卡内注释标签。
import { watch } from 'vue'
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
  profileUrl,
  rarityLabel,
} from '../format'
import { useFilterPanel } from '../useFilterPanel'
import { useListingPage } from '../useListingPage'
import UiCheckGroup from '../../ui/UiCheckGroup.vue'
import UiInput from '../../ui/UiInput.vue'
import UiMultiSelect from '../../ui/UiMultiSelect.vue'
import UiNumber from '../../ui/UiNumber.vue'
import UiSelect from '../../ui/UiSelect.vue'
import UiSwitch from '../../ui/UiSwitch.vue'
import { notImplemented } from '../../ui/toast'

const { now, kind, showExpired, all, live, visible, pageById, countOf } = useListingPage()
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

const slotChecks = SLOT_OPTIONS.map((slot) => ({ value: slot, label: slot }))
const rarityChecks = RARITY_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
  dot: `r-${option.value}`,
  tone: `r-${option.value}`,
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
  <section class="variant-b">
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

    <div class="body">
      <aside class="rail">
        <section class="sec">
          <h2>名称</h2>
          <UiInput v-model="nameQuery" placeholder="包含匹配，不区分大小写" clearable aria-label="名称包含匹配" />
        </section>

        <section v-if="kind === 'Weapon'" class="sec">
          <h2>槽位</h2>
          <UiCheckGroup v-model="slotChoice" :options="slotChecks" />
        </section>

        <section class="sec">
          <h2>rarity</h2>
          <UiCheckGroup v-model="rarityChoice" :options="rarityChecks" />
        </section>

        <section class="sec">
          <h2>bonus 条件</h2>
          <p class="hint">每行类型 + 数值区间，多行之间为 AND</p>
          <div v-for="(row, index) in bonusConditions" :key="index" class="bc">
            <div class="bc-top">
              <UiSelect v-model="row.type" :options="typeOptions(index)" placeholder="bonus 类型" searchable class="bc-type" />
              <button type="button" class="icon-btn" title="移除这一行" @click="removeBonusCondition(index)">×</button>
            </div>
            <div class="bc-range">
              <UiNumber v-model="row.min" placeholder="min" class="bc-num" aria-label="bonus 下限" />
              <span class="dash">–</span>
              <UiNumber v-model="row.max" placeholder="max" class="bc-num" aria-label="bonus 上限" />
            </div>
          </div>
          <button
            v-if="bonusConditions.length < 2"
            type="button"
            class="btn btn-dashed add"
            @click="addBonusCondition"
          >
            + 添加条件行
          </button>
        </section>

        <section class="sec">
          <h2>bonus 集合</h2>
          <p class="hint">命中任一即可，与上面的条件为 AND</p>
          <UiMultiSelect v-model="bonusSet" :options="BONUS_TYPES" placeholder="选择一批类型" class="full" />
        </section>

        <section class="sec">
          <h2>quality</h2>
          <div class="q-row">
            <UiNumber v-model="qualityMin" placeholder="起" class="q-num" aria-label="quality 下限" />
            <span class="dash">–</span>
            <UiNumber v-model="qualityMax" placeholder="止" class="q-num" aria-label="quality 上限" />
          </div>
          <button type="button" class="btn btn-dashed quick" @click="applyQualityAbove100">
            只看 quality &gt; 100
          </button>
        </section>

        <button type="button" class="btn btn-quiet clear" @click="clearFilters">清空全部条件</button>
      </aside>

      <div class="main">
        <div class="list-head">
          <span class="counts"><b class="num">{{ live.length }}</b> 条在售 <span class="muted">共 {{ all.length }} 条</span></span>
          <UiSwitch v-model="showExpired" label="显示已结束" />
          <span class="sort-hint num">按结束时间升序</span>
        </div>

        <div class="grid">
          <article
            v-for="listing in visible"
            :key="listing.id"
            class="card"
            :class="[`r-${listing.rarity ?? 'none'}`, { 'is-expired': listing.endTime <= now }]"
          >
            <div class="lot">
              <span class="lot-id num">#{{ listing.id }}</span>
              <span class="rarity num" :class="`r-${listing.rarity ?? 'none'}`">
                <i class="dot" />
                {{ rarityLabel(listing.rarity) }}
              </span>
            </div>

            <h3 class="lot-name">{{ listing.name }}</h3>

            <p class="meta num">
              <span v-if="listing.subType">{{ listing.subType }}</span>
              <span v-if="listing.slot">{{ listing.slot }}</span>
              <span class="kind">{{ kindLabel(listing.kind) }}</span>
            </p>

            <div class="bonuses">
              <span v-for="bonus in listing.bonuses" :key="bonus.type" class="tag">
                <b>{{ bonus.type }}</b>
                <i class="num">{{ bonus.value }}</i>
              </span>
              <span v-if="!listing.bonuses.length" class="none">无 bonus</span>
            </div>

            <div class="ledger">
              <div class="figs">
                <div v-for="stat in COMBAT_STATS[listing.kind]" :key="stat" class="fig">
                  <span class="k num">{{ stat }}</span>
                  <span class="v num">{{ formatStat(listing.stats[stat]) }}</span>
                </div>
                <div class="fig">
                  <span class="k num">quality</span>
                  <span class="v num">{{ formatQuality(listing.quality) }}</span>
                </div>
              </div>
              <div class="price-line">
                <span class="k num">price</span>
                <span class="bids num">{{ listing.bids }} bids</span>
                <span class="v num">{{ formatPrice(listing.price) }}</span>
              </div>
            </div>

            <div class="provenance">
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
            </div>

            <footer>
              <template v-if="listing.endTime <= now">
                <span class="time num ended">{{ formatClock(listing.endTime) }} 结束</span>
                <span class="ended-tag">已结束</span>
              </template>
              <template v-else>
                <span class="time num">{{ formatTimeLeft(listing.endTime, now) }}</span>
                <button
                  type="button"
                  class="jump"
                  :title="`跳到游戏内第 ${pageById.get(listing.id)} 页`"
                  @click="jump(listing)"
                >
                  第 {{ pageById.get(listing.id) }} 页
                </button>
              </template>
            </footer>
          </article>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.variant-b {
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

/* ---------- 分栏 ---------- */

.body {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: 264px minmax(0, 1fr);
}

.rail {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow: auto;
  padding: 16px 16px 24px;
  border-right: 1px solid var(--rule);
  background: var(--ink-2);
}

.sec {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

/* 分组标题后面拉一条发丝线，代替额外的分割块 */
.sec h2 {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  color: var(--bone-3);
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: 0.04em;
}

.sec h2::after {
  content: '';
  flex: 1 1 auto;
  height: 1px;
  background: var(--rule-soft);
}

.hint {
  margin: -3px 0 1px;
  color: var(--bone-3);
  font-size: 10px;
  line-height: 1.5;
}

.bc {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px;
  border: 1px solid var(--rule-soft);
  background: var(--ink);
}

.bc-top {
  display: flex;
  align-items: center;
  gap: 4px;
}

.bc-type {
  flex: 1 1 auto;
}

.bc-range {
  display: flex;
  align-items: center;
  gap: 4px;
}

.bc-num,
.q-num {
  width: 64px;
}

.dash {
  color: var(--bone-3);
  font-size: 11px;
}

.add {
  align-self: stretch;
  color: var(--bone-3);
}

.full {
  width: 100%;
}

.q-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.quick {
  align-self: flex-start;
  padding: 0 8px;
  font-family: var(--mono);
  font-size: 9.5px;
}

.clear {
  align-self: stretch;
  color: var(--bone-3);
}

/* ---------- 列表头 ---------- */

.main {
  min-width: 0;
  overflow: auto;
  padding: 0 18px 28px;
}

.list-head {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 16px;
  height: 36px;
  border-bottom: 1px solid var(--rule-soft);
  background: var(--void);
  color: var(--bone-3);
  font-size: 10.5px;
}

.counts .num {
  color: var(--bone);
  font-size: 12px;
}

.muted {
  margin-left: 8px;
  color: var(--bone-3);
}

.sort-hint {
  margin-left: auto;
  font-size: 9.5px;
}

/* ---------- 卡片网格 ---------- */

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(302px, 1fr));
  gap: 12px;
  padding-top: 12px;
}

.card {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 12px 14px 11px 17px;
  border: 1px solid var(--rule);
  background: var(--panel);
  transition: border-color 130ms ease;
}

/* rarity 书脊：三种结构共用的识别装置 */
.card::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 2px;
  background: var(--rarity);
  opacity: 0.9;
}

.card:hover {
  border-color: var(--rule-strong);
}

.card:hover::before {
  opacity: 1;
}

.lot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.lot-id {
  font-size: 9.5px;
  color: var(--bone-3);
}

.rarity {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 9.5px;
  color: var(--rarity);
}

.rarity.r-none {
  color: var(--bone-3);
}

.lot-name {
  margin: 5px 0 2px;
  overflow: hidden;
  color: var(--bone);
  font-family: var(--serif);
  font-size: 17px;
  font-weight: 400;
  letter-spacing: 0.002em;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--bone-3);
  font-size: 9.5px;
}

.meta .kind {
  padding-left: 8px;
  border-left: 1px solid var(--rule);
}

.bonuses {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  min-height: 24px;
  margin-top: 9px;
}

.tag {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  padding: 2px 6px;
  border: 1px solid var(--rule-soft);
  background: var(--ink);
}

.tag b {
  color: var(--bone-3);
  font-family: var(--mono);
  font-size: 9.5px;
  font-weight: 400;
}

.tag i {
  color: var(--bone-2);
  font-size: 10.5px;
  font-style: normal;
}

.none {
  align-self: center;
  color: var(--bone-3);
  font-size: 10.5px;
}

/* 价格独占一行：卡片里唯一放大到 18px 的数字 */
.ledger {
  margin-top: auto;
  padding-top: 9px;
  border-top: 1px solid var(--rule-soft);
}

.figs {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 10px;
}

.fig {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.fig .k {
  color: var(--bone-3);
  font-size: 9px;
}

.fig .v {
  overflow: hidden;
  color: var(--bone-2);
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.price-line {
  display: flex;
  align-items: baseline;
  gap: 9px;
  margin-top: 9px;
  padding-top: 7px;
  border-top: 1px solid var(--rule-soft);
}

.price-line .k {
  color: var(--bone-3);
  font-size: 9px;
}

.price-line .bids {
  color: var(--bone-3);
  font-size: 9px;
}

.price-line .v {
  margin-left: auto;
  color: var(--bone);
  font-size: 18px;
  line-height: 1.1;
  white-space: nowrap;
}

.provenance {
  display: flex;
  flex-direction: column;
  gap: 1px;
  margin-top: 9px;
  padding-top: 7px;
  border-top: 1px solid var(--rule-soft);
}

.trader {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}

.role {
  flex: 0 0 42px;
  color: var(--bone-3);
  font-size: 9px;
  font-style: normal;
}

.who {
  min-width: 0;
  overflow: hidden;
  font-size: 10.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.who-none {
  color: var(--bone-3);
  text-decoration: none;
}

.card footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
}

.time {
  color: var(--bone-2);
  font-size: 10.5px;
}

.time.ended {
  color: var(--bone-3);
}

.jump {
  padding: 0;
  border-bottom: 1px solid transparent;
  color: var(--patina);
  font-family: var(--mono);
  font-size: 9.5px;
}

.jump:hover {
  border-bottom-color: var(--patina-line);
}

.ended-tag {
  padding: 1px 6px;
  border: 1px solid var(--rule);
  color: var(--bone-3);
  font-size: 9px;
}

/* 已结束：内容退后，页脚的时间与标签保留 */
.card.is-expired .lot,
.card.is-expired .lot-name,
.card.is-expired .meta,
.card.is-expired .bonuses,
.card.is-expired .ledger,
.card.is-expired .provenance {
  opacity: 0.45;
}

.card.is-expired .lot-name {
  text-decoration: line-through;
  text-decoration-color: var(--rule-strong);
}

.card.is-expired::before {
  opacity: 0.24;
}
</style>
