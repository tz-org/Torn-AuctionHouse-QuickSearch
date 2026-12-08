<script setup lang="ts">
// 生产外壳：唯一的数据源（key / 快照 / 目录 / 时钟）+ 武器 / 护甲 tab。
// 两个页面共享同一份快照，切 tab 不触发任何网络请求；筛选状态按 kind 各自保留。
import { computed, ref, watch } from 'vue'
import { createApiClient } from './api/client'
import { API_ERROR_MESSAGES } from './api/errors'
import { formatSnapshotAge, formatTimeOfDay } from './domain/format'
import { isExpired } from './domain/jump'
import type { Kind } from './domain/types'
import { useApiKey } from './state/useApiKey'
import { useCatalog } from './state/useCatalog'
import { useFilterStates } from './state/useFilterStates'
import { useNow } from './state/useNow'
import { useSnapshot } from './state/useSnapshot'
import { useValuationModel } from './state/useValuationModel'
import { toast } from './ui/toast'
import KeyGate from './components/KeyGate.vue'
import ManualQuoteView from './components/ManualQuoteView.vue'
import ListingPage from './pages/ListingPage.vue'
import UiToaster from './ui/UiToaster.vue'

const client = createApiClient()
const now = useNow()
const { key, error: keyError, validating, save, clear } = useApiKey({ validator: client })
const { snapshot, error, notice, loaded, page, loading, load } = useSnapshot(client)
const {
  catalog,
  ready: catalogReady,
  complete: catalogComplete,
  missingCount: catalogMissing,
  loading: catalogLoading,
  error: catalogError,
  ensure: ensureCatalog,
  rebuild: rebuildCatalog,
} = useCatalog({ source: client })
const {
  model: valuationModel,
  status: valuationStatus,
  error: valuationError,
  load: loadValuationModel,
  retry: retryValuationModel,
} = useValuationModel()

const activeKind = ref<Kind>('Weapon')
const { criteria, showExpired } = useFilterStates(activeKind)

/** 手动试算是一整块视图，不是浮层：无 key 时由 KeyGate 的入口进入，有 key 时由顶栏按钮进入。 */
const quoteOpen = ref(false)

function openQuote() {
  quoteOpen.value = true
  // 首次打开才拉模型；现有 load 幂等，已就绪或加载中都不会重复请求。
  void loadValuationModel()
}

function closeQuote() {
  quoteOpen.value = false
}

/** tab 上的「未结束条目数」：只按类别计数，不受筛选与「显示已结束」影响。 */
const liveCounts = computed<Record<Kind, number>>(() => {
  const counts: Record<Kind, number> = { Weapon: 0, Armor: 0 }
  for (const listing of snapshot.value?.listings ?? []) {
    if (!isExpired(listing, now.value)) counts[listing.kind] += 1
  }
  return counts
})

watch(
  key,
  (value) => {
    if (value) void load(value)
  },
  { immediate: true },
)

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

// 快照到达后后台异步加载估值模型，不阻塞列表首屏渲染。
watch(
  () => snapshot.value,
  (snap) => {
    if (snap) void loadValuationModel()
  },
  { immediate: true },
)

async function onSubmit(raw: string) {
  await save(raw)
}

/** 重试与刷新同义：全量重拉并比较 timestamp。 */
function reload() {
  if (!key.value) return
  void load(key.value)
}

async function onRebuildCatalog() {
  if (!key.value) return
  await rebuildCatalog(key.value)
  toast(catalogError.value ? API_ERROR_MESSAGES[catalogError.value.kind] : '物品目录已重建')
}
</script>

<template>
  <div class="shell">
    <ManualQuoteView
      v-if="quoteOpen"
      :model="valuationModel"
      :status="valuationStatus"
      :error="valuationError"
      @close="closeQuote"
      @retry="retryValuationModel"
    />

    <KeyGate
      v-else-if="!key"
      :error="keyError"
      :validating="validating"
      @submit="onSubmit"
      @quote="openQuote"
    />

    <main v-else class="app">
      <div class="bar">
        <div class="kinds" role="tablist" aria-label="装备分类">
          <button
            type="button"
            class="kind"
            :class="{ 'is-active': activeKind === 'Weapon' }"
            role="tab"
            :aria-selected="activeKind === 'Weapon'"
            @click="activeKind = 'Weapon'"
          >
            武器 <b v-if="snapshot" class="tab-count num">{{ liveCounts.Weapon }}</b>
          </button>
          <button
            type="button"
            class="kind"
            :class="{ 'is-active': activeKind === 'Armor' }"
            role="tab"
            :aria-selected="activeKind === 'Armor'"
            @click="activeKind = 'Armor'"
          >
            护甲 <b v-if="snapshot" class="tab-count num">{{ liveCounts.Armor }}</b>
          </button>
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

          <button type="button" class="btn btn-quiet" @click="openQuote">试算</button>
          <button type="button" class="btn btn-quiet" :disabled="loading" @click="reload">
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
        <button type="button" class="btn" :disabled="loading" @click="reload">重试</button>
        <button
          v-if="error.kind === 'invalid-key' || error.kind === 'insufficient-permission'"
          type="button"
          class="btn btn-quiet"
          @click="clear"
        >
          重新输入 key
        </button>
      </div>

      <!-- 首次加载与刷新都要能看到进度：前者没有旧快照，旧条件是 loading && snapshot，会静默。 -->
      <div v-if="loading" class="progress">
        已加载 <b class="num">{{ loaded }}</b> 条 · 第 <b class="num">{{ Math.max(page, 1) }}</b> 页
      </div>

      <ListingPage
        :kind="activeKind"
        :snapshot="snapshot"
        :loading="loading"
        :error="error"
        :catalog="catalog"
        :catalog-ready="catalogReady"
        :catalog-complete="catalogComplete"
        :catalog-missing="catalogMissing"
        :catalog-loading="catalogLoading"
        :catalog-error="catalogError"
        :valuation-model="valuationModel"
        :valuation-status="valuationStatus"
        v-model:criteria="criteria"
        v-model:show-expired="showExpired"
        :now="now"
        @rebuild="onRebuildCatalog"
      />
    </main>

    <UiToaster />
  </div>
</template>

<style scoped>
.shell {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.app {
  flex: 1 1 auto;
  min-height: 0;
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
  gap: 6px;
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

.tab-count {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-3);
}

.kind.is-active .tab-count {
  color: var(--text-2);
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
</style>
