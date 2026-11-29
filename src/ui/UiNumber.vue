<script setup lang="ts">
// 数值输入：允许 "1." 这类中间态，只在能解析出有限数时向外抛值。
import { ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    modelValue: number | undefined
    placeholder?: string
    ariaLabel?: string
  }>(),
  { placeholder: '', ariaLabel: '数值' },
)

const emit = defineEmits<{ 'update:modelValue': [value: number | undefined] }>()
const text = ref(props.modelValue === undefined ? '' : String(props.modelValue))

watch(
  () => props.modelValue,
  (value) => {
    const next = value === undefined ? '' : String(value)
    if (next === text.value) return
    // 外部值与当前文本等价时保留文本，别把用户正在输入的 "1." 抹掉。
    if (value !== undefined && Number(text.value) === value) return
    text.value = next
  },
)

function onInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value.replace(/[^\d.-]/g, '')
  text.value = raw
  const value = Number(raw)
  emit('update:modelValue', raw === '' || !Number.isFinite(value) ? undefined : value)
}

function onBlur() {
  if (text.value === '') {
    emit('update:modelValue', undefined)
    return
  }
  const value = Number(text.value)
  if (!Number.isFinite(value)) {
    text.value = ''
    emit('update:modelValue', undefined)
  }
}
</script>

<template>
  <span class="ui-number">
    <input
      :value="text"
      :placeholder="placeholder"
      :aria-label="ariaLabel"
      type="text"
      inputmode="decimal"
      spellcheck="false"
      autocomplete="off"
      @input="onInput"
      @blur="onBlur"
    />
  </span>
</template>
