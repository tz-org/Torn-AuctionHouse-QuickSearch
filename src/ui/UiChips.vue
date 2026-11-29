<script setup lang="ts" generic="T extends string">
// 多选 chips：值域由调用方给，组件只负责切换与高亮。
interface ChipOption {
  value: T
  label: string
  /** 可选的 rarity 圆点类名（r-yellow / r-orange / r-red / r-none）。 */
  dot?: string
}

const props = defineProps<{
  modelValue: T[]
  options: ChipOption[]
  ariaLabel?: string
}>()

const emit = defineEmits<{ 'update:modelValue': [value: T[]] }>()

function toggle(value: T) {
  const next = props.modelValue.includes(value)
    ? props.modelValue.filter((item) => item !== value)
    : [...props.modelValue, value]
  emit('update:modelValue', next)
}
</script>

<template>
  <div class="ui-chips" role="group" :aria-label="ariaLabel">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      class="ui-chip"
      :class="{ 'is-on': modelValue.includes(option.value) }"
      :aria-pressed="modelValue.includes(option.value)"
      @click="toggle(option.value)"
    >
      <i v-if="option.dot" class="dot" :class="option.dot" />
      {{ option.label }}
    </button>
  </div>
</template>
