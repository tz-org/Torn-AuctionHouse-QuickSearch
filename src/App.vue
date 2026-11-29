<script setup lang="ts">
// PROTOTYPE 外壳：顶部局限说明 + 底部变体切换条（仅开发构建出现）。
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import VariantA from './prototype/variants/VariantA.vue'
import VariantB from './prototype/variants/VariantB.vue'
import VariantC from './prototype/variants/VariantC.vue'
import { parseVariant, VARIANTS, variantOf, type VariantId } from './prototype/variant'
import UiToaster from './ui/UiToaster.vue'

const PROTOTYPE_MODE = import.meta.env.DEV

const variant = ref<VariantId>(PROTOTYPE_MODE ? parseVariant(window.location.search) : 'a')
const current = computed(() => variantOf(variant.value))

function select(id: VariantId) {
  variant.value = id
  if (!PROTOTYPE_MODE) return
  const url = new URL(window.location.href)
  url.searchParams.set('variant', id)
  history.replaceState(null, '', url)
}

const EDITABLE = 'input, textarea, select, [contenteditable="true"], [contenteditable=""]'

function onKeydown(event: KeyboardEvent) {
  if (!PROTOTYPE_MODE) return
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const target = event.target as HTMLElement | null
  if (target?.closest?.(EDITABLE)) return
  event.preventDefault()
  const index = VARIANTS.findIndex((v) => v.id === variant.value)
  const step = event.key === 'ArrowRight' ? 1 : VARIANTS.length - 1
  select(VARIANTS[(index + step) % VARIANTS.length].id)
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="shell">
    <header class="proto-strip">
      <span class="proto-tag">PROTOTYPE</span>
      <p class="proto-note">
        <span>假数据，60 条取自真实快照</span>
        <i class="sep" />
        <span>筛选控件不生效</span>
        <i class="sep" />
        <span>拍卖行跳转是死链</span>
        <i class="sep" />
        <span>玩家名指向真实主页</span>
      </p>
      <span class="proto-current">
        <b class="num">{{ current.letter }}</b>
        <span>{{ current.name }}</span>
      </span>
    </header>

    <main class="stage">
      <VariantA v-if="variant === 'a'" />
      <VariantB v-else-if="variant === 'b'" />
      <VariantC v-else />
    </main>

    <nav v-if="PROTOTYPE_MODE" class="switcher" aria-label="界面变体切换">
      <button
        v-for="item in VARIANTS"
        :key="item.id"
        type="button"
        class="switch-item"
        :class="{ 'is-active': item.id === variant }"
        :aria-pressed="item.id === variant"
        :title="item.note"
        @click="select(item.id)"
      >
        <span class="switch-letter num">{{ item.letter }}</span>
        <span class="switch-name">{{ item.name }}</span>
      </button>
      <span class="switch-hint num" aria-hidden="true">← →</span>
    </nav>

    <UiToaster />
  </div>
</template>

<style scoped>
.shell {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* 借 weav3r 那条蓝色公告带的形态：淡蓝底、蓝字，不抢内容 */
.proto-strip {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 34px;
  padding: 0 18px;
  border-bottom: 1px solid #dbe7fd;
  background: #eff4fe;
  color: #3f5f9e;
  font-size: 11.5px;
  white-space: nowrap;
}

.proto-tag {
  padding: 0 8px;
  border-radius: 999px;
  background: var(--accent);
  color: #fff;
  font-family: var(--mono);
  font-size: 9.5px;
  font-weight: 600;
  letter-spacing: 0.06em;
  line-height: 18px;
}

.proto-note {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sep {
  width: 1px;
  height: 10px;
  background: #c9d9f8;
}

.proto-current {
  margin-left: auto;
  display: inline-flex;
  align-items: baseline;
  gap: 7px;
  color: var(--accent-strong);
  font-size: 11.5px;
  font-weight: 500;
}

.proto-current b {
  font-size: 10px;
  font-weight: 600;
}

.stage {
  flex: 1 1 auto;
  min-height: 0;
  position: relative;
}

.switcher {
  position: fixed;
  left: 50%;
  bottom: 16px;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 4px;
  border: 1px solid var(--line);
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 10px 30px rgba(24, 24, 27, 0.12), 0 1px 3px rgba(24, 24, 27, 0.06);
  backdrop-filter: blur(10px);
}

.switch-item {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 32px;
  padding: 0 13px;
  border-radius: 8px;
  color: var(--text-2);
  transition: background-color 120ms ease, color 120ms ease;
}

.switch-item:hover {
  background: var(--surface-3);
  color: var(--text);
}

.switch-item.is-active {
  background: var(--accent-soft);
  color: var(--accent-strong);
}

.switch-letter {
  font-size: 10px;
  font-weight: 600;
}

.switch-name {
  font-size: 12.5px;
}

.switch-hint {
  margin-left: 2px;
  padding: 0 9px 0 8px;
  border-left: 1px solid var(--line);
  color: var(--text-3);
  font-size: 10px;
}

@media (max-width: 720px) {
  .switch-name {
    display: none;
  }

  .proto-note span:nth-of-type(1) {
    display: none;
  }
}
</style>
