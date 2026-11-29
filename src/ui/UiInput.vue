<script setup lang="ts">
// 文本输入：去掉浏览器默认外观，尺寸跟着外层容器走。
import { ref } from 'vue'

withDefaults(
  defineProps<{
    modelValue: string
    placeholder?: string
    clearable?: boolean
    ariaLabel?: string
  }>(),
  { placeholder: '', clearable: false, ariaLabel: '输入' },
)

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const input = ref<HTMLInputElement>()

function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}

function clear() {
  emit('update:modelValue', '')
  input.value?.focus()
}
</script>

<template>
  <span class="ui-input">
    <input
      ref="input"
      :value="modelValue"
      :placeholder="placeholder"
      :aria-label="ariaLabel"
      type="text"
      spellcheck="false"
      autocomplete="off"
      @input="onInput"
    />
    <button v-if="clearable && modelValue" type="button" class="ui-input-clear" aria-label="清空" @click="clear">
      ×
    </button>
  </span>
</template>
