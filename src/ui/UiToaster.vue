<script setup lang="ts">
import { toasts } from './toast'
</script>

<template>
  <Teleport to="body">
    <div class="ui-toaster" aria-live="polite">
      <TransitionGroup name="toast">
        <div v-for="item in toasts" :key="item.id" class="ui-toast">{{ item.text }}</div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>
