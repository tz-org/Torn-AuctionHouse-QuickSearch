<script setup lang="ts">
// 单选下拉：支持搜索、方向键、Esc 关闭；弹层固定定位，避免被滚动容器裁掉。
import { computed, nextTick, ref, watch } from 'vue'
import { useAnchoredPanel } from './useAnchoredPanel'

const props = withDefaults(
  defineProps<{
    modelValue: string
    options: string[]
    placeholder?: string
    searchable?: boolean
    ariaLabel?: string
  }>(),
  { placeholder: '请选择', searchable: false, ariaLabel: '选择一项' },
)

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const anchor = ref<HTMLDivElement>()
const panel = ref<HTMLDivElement>()
const list = ref<HTMLDivElement>()
const searchInput = ref<HTMLInputElement>()
const query = ref('')
const active = ref(0)
const { open, pos, place, close } = useAnchoredPanel(anchor, panel)

const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return keyword ? props.options.filter((option) => option.toLowerCase().includes(keyword)) : props.options
})

watch(open, async (isOpen) => {
  if (!isOpen) return
  query.value = ''
  active.value = Math.max(0, props.options.indexOf(props.modelValue))
  place()
  await nextTick()
  if (props.searchable) searchInput.value?.focus()
  else list.value?.focus()
  scrollActiveIntoView()
})

watch(filtered, () => {
  active.value = Math.min(active.value, Math.max(0, filtered.value.length - 1))
})

function scrollActiveIntoView() {
  const node = list.value?.querySelector<HTMLElement>('.ui-option.is-active')
  node?.scrollIntoView({ block: 'nearest' })
}

function toggle() {
  if (open.value) close()
  else open.value = true
}

function pick(option: string) {
  emit('update:modelValue', option)
  close()
  anchor.value?.querySelector('button')?.focus()
}

function onSearchInput(event: Event) {
  query.value = (event.target as HTMLInputElement).value
  active.value = 0
}

function onKeydown(event: KeyboardEvent) {
  if (!open.value) {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      open.value = true
    }
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    anchor.value?.querySelector('button')?.focus()
    return
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    active.value = Math.min(active.value + 1, filtered.value.length - 1)
    scrollActiveIntoView()
    return
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    active.value = Math.max(active.value - 1, 0)
    scrollActiveIntoView()
    return
  }
  if (event.key === 'Enter') {
    event.preventDefault()
    const option = filtered.value[active.value]
    if (option) pick(option)
  }
}
</script>

<template>
  <div ref="anchor" class="ui-select" :class="{ 'is-open': open }">
    <button
      type="button"
      class="ui-select-trigger"
      :aria-label="ariaLabel"
      aria-haspopup="listbox"
      :aria-expanded="open"
      @click="toggle"
      @keydown="onKeydown"
    >
      <span class="ui-select-value" :class="{ 'is-empty': !modelValue }">{{ modelValue || placeholder }}</span>
      <span class="ui-select-caret" aria-hidden="true" />
    </button>

    <Teleport to="body">
      <div
        v-if="open"
        ref="panel"
        class="ui-popover"
        :style="{
          left: `${pos.left}px`,
          top: `${pos.top}px`,
          width: `${pos.width}px`,
          maxHeight: `${pos.maxHeight}px`,
        }"
        @keydown="onKeydown"
      >
        <div v-if="searchable" class="ui-popover-search">
          <input
            ref="searchInput"
            :value="query"
            type="text"
            placeholder="输入以筛选"
            spellcheck="false"
            autocomplete="off"
            aria-label="筛选选项"
            @input="onSearchInput"
          />
        </div>
        <div ref="list" class="ui-popover-list" role="listbox" tabindex="-1">
          <button
            v-for="(option, index) in filtered"
            :key="option"
            type="button"
            class="ui-option"
            :class="{ 'is-active': index === active, 'is-selected': option === modelValue }"
            role="option"
            :aria-selected="option === modelValue"
            @mouseenter="active = index"
            @click="pick(option)"
          >
            {{ option }}
          </button>
          <p v-if="!filtered.length" class="ui-option-empty">没有匹配项</p>
        </div>
      </div>
    </Teleport>
  </div>
</template>
