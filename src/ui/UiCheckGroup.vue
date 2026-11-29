<script setup lang="ts" generic="T extends string">
// 复选组：外观由 controls.css 统一，这里只处理「数组里有没有这一项」。
interface CheckOption {
  value: T
  label: string
  /** 圆点类名，给 rarity 用。 */
  dot?: string
  /** 文字色调类名，给 rarity 用（r-yellow 等会改写 --rarity）。 */
  tone?: string
}

const props = defineProps<{
  modelValue: T[]
  options: CheckOption[]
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
  <div class="ui-check-group">
    <label v-for="option in options" :key="option.value" class="ui-check">
      <input type="checkbox" :checked="modelValue.includes(option.value)" @change="toggle(option.value)" />
      <span class="box" aria-hidden="true">
        <svg width="9" height="9" viewBox="0 0 9 9" fill="none">
          <path d="M1.4 4.7 3.5 6.8 7.6 1.9" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" />
        </svg>
      </span>
      <span class="txt" :class="option.tone">
        <i v-if="option.dot" class="dot" :class="option.dot" />
        {{ option.label }}
      </span>
    </label>
  </div>
</template>

<style scoped>
.ui-check-group {
  display: flex;
  flex-direction: column;
}
</style>
