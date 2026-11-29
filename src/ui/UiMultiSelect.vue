<script setup lang="ts">
// 多选下拉：选中不收起，方便连续勾一批 bonus 类型。
import { computed, nextTick, ref, watch } from 'vue'
import { useAnchoredPanel } from './useAnchoredPanel'

const props = withDefaults(
  defineProps<{
    modelValue: string[]
    options: string[]
    placeholder?: string
    searchable?: boolean
    ariaLabel?: string
  }>(),
  { placeholder: '请选择', searchable: true, ariaLabel: '选择若干项' },
)

const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()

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

const summary = computed(() => props.modelValue[0] ?? '')
const extra = computed(() => Math.max(0, props.modelValue.length - 1))

watch(open, async (isOpen) => {
  if (!isOpen) return
  query.value = ''
  active.value = 0
  place(220)
  await nextTick()
  if (props.searchable) searchInput.value?.focus()
  else list.value?.focus()
})

watch(filtered, () => {
  active.value = Math.min(active.value, Math.max(0, filtered.value.length - 1))
})

function togglePanel() {
  if (open.value) close()
  else open.value = true
}

function toggleOption(option: string) {
  const next = props.modelValue.includes(option)
    ? props.modelValue.filter((item) => item !== option)
    : [...props.modelValue, option]
  emit('update:modelValue', next)
}

function onSearchInput(event: Event) {
  query.value = (event.target as HTMLInputElement).value
  active.value = 0
}

function onKeydown(event: KeyboardEvent) {
  if (!open.value) {
    if (event.key === 'ArrowDown' || event.key === 'Enter') {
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
    return
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    active.value = Math.max(active.value - 1, 0)
    return
  }
  if (event.key === 'Enter') {
    event.preventDefault()
    const option = filtered.value[active.value]
    if (option) toggleOption(option)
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
      @click="togglePanel"
      @keydown="onKeydown"
    >
      <span class="ui-select-value" :class="{ 'is-empty': !modelValue.length }">
        {{ summary || placeholder }}
      </span>
      <span v-if="extra" class="ui-select-count num">+{{ extra }}</span>
      <span class="ui-select-caret" aria-hidden="true" />
    </button>

    <Teleport to="body">
      <div
        v-if="open"
        ref="panel"
        class="ui-popover"
        :style="{ left: `${pos.left}px`, top: `${pos.top}px`, width: `${pos.width}px`, maxHeight: `${pos.maxHeight}px` }"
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
        <div ref="list" class="ui-popover-list" role="listbox" aria-multiselectable="true" tabindex="-1">
          <button
            v-for="(option, index) in filtered"
            :key="option"
            type="button"
            class="ui-option"
            :class="{ 'is-active': index === active, 'is-selected': modelValue.includes(option) }"
            role="option"
            :aria-selected="modelValue.includes(option)"
            @mouseenter="active = index"
            @click="toggleOption(option)"
          >
            <span>{{ option }}</span>
            <span class="ui-option-box" aria-hidden="true">
              <svg v-if="modelValue.includes(option)" width="8" height="8" viewBox="0 0 9 9" fill="none">
                <path d="M1.4 4.7 3.5 6.8 7.6 1.9" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" />
              </svg>
            </span>
          </button>
          <p v-if="!filtered.length" class="ui-option-empty">没有匹配项</p>
        </div>
      </div>
    </Teleport>
  </div>
</template>
