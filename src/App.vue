<script setup lang="ts">
// 生产外壳：只渲染武器页，保留全局轻提示。
import WeaponPage from './pages/WeaponPage.vue'
import UiToaster from './ui/UiToaster.vue'
</script>

<template>
  <div class="shell">
    <main class="stage">
      <WeaponPage />
    </main>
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

.stage {
  flex: 1 1 auto;
  min-height: 0;
  position: relative;
}
</style>
