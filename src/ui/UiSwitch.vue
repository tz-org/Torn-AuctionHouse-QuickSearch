<script setup lang="ts">
// 开关：button + role="switch"，键盘可达，状态靠 aria-checked 驱动样式。
defineProps<{
  modelValue: boolean
  label?: string
}>()

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
</script>

<template>
  <button
    type="button"
    class="ui-switch"
    role="switch"
    :aria-checked="modelValue"
    :aria-label="label"
    @click="emit('update:modelValue', !modelValue)"
  >
    <span class="track" aria-hidden="true"><span class="thumb" /></span>
    <span v-if="label">{{ label }}</span>
  </button>
</template>
