<script setup lang="ts">
// 无 key 时的说明页：讲清楚权限、存储位置与请求去向，再让用户粘贴。
import { computed, ref } from 'vue'
import { API_ERROR_MESSAGES, type ApiError } from '../api/errors'
import UiInput from '../ui/UiInput.vue'

const props = defineProps<{
  error: ApiError | null
  validating: boolean
}>()

const emit = defineEmits<{ submit: [key: string]; quote: [] }>()

const draft = ref('')

const message = computed(() => (props.error ? API_ERROR_MESSAGES[props.error.kind] : null))
const hint = computed(() => {
  switch (props.error?.kind) {
    case 'insufficient-permission':
      return '去 Torn 的 API key 设置页把权限调到 public 或更高，再保存新 key。'
    case 'invalid-key':
      return '检查是否复制完整；key 过期后需要重新生成。'
    case 'rate-limited':
      return '稍等一分钟再试，key 本身没有问题。'
    case 'network':
      return '检查网络连接后重试。'
    default:
      return null
  }
})

function submit() {
  if (props.validating || draft.value.trim() === '') return
  emit('submit', draft.value)
}
</script>

<template>
  <section class="gate">
    <form class="card" @submit.prevent="submit">
      <h1>拍卖行速查</h1>
      <p class="lead">
        用你自己的 Torn API key 拉取拍卖行当前在售的武器，在本机完成筛选与排序，不经过任何服务器。
      </p>

      <ul class="facts">
        <li><b>权限</b><span>public 级别即可，无需 owner 或更高权限。</span></li>
        <li><b>存储</b><span>key 只保存在本浏览器的 localStorage（<code>tah.key</code>），下次打开自动复用。</span></li>
        <li><b>去向</b><span>只通过 <code>Authorization: ApiKey</code> 请求头发往 <code>api.torn.com</code>，不出现在 URL、历史或日志里。</span></li>
      </ul>

      <label class="field">
        <span class="label">粘贴 Torn API key</span>
        <UiInput v-model="draft" placeholder="例如 1a2b3c4d5e6f..." aria-label="Torn API key" />
      </label>

      <div class="actions">
        <button type="submit" class="btn btn-primary" :disabled="validating || draft.trim() === ''">
          {{ validating ? '校验中…' : '验证并保存' }}
        </button>
      </div>

      <p v-if="message" class="error" role="alert">
        {{ message }}
        <span v-if="hint" class="hint">{{ hint }}</span>
      </p>

      <p class="alt">
        还没有 key？
        <button type="button" class="link-quiet" @click="emit('quote')">不拉数据，先手动试算</button>
        <span class="alt-note">直接用同一套模型算一件装备的参考价与 TTK。</span>
      </p>
    </form>
  </section>
</template>

<style scoped>
.gate {
  height: 100%;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 48px 18px;
  overflow: auto;
}

.card {
  width: 100%;
  max-width: 560px;
  padding: 28px 30px 24px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
}

h1 {
  margin: 0 0 8px;
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.lead {
  margin: 0 0 18px;
  color: var(--text-2);
  font-size: 13.5px;
}

.facts {
  display: grid;
  gap: 10px;
  margin: 0 0 22px;
  padding: 14px 16px;
  border: 1px solid var(--line-soft);
  border-radius: 9px;
  background: var(--surface-2);
  list-style: none;
}

.facts li {
  display: grid;
  grid-template-columns: 52px 1fr;
  gap: 10px;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--text-2);
}

.facts b {
  color: var(--text);
  font-weight: 500;
}

.facts code {
  padding: 0 3px;
  border-radius: 3px;
  background: var(--surface-3);
  font-family: var(--mono);
  font-size: 11.5px;
  color: var(--text-2);
}

.field {
  display: grid;
  gap: 6px;
}

.label {
  font-size: 12px;
  color: var(--text-3);
}

.field :deep(.ui-input) {
  height: 34px;
}

.actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 14px;
}

.error {
  margin: 16px 0 0;
  padding: 10px 12px;
  border: 1px solid #f6d5d5;
  border-radius: 8px;
  background: #fdf5f5;
  color: var(--bad);
  font-size: 12.5px;
}

.hint {
  display: block;
  margin-top: 3px;
  color: var(--text-3);
}

.alt {
  margin: 18px 0 0;
  padding-top: 14px;
  border-top: 1px solid var(--line-soft);
  color: var(--text-3);
  font-size: 12.5px;
}

.alt-note {
  display: block;
  margin-top: 4px;
  font-size: 11.5px;
}
</style>
