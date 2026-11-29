<script setup lang="ts">
// 多选下拉：选中不收起，方便连续勾一批 bonus 类型。
// 已勾选项置顶（搜索时只置顶仍然命中的），取消勾选不用滚回原位。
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
/** 活动项记值不记下标：勾选后列表会重排，下标会跑到别的选项上。 */
const active = ref<string | null>(null)
const { open, pos, place, close } = useAnchoredPanel(anchor, panel)

const matched = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return keyword ? props.options.filter((option) => option.toLowerCase().includes(keyword)) : props.options
})

/** 已选在前，未选在后，各组内保持传入顺序。 */
const pinned = computed(() => matched.value.filter((option) => props.modelValue.includes(option)))
const rest = computed(() => matched.value.filter((option) => !props.modelValue.includes(option)))
const filtered = computed(() => [...pinned.value, ...rest.value])

const summary = computed(() => props.modelValue[0] ?? '')
const extra = computed(() => Math.max(0, props.modelValue.length - 1))

watch(open, async (isOpen) => {
  if (!isOpen) return
  query.value = ''
  active.value = filtered.value[0] ?? null
  place(220)
  await nextTick()
  if (props.searchable) searchInput.value?.focus()
  else list.value?.focus()
})

// 列表重排或搜索后，活动项可能已经不在列表里。
watch(filtered, (list) => {
  if (!active.value || !list.includes(active.value)) active.value = list[0] ?? null
})

function togglePanel() {
  if (open.value) close()
  else open.value = true
}

/** 勾选后列表会重排，被点的按钮可能被移走；把焦点送回搜索框，键盘才不会断。 */
async function toggleOption(option: string) {
  const next = props.modelValue.includes(option)
    ? props.modelValue.filter((item) => item !== option)
    : [...props.modelValue, option]
  emit('update:modelValue', next)
  await nextTick()
  if (props.searchable) searchInput.value?.focus()
  else list.value?.focus()
}

function onSearchInput(event: Event) {
  query.value = (event.target as HTMLInputElement).value
  active.value = filtered.value[0] ?? null
}

function move(step: number) {
  const list = filtered.value
  if (!list.length) return
  const current = active.value ? list.indexOf(active.value) : -1
  active.value = list[Math.min(Math.max(current + step, 0), list.length - 1)]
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
    move(1)
    return
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    move(-1)
    return
  }
  if (event.key === 'Enter') {
    event.preventDefault()
    if (active.value) toggleOption(active.value)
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
          <template v-for="(option, index) in filtered" :key="option">
            <div v-if="index === pinned.length && pinned.length" class="ui-option-sep" role="presentation" />
            <button
              type="button"
              class="ui-option"
              :class="{ 'is-active': option === active, 'is-selected': modelValue.includes(option) }"
              role="option"
              :aria-selected="modelValue.includes(option)"
              @mouseenter="active = option"
              @click="toggleOption(option)"
            >
              <span>{{ option }}</span>
              <span class="ui-option-box" aria-hidden="true">
                <svg v-if="modelValue.includes(option)" width="8" height="8" viewBox="0 0 9 9" fill="none">
                  <path d="M1.4 4.7 3.5 6.8 7.6 1.9" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" />
                </svg>
              </span>
            </button>
          </template>
          <p v-if="!filtered.length" class="ui-option-empty">没有匹配项</p>
        </div>
      </div>
    </Teleport>
  </div>
</template>
