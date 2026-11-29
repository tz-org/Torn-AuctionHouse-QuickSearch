<script setup lang="ts">
// 筛选面板骨架：条件容器 + 多选控件 + 清空/重建入口。
// 后续维度（rarity / bonus / quality）往这里加，本 ticket 只有名称与槽位。
import { computed } from 'vue'
import type { FilterCriteria, Rarity, RarityFilter, SlotCategory } from '../domain/types'
import UiChips from '../ui/UiChips.vue'
import UiMultiSelect from '../ui/UiMultiSelect.vue'
import UiNumber from '../ui/UiNumber.vue'

const props = defineProps<{
  modelValue: FilterCriteria
  /** 候选名称来自当前快照，去重排序后传入。 */
  nameOptions: string[]
  /** 槽位不可用的原因；null 表示可用。 */
  slotHint: string | null
  rebuilding: boolean
  catalogError: string | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: FilterCriteria]
  clear: []
  rebuild: []
}>()

/** Temporary 留在数据模型里，但默认不出现在 UI。 */
const SLOT_OPTIONS: Array<{ value: SlotCategory; label: string }> = [
  { value: 'Primary', label: 'Primary' },
  { value: 'Secondary', label: 'Secondary' },
  { value: 'Melee', label: 'Melee' },
]

/** 领域层的 null（没有 bonus）在 UI 里用 'none' 表示，值域见 RarityFilter。 */
const RARITY_OPTIONS: Array<{ value: RarityFilter; label: string; dot: string }> = [
  { value: 'yellow', label: 'yellow', dot: 'r-yellow' },
  { value: 'orange', label: 'orange', dot: 'r-orange' },
  { value: 'red', label: 'red', dot: 'r-red' },
  { value: 'none', label: '无', dot: 'r-none' },
]

const names = computed({
  get: () => props.modelValue.names,
  set: (value: string[]) => emit('update:modelValue', { ...props.modelValue, names: value }),
})

const slots = computed({
  get: () => props.modelValue.slots,
  set: (value: SlotCategory[]) => emit('update:modelValue', { ...props.modelValue, slots: value }),
})

/** UI 的 'none' ↔ 领域的 null，字符串 'none' 绝不进入 FilterCriteria。 */
const rarities = computed<RarityFilter[]>({
  get: () => props.modelValue.rarities.map((rarity) => rarity ?? 'none'),
  set: (value) =>
    emit('update:modelValue', {
      ...props.modelValue,
      rarities: value.map((rarity): Rarity => (rarity === 'none' ? null : rarity)),
    }),
})

/** UiNumber 用 undefined 表示空；criteria 的契约是 null，在此归一。 */
const qualityMin = computed<number | undefined>({
  get: () => props.modelValue.qualityMin ?? undefined,
  set: (value) => emit('update:modelValue', { ...props.modelValue, qualityMin: value ?? null }),
})

const qualityMax = computed<number | undefined>({
  get: () => props.modelValue.qualityMax ?? undefined,
  set: (value) => emit('update:modelValue', { ...props.modelValue, qualityMax: value ?? null }),
})

/** 「quality > 100」：下限取 100.01，恰好 100 的条目不能被错误纳入。 */
function onlyAbove100() {
  emit('update:modelValue', { ...props.modelValue, qualityMin: 100.01, qualityMax: null })
}

const activeCount = computed(
  () =>
    names.value.length +
    slots.value.length +
    rarities.value.length +
    (props.modelValue.qualityMin !== null ? 1 : 0) +
    (props.modelValue.qualityMax !== null ? 1 : 0),
)
</script>

<template>
  <div class="filter-panel" role="group" aria-label="筛选条件">
    <div class="field">
      <span class="label">名称</span>
      <div class="name-select">
        <UiMultiSelect
          v-model="names"
          :options="nameOptions"
          placeholder="全部名称"
          aria-label="按名称筛选"
        />
      </div>
    </div>

    <div class="field">
      <span class="label">槽位</span>
      <UiChips
        v-model="slots"
        :options="SLOT_OPTIONS"
        :disabled="slotHint !== null"
        aria-label="按槽位筛选"
      />
      <span v-if="slotHint" class="hint" role="status">{{ slotHint }}</span>
    </div>

    <div class="field">
      <span class="label">rarity</span>
      <UiChips v-model="rarities" :options="RARITY_OPTIONS" aria-label="按 rarity 筛选" />
    </div>

    <div class="field">
      <span class="label">quality</span>
      <UiNumber v-model="qualityMin" class="quality-input" placeholder="起" aria-label="quality 下限" />
      <span class="range-sep">–</span>
      <UiNumber v-model="qualityMax" class="quality-input" placeholder="止" aria-label="quality 上限" />
      <button
        type="button"
        class="btn btn-quiet quality-quick"
        title="把下限设为 100.01、上限清空，只保留 quality 超过 100 的条目"
        @click="onlyAbove100"
      >
        &gt; 100
      </button>
    </div>

    <div class="actions">
      <button type="button" class="btn btn-quiet" :disabled="activeCount === 0" @click="emit('clear')">
        清空
      </button>
      <button
        type="button"
        class="btn btn-quiet"
        :disabled="rebuilding"
        title="重新拉取整份物品目录并覆盖本地缓存"
        @click="emit('rebuild')"
      >
        {{ rebuilding ? '重建中…' : '重建目录' }}
      </button>
    </div>

    <p v-if="catalogError" class="error" role="alert">
      物品目录加载失败（{{ catalogError }}），点「重建目录」重试。
    </p>
  </div>
</template>

<style scoped>
.filter-panel {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 18px;
  padding: 9px 12px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--surface);
}

.field {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.label {
  flex: 0 0 auto;
  font-size: 12px;
  color: var(--text-3);
}

.name-select {
  width: 220px;
}

.quality-input {
  flex: 0 0 76px;
  width: 76px;
}

.range-sep {
  color: var(--text-3);
  font-size: 12px;
}

.quality-quick {
  padding: 0 7px;
  font-size: 11.5px;
  color: var(--accent-strong);
}

.hint {
  font-size: 11.5px;
  color: var(--text-3);
}

.actions {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
}

.error {
  flex: 1 1 100%;
  margin: 0;
  font-size: 12px;
  color: var(--bad);
}
</style>
