<script setup lang="ts">
// 筛选面板骨架：条件容器 + 多选控件 + 清空/重建入口。
// 维度：名称、槽位、rarity、quality、bonus 条件与 bonus 集合。
import { computed } from 'vue'
import { bonusTypeOptions, emptyBonusCondition, MAX_BONUS_CONDITIONS, setBonusConditionType } from '../domain/bonusConditions'
import {
  SLOT_CATEGORIES,
  type BonusCondition,
  type FilterCriteria,
  type Kind,
  type Rarity,
  type RarityFilter,
  type SlotCategory,
} from '../domain/types'
import UiChips from '../ui/UiChips.vue'
import UiMultiSelect from '../ui/UiMultiSelect.vue'
import UiNumber from '../ui/UiNumber.vue'
import UiSelect from '../ui/UiSelect.vue'

const props = defineProps<{
  /** 当前页面类别：护甲没有槽位概念，也不暴露只为槽位服务的目录入口。 */
  kind: Kind
  modelValue: FilterCriteria
  /** 候选名称来自当前快照，去重排序后传入。 */
  nameOptions: string[]
  /** 候选 bonus 类型来自当前快照（按页面分池），去重排序后传入。 */
  bonusTypes: string[]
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
const SLOT_OPTIONS: Array<{ value: SlotCategory; label: string }> = SLOT_CATEGORIES.filter(
  (slot) => slot !== 'Temporary',
).map((slot) => ({ value: slot, label: slot }))

/** 护甲按 kind 隐藏槽位与目录相关入口：它们的唯一用途是武器槽位归属。 */
const showsSlotControls = computed(() => props.kind === 'Weapon')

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

const bonusSet = computed({
  get: () => props.modelValue.bonusSet,
  set: (value: string[]) => emit('update:modelValue', { ...props.modelValue, bonusSet: value }),
})

const bonusConditions = computed(() => props.modelValue.bonusConditions)

function setBonusConditions(next: BonusCondition[]) {
  emit('update:modelValue', { ...props.modelValue, bonusConditions: next })
}

/** 每行的类型选项排除另一行已选值（同一物品两条 bonus 类型必然不同）。 */
function typesForRow(index: number) {
  return bonusTypeOptions(bonusConditions.value, index, props.bonusTypes)
}

function addBonusCondition() {
  if (bonusConditions.value.length >= MAX_BONUS_CONDITIONS) return
  setBonusConditions([...bonusConditions.value, emptyBonusCondition()])
}

function removeBonusCondition(index: number) {
  setBonusConditions(bonusConditions.value.filter((_, position) => position !== index))
}

function onTypeChange(index: number, type: string) {
  setBonusConditions(setBonusConditionType(bonusConditions.value, index, type))
}

/** UiNumber 用 undefined 表示空；草稿层归一为 null（null 端无界）。 */
function onRangeChange(index: number, side: 'min' | 'max', value: number | undefined) {
  setBonusConditions(
    bonusConditions.value.map((condition, position) =>
      position === index ? { ...condition, [side]: value ?? null } : condition,
    ),
  )
}

/** 空 type 的行是「刚点上还没选」的中间态，不算作已生效的条件。 */
const activeCount = computed(
  () =>
    names.value.length +
    slots.value.length +
    rarities.value.length +
    (props.modelValue.qualityMin !== null ? 1 : 0) +
    (props.modelValue.qualityMax !== null ? 1 : 0) +
    bonusConditions.value.filter((condition) => condition.type).length +
    bonusSet.value.length,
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

    <div v-if="showsSlotControls" class="field">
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

    <div class="field field-bonus">
      <span class="label">bonus 条件</span>
      <div class="bonus-rows">
        <div v-for="(condition, index) in bonusConditions" :key="index" class="bonus-row">
          <div class="bonus-type">
            <UiSelect
              :model-value="condition.type"
              :options="typesForRow(index)"
              placeholder="类型"
              searchable
              :aria-label="`第 ${index + 1} 行 bonus 条件的类型`"
              @update:model-value="onTypeChange(index, $event)"
            />
          </div>
          <div class="bonus-range">
            <UiNumber
              :model-value="condition.min ?? undefined"
              placeholder="min"
              :aria-label="`第 ${index + 1} 行 bonus 条件的数值下限`"
              @update:model-value="onRangeChange(index, 'min', $event)"
            />
          </div>
          <span class="range-sep" aria-hidden="true">–</span>
          <div class="bonus-range">
            <UiNumber
              :model-value="condition.max ?? undefined"
              placeholder="max"
              :aria-label="`第 ${index + 1} 行 bonus 条件的数值上限`"
              @update:model-value="onRangeChange(index, 'max', $event)"
            />
          </div>
          <button
            type="button"
            class="icon-btn"
            :aria-label="`移除第 ${index + 1} 行 bonus 条件`"
            title="移除这行条件"
            @click="removeBonusCondition(index)"
          >
            ×
          </button>
        </div>

        <button
          v-if="bonusConditions.length < MAX_BONUS_CONDITIONS"
          type="button"
          class="btn btn-dashed add-bonus"
          @click="addBonusCondition"
        >
          + bonus 条件
        </button>
      </div>
    </div>

    <div class="field">
      <span class="label">bonus 集合</span>
      <div class="bonus-set">
        <UiMultiSelect
          v-model="bonusSet"
          :options="bonusTypes"
          placeholder="bonus 集合"
          aria-label="按 bonus 集合筛选，命中任一即通过"
        />
      </div>
    </div>

    <div class="actions">
      <button type="button" class="btn btn-quiet" :disabled="activeCount === 0" @click="emit('clear')">
        清空
      </button>
      <button
        v-if="showsSlotControls"
        type="button"
        class="btn btn-quiet"
        :disabled="rebuilding"
        title="重新拉取整份物品目录并覆盖本地缓存"
        @click="emit('rebuild')"
      >
        {{ rebuilding ? '重建中…' : '重建目录' }}
      </button>
    </div>

    <p v-if="catalogError && showsSlotControls" class="error" role="alert">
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

/* bonus 条件是多行结构，标签与整块顶部对齐，避免多行时标签浮在正中。 */
.field-bonus {
  align-items: flex-start;
}

.field-bonus > .label {
  padding-top: 7px;
}

.bonus-rows {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.bonus-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.bonus-type {
  width: 150px;
}

.bonus-range {
  width: 62px;
}

/* 控件自身是 inline-flex，由外层定宽后要铺满，否则会缩到内容宽度。 */
.bonus-type :deep(.ui-select),
.bonus-set :deep(.ui-select),
.bonus-range :deep(.ui-number) {
  width: 100%;
}

.range-sep {
  color: var(--text-3);
  font-size: 11.5px;
}

.quality-quick {
  padding: 0 7px;
  font-size: 11.5px;
  color: var(--accent-strong);
}

.add-bonus {
  height: 26px;
  padding: 0 9px;
  font-size: 12px;
}

.bonus-set {
  width: 180px;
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
