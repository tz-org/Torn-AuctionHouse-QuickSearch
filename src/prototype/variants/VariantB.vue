<script setup lang="ts">
// PROTOTYPE 变体 B：常驻筛选侧栏 + 卡片网格。
// 目标不是一屏塞满，而是可浏览、可扫视：一屏约 9 张卡，bonuses 与 rarity 都是卡内标签。
import { watch } from 'vue'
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
  profileUrl,
  rarityLabel,
} from '../format'
import { useFilterPanel } from '../useFilterPanel'
import { useListingPage } from '../useListingPage'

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
  <section class="variant-b">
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

    <div class="body">
      <aside class="rail">
        <section class="sec">
          <h2>名称</h2>
          <el-input v-model="nameQuery" size="small" placeholder="包含匹配，不区分大小写" clearable />
        </section>

        <section v-if="kind === 'Weapon'" class="sec">
          <h2>槽位</h2>
          <el-checkbox-group v-model="slotChoice" class="stack">
            <el-checkbox v-for="s in SLOT_OPTIONS" :key="s" :value="s">{{ s }}</el-checkbox>
          </el-checkbox-group>
        </section>

        <section class="sec">
          <h2>rarity</h2>
          <el-checkbox-group v-model="rarityChoice" class="stack">
            <el-checkbox v-for="opt in RARITY_OPTIONS" :key="opt.value" :value="opt.value">
              <span class="rarity-opt" :class="`r-${opt.value}`">
                <i class="dot" />
                {{ opt.label }}
              </span>
            </el-checkbox>
          </el-checkbox-group>
        </section>

        <section class="sec">
          <h2>bonus 条件</h2>
          <p class="hint">每行类型 + 数值区间，多行之间为 AND</p>
          <div v-for="(row, index) in bonusConditions" :key="index" class="bc">
            <div class="bc-top">
              <el-select v-model="row.type" size="small" placeholder="bonus 类型" class="bc-type">
                <el-option v-for="t in typeOptions(index)" :key="t" :label="t" :value="t" />
              </el-select>
              <button type="button" class="bc-x" title="移除这一行" @click="removeBonusCondition(index)">×</button>
            </div>
            <div class="bc-range">
              <el-input-number v-model="row.min" :controls="false" size="small" placeholder="min" class="bc-num" />
              <span class="dash">–</span>
              <el-input-number v-model="row.max" :controls="false" size="small" placeholder="max" class="bc-num" />
            </div>
          </div>
          <el-button v-if="bonusConditions.length < 2" size="small" class="add" @click="addBonusCondition">
            + 添加条件行
          </el-button>
        </section>

        <section class="sec">
          <h2>bonus 集合</h2>
          <p class="hint">命中任一即可，与上面的条件为 AND</p>
          <el-select v-model="bonusSet" multiple collapse-tags size="small" placeholder="选择一批类型" class="full">
            <el-option v-for="t in BONUS_TYPES" :key="t" :label="t" :value="t" />
          </el-select>
        </section>

        <section class="sec">
          <h2>quality</h2>
          <div class="q-row">
            <el-input-number v-model="qualityMin" :controls="false" size="small" placeholder="起" class="q-num" />
            <span class="dash">–</span>
            <el-input-number v-model="qualityMax" :controls="false" size="small" placeholder="止" class="q-num" />
          </div>
          <button type="button" class="quick" @click="applyQualityAbove100">只看 quality &gt; 100</button>
        </section>

        <el-button size="small" class="clear" @click="clearFilters">清空全部条件</el-button>
      </aside>

      <div class="main">
        <div class="list-head">
          <span class="counts">
            <b class="num">{{ live.length }}</b> 条在售
            <span class="muted">共 {{ all.length }} 条</span>
          </span>
          <label class="expired-toggle">
            <el-switch v-model="showExpired" size="small" />
            <span>显示已结束</span>
          </label>
          <span class="sort-hint">按结束时间升序</span>
        </div>

        <div class="grid">
          <article
            v-for="listing in visible"
            :key="listing.id"
            class="card"
            :class="[`r-${listing.rarity ?? 'none'}`, { 'is-expired': listing.endTime <= now }]"
          >
            <header>
              <h3>{{ listing.name }}</h3>
              <span class="rarity" :class="`r-${listing.rarity ?? 'none'}`">
                <i class="dot" />
                {{ rarityLabel(listing.rarity) }}
              </span>
            </header>

            <div class="body-block">
              <div class="meta num">
                <span>#{{ listing.id }}</span>
                <span v-if="listing.subType">{{ listing.subType }}</span>
                <span v-if="listing.slot">{{ listing.slot }}</span>
                <span class="kind">{{ kindLabel(listing.kind) }}</span>
              </div>

              <div class="bonuses">
                <span v-for="bonus in listing.bonuses" :key="bonus.type" class="tag">
                  <b>{{ bonus.type }}</b>
                  <i class="num">{{ bonus.value }}</i>
                </span>
                <span v-if="!listing.bonuses.length" class="none">无 bonus</span>
              </div>

              <div class="combat">
                <span v-for="stat in COMBAT_STATS[listing.kind]" :key="stat" class="stat">
                  <span class="k num">{{ stat }}</span>
                  <b class="v num">{{ formatStat(listing.stats[stat]) }}</b>
                </span>
              </div>

              <div class="figs">
                <div class="fig">
                  <span class="k num">quality</span>
                  <span class="v num">{{ formatQuality(listing.quality) }}</span>
                </div>
                <div class="fig">
                  <span class="k num">price</span>
                  <span class="v num">{{ formatPrice(listing.price) }}</span>
                </div>
                <div class="fig fig-bids">
                  <span class="k num">bids</span>
                  <span class="v num">{{ listing.bids }}</span>
                </div>
              </div>
            </div>

            <div class="trade">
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
            </div>

            <footer>
              <span class="time num" :class="{ ended: listing.endTime <= now }">
                <template v-if="listing.endTime <= now">{{ formatClock(listing.endTime) }} 结束</template>
                <template v-else>{{ formatTimeLeft(listing.endTime, now) }}</template>
              </span>
              <button
                v-if="listing.endTime > now"
                type="button"
                class="jump"
                :title="`跳到游戏内第 ${pageById.get(listing.id)} 页`"
                @click="jump(listing)"
              >
                第 {{ pageById.get(listing.id) }} 页
              </button>
              <span v-else class="ended-tag">已结束</span>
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

.body {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: 272px minmax(0, 1fr);
}

.rail {
  border-right: 1px solid var(--line);
  overflow: auto;
  padding: 14px 14px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  background: var(--ink-2);
}

.sec {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sec h2 {
  margin: 0;
  font-size: 11px;
  font-weight: 600;
  color: var(--bone-2);
  letter-spacing: 0.02em;
}

.hint {
  margin: -2px 0 2px;
  font-size: 10px;
  line-height: 1.45;
  color: var(--bone-3);
}

.stack {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.rarity-opt {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--rarity);
}

.rarity-opt.r-none {
  color: var(--bone-3);
}

.bc {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px;
  border: 1px solid var(--line);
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

.bc-x {
  width: 18px;
  height: 18px;
  color: var(--bone-3);
  font-size: 13px;
  line-height: 1;
}

.bc-x:hover {
  color: var(--r-red);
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

.bc-num :deep(.el-input__inner),
.q-num :deep(.el-input__inner) {
  text-align: center;
}

.dash {
  color: var(--bone-3);
  font-size: 11px;
}

.add {
  border-style: dashed;
  background: transparent;
  color: var(--bone-2);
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
  margin-top: 2px;
  width: 100%;
  height: 24px;
  padding: 0 8px;
  text-align: left;
  font-family: var(--mono);
  font-size: 10px;
  color: var(--verdigris);
  border: 1px solid var(--verdigris-line);
  background: var(--verdigris-dim);
}

.clear {
  width: 100%;
  color: var(--bone-3);
}

.clear:hover {
  color: var(--bone);
}

.main {
  min-width: 0;
  overflow: auto;
  padding: 0 16px 24px;
}

.list-head {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 14px;
  height: 34px;
  background: var(--ink);
  border-bottom: 1px solid var(--line-soft);
  font-size: 11px;
  color: var(--bone-3);
}

.counts .num {
  font-size: 12px;
  color: var(--bone);
}

.muted {
  color: var(--bone-3);
  margin-left: 8px;
}

.expired-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--bone-2);
  cursor: pointer;
}

.sort-hint {
  margin-left: auto;
  font-family: var(--mono);
  font-size: 10px;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(304px, 1fr));
  gap: 10px;
  padding-top: 12px;
}

.card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 182px;
  padding: 11px 13px 9px 16px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 2px;
  transition: border-color 120ms ease;
}

.card::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  background: var(--rarity);
  opacity: 0.9;
}

.card:hover {
  border-color: #3a3227;
}

.card header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.card h3 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  letter-spacing: -0.005em;
  color: var(--bone);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rarity {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
  font-family: var(--mono);
  font-size: 10px;
  color: var(--rarity);
}

.rarity.r-none {
  color: var(--bone-3);
}

.body-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 4px;
  flex: 1 1 auto;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  font-size: 10px;
  color: var(--bone-3);
}

.meta .kind {
  color: var(--bone-3);
  border-left: 1px solid var(--line);
  padding-left: 10px;
}

.bonuses {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  min-height: 22px;
}

.tag {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  padding: 2px 6px;
  border: 1px solid var(--line);
  background: var(--ink-3);
}

.tag b {
  font-family: var(--mono);
  font-size: 10.5px;
  font-weight: 500;
  color: var(--bone-2);
}

.tag i {
  font-size: 11px;
  font-style: normal;
  color: var(--bone);
}

.none {
  font-size: 11px;
  color: var(--bone-3);
  align-self: center;
}

.combat {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 18px;
}

.stat {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
}

.stat .k {
  font-size: 9.5px;
  color: #8a8070;
}

.stat .v {
  font-size: 13px;
  font-weight: 600;
  color: var(--bone);
}

.trade {
  display: flex;
  flex-direction: column;
  gap: 1px;
  margin-top: 8px;
  padding-top: 7px;
  border-top: 1px solid var(--line-soft);
}

.trader {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}

.role {
  flex: 0 0 40px;
  font-style: normal;
  font-size: 9.5px;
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

.card.is-expired .trade {
  opacity: 0.5;
}

.figs {
  display: grid;
  grid-template-columns: minmax(70px, auto) minmax(0, 1fr) auto;
  gap: 12px;
  padding-top: 8px;
  border-top: 1px solid var(--line-soft);
}

.fig {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.fig-bids {
  text-align: right;
}

.fig .k {
  font-size: 9.5px;
  color: #8a8070;
}

.fig .v {
  font-size: 13px;
  color: var(--bone);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fig-bids .v {
  color: var(--bone-2);
}

.card footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
}

.time {
  font-size: 11px;
  color: var(--bone-2);
}

.time.ended {
  color: var(--bone-3);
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

.ended-tag {
  font-size: 10px;
  color: var(--bone-3);
  border: 1px solid var(--line);
  padding: 1px 6px;
}

.card.is-expired header,
.card.is-expired .body-block {
  opacity: 0.5;
}

.card.is-expired::before {
  opacity: 0.25;
}
</style>
