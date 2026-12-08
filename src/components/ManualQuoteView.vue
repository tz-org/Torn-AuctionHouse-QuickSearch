<script setup lang="ts">
// 手动试算：手工给一个武器的型号、damage、accuracy 与 0–2 条 bonuses，用同一套模型算参考价与 TTK。
// 不依赖快照、不依赖 API key —— 无 key 时这是唯一可用的功能面。
import { computed, ref } from 'vue'
import type { ValuationModelError } from '../api/valuationModel'
import {
  formatPrice,
  formatReferenceRange,
  formatStandardTtk,
  formatTtkReduction,
  formatValuationWarning,
  MODEL_BASELINE_CAVEAT,
  STANDARD_TTK_CALIBER,
} from '../domain/format'
import {
  MANUAL_QUOTE_MAX_BONUSES,
  listBonusNames,
  listModelNames,
  valuateManualQuote,
  type ManualQuoteInput,
} from '../domain/manualQuote'
import type { ValuationModel } from '../domain/valuation'
import type { ValuationModelStatus } from '../state/useValuationModel'
import UiNumber from '../ui/UiNumber.vue'
import UiSelect from '../ui/UiSelect.vue'

const props = defineProps<{
  model: ValuationModel | null
  status: ValuationModelStatus
  error: ValuationModelError | null
}>()

const emit = defineEmits<{ close: []; retry: [] }>()

const name = ref('')
const damage = ref<number | undefined>(undefined)
const accuracy = ref<number | undefined>(undefined)
/** id 只用于列表渲染：删中间一行时不能靠下标当 key，否则输入框会串数据。 */
const bonuses = ref<Array<{ id: number; type: string; value: number | undefined }>>([])
let nextBonusId = 1

const modelNames = computed(() => (props.model ? listModelNames(props.model) : []))
const bonusNames = computed(() => (props.model ? listBonusNames(props.model) : []))

/** 两条 bonus 类型必然不同（游戏规则），所以每行只列出别的行没占用的类型。 */
function optionsFor(index: number): string[] {
  const taken = new Set(bonuses.value.filter((_, i) => i !== index).map((row) => row.type))
  return bonusNames.value.filter((option) => !taken.has(option))
}

function addBonus() {
  if (bonuses.value.length >= MANUAL_QUOTE_MAX_BONUSES) return
  bonuses.value = [...bonuses.value, { id: nextBonusId++, type: '', value: undefined }]
}

function removeBonus(index: number) {
  bonuses.value = bonuses.value.filter((_, i) => i !== index)
}

const input = computed<ManualQuoteInput>(() => ({
  name: name.value,
  damage: damage.value ?? null,
  accuracy: accuracy.value ?? null,
  // 空数值按 0 传入：它 < 1，会落进「待输入」而不是被当成有效 bonus 去算。
  bonuses: bonuses.value.map((row) => ({ type: row.type, value: row.value ?? 0 })),
}))

const result = computed(() => (props.model ? valuateManualQuote(input.value, props.model) : null))

const hint = computed(() => {
  if (!result.value) return '模型尚未就绪。'
  switch (result.value.status) {
    case 'incomplete':
      return `待输入：${
        {
          name: '请先选择武器型号。',
          damage: 'damage 需要填一个大于 0 的数。',
          accuracy: 'accuracy 需要填一个大于 0 的数。',
          bonus: 'bonus 行还差类型或数值（数值至少为 1）。',
        }[result.value.field]
      }`
    case 'unsupported':
      return result.value.field === 'name' ? '模型未收录这个型号。' : '模型未收录这个 bonus 类型。'
    case 'invalid':
      return result.value.reason === 'too-many-bonuses'
        ? 'bonus 最多 2 条。'
        : '两条 bonus 类型不能相同。'
    default:
      return null
  }
})

const warning = computed(() =>
  result.value?.status === 'ok' ? formatValuationWarning(result.value.valuation.warnings) : null,
)
</script>

<template>
  <section class="quote">
    <header class="head">
      <div>
        <h1>手动试算</h1>
        <p class="lead">
          给一件装备填入型号与面板值，用与列表<strong>同一套</strong>定价模型算参考价与标准口径 TTK。它不对应任何真实挂单，也不需要 API key。
        </p>
      </div>
      <button type="button" class="btn btn-quiet" @click="emit('close')">返回</button>
    </header>

    <p v-if="status === 'idle' || status === 'loading'" class="state">模型加载中…</p>

    <div v-else-if="status === 'error'" class="state is-error" role="alert">
      <span>{{ error?.message ?? '估值模型加载失败' }}，手动试算暂时不可用。</span>
      <button type="button" class="btn" @click="emit('retry')">重新加载</button>
    </div>

    <template v-else>
      <div class="card">
        <div class="field">
          <span class="label">武器型号</span>
          <UiSelect
            v-model="name"
            :options="modelNames"
            placeholder="选择一件武器"
            searchable
            aria-label="武器型号"
          />
          <span class="note">型号决定白板基准与系数；名称必须与模型一致，所以只能选。</span>
        </div>

        <div class="pair">
          <label class="field">
            <span class="label">damage</span>
            <UiNumber v-model="damage" placeholder="例如 40.81" aria-label="damage" />
          </label>
          <label class="field">
            <span class="label">accuracy</span>
            <UiNumber v-model="accuracy" placeholder="例如 55.78" aria-label="accuracy" />
          </label>
        </div>

        <div class="field">
          <span class="label">bonuses</span>
          <div v-for="(row, index) in bonuses" :key="row.id" class="bonus-row">
            <UiSelect
              v-model="row.type"
              :options="optionsFor(index)"
              placeholder="bonus 类型"
              searchable
              aria-label="bonus 类型"
            />
            <UiNumber v-model="row.value" placeholder="数值" aria-label="bonus 数值" />
            <button type="button" class="btn btn-quiet" @click="removeBonus(index)">移除</button>
          </div>
          <button
            type="button"
            class="btn btn-dashed"
            :disabled="bonuses.length >= MANUAL_QUOTE_MAX_BONUSES"
            @click="addBonus"
          >
            + 添加 bonus
          </button>
          <span class="note">0 条即白板：降幅的分母就是这份输入本身。</span>
        </div>
      </div>

      <div v-if="result?.status === 'ok'" class="result">
        <div class="figure">
          <span class="figure-label">参考价</span>
          <span class="figure-value num">{{ formatPrice(Math.round(result.valuation.median)) }}</span>
          <span class="figure-sub num">
            {{ formatReferenceRange(result.valuation.p25, result.valuation.p75) }}
          </span>
          <span class="figure-note">模型基线 {{ model?.baselineDate }}，{{ MODEL_BASELINE_CAVEAT }}</span>
        </div>

        <div class="figure">
          <span class="figure-label">TTK</span>
          <span class="figure-value num">{{ formatStandardTtk(result.valuation.ttk) }}</span>
          <span class="figure-sub num">本型号白板 {{ formatStandardTtk(result.valuation.ttkWhiteboard) }}</span>
          <span class="figure-note">较白板 {{ formatTtkReduction(result.valuation.ttkReductionPct) }}</span>
        </div>

        <p class="caliber">
          {{ STANDARD_TTK_CALIBER }}它跨物品可比，但不是任何具体玩家的实际回合数。
        </p>

        <p v-if="warning" class="warn" role="note">⚠ {{ warning }}</p>
      </div>

      <p v-else class="state">{{ hint }}</p>
    </template>
  </section>
</template>

<style scoped>
.quote {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 24px 18px 32px;
  overflow: auto;
}

.head {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
}

.head h1 {
  margin: 0 0 6px;
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.lead {
  margin: 0;
  max-width: 60ch;
  color: var(--text-2);
  font-size: 13px;
  line-height: 1.6;
}

.head .btn {
  margin-left: auto;
  flex: 0 0 auto;
}

.card {
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
  display: grid;
  gap: 18px;
  padding: 22px 24px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
}

.field {
  display: grid;
  gap: 6px;
}

.label {
  font-size: 12px;
  color: var(--text-3);
}

.note {
  color: var(--text-3);
  font-size: 11.5px;
}

.pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.bonus-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 110px auto;
  gap: 8px;
  align-items: center;
}

.card :deep(.ui-input),
.card :deep(.ui-number),
.card :deep(.ui-select-trigger) {
  height: 32px;
}

.result {
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  padding: 18px 20px;
  border: 1px solid var(--accent-line);
  border-radius: 12px;
  background: var(--surface);
}

.figure {
  display: grid;
  gap: 3px;
}

.figure-label {
  color: var(--text-3);
  font-size: 11.5px;
}

.figure-value {
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.figure-sub {
  color: var(--text-2);
  font-size: 12.5px;
}

.figure-note {
  color: var(--text-3);
  font-size: 11.5px;
}

.caliber {
  grid-column: 1 / -1;
  margin: 2px 0 0;
  padding-top: 12px;
  border-top: 1px solid var(--line-soft);
  color: var(--text-3);
  font-size: 11.5px;
  line-height: 1.6;
}

.warn {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}

.state {
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
  padding: 14px 16px;
  border: 1px solid var(--line-soft);
  border-radius: 9px;
  background: var(--surface-2);
  color: var(--text-2);
  font-size: 12.5px;
}

.state.is-error {
  display: flex;
  align-items: center;
  gap: 12px;
}

.state.is-error .btn {
  margin-left: auto;
}
</style>
