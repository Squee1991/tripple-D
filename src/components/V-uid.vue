<template>
  <div class="uid__container">
    <template v-if="!isMobile">
      <div class="lands__container">
        <VLands/>
      </div>
      <div class="stats__wrapper">
        <VPoints/>
        <VDaily/>
      </div>
    </template>
    <template v-else>
      <div class="mobile-panel">
        <div class="mobile-content">
          <VLands/>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import VPoints from "~/src/components/V-points.vue";
import VDaily from "~/src/components/Vdaily.vue";
import VLands from "~/src/components/V-lands.vue";

const isMobile = ref(false)
let mql

function updateIsMobile(e) {
  isMobile.value = e.matches
}

onMounted(() => {
  mql = window.matchMedia('(max-width: 767px)')
  isMobile.value = mql.matches
  if (mql.addEventListener) mql.addEventListener('change', updateIsMobile)
  else mql.addListener(updateIsMobile)
})

onBeforeUnmount(() => {
  if (!mql) return
  if (mql.removeEventListener) mql.removeEventListener('change', updateIsMobile)
  else mql.removeListener(updateIsMobile)
})
</script>

<style scoped>

.uid__container {
  display: flex;
  justify-content: space-between;
  width: 100%;
  height: 100dvh;
  min-height: 0;
  align-items: stretch;
  gap: 6px;
}

.lands-container {
  flex: 1;
  min-width: 0;
  display: flex;
}

.lands-container > :deep(.map__wrapper) {
  width: 100%;
  flex: 1;
}

.stats__wrapper {
  max-width: 400px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0 5px;
  min-height: 0;
  max-height: 100vh;
  overflow: auto;
  scrollbar-width: none;
}

.lands__container {
  height: 100vh;
  flex: 1;
  overflow-y: auto;
  padding-bottom: 160px;
}

.lands__container::-webkit-scrollbar {
  width: 4px;
}

.lands__container::-webkit-scrollbar-track {
  background: transparent;
}

.lands__container::-webkit-scrollbar-thumb {
  background-color: rgba(0, 0, 0, 0.2);
  border-radius: 10px;
}

.lands__container::-webkit-scrollbar-thumb:hover {
  background-color: rgba(0, 0, 0, 0.4);
}

@media (max-width: 1023px) {
  .uid__container {
    padding: 0 5px;
  }
}

@media (max-width: 767px) {
  .uid__container {
    display: flex;
    flex-direction: column;
    margin-bottom: 0;
    height: 100%;
    flex: 1;
    max-height: calc(100dvh - 70px);
    overflow: hidden;
  }

  .mobile-panel {
    flex: 1;
    min-height: 0;
    display: flex;
    position: relative;
    overflow: hidden;
  }

  .mobile-content {
    flex: 1;
    min-height: 0;
    display: block;
    width: 100%;
    overflow-y: auto;
    padding: 8px;
    padding-bottom: 100px;
    scrollbar-width: none;
    -ms-overflow-style: none;
  }

  .mobile-content::-webkit-scrollbar {
    display: none;
  }

  .mobile-content > * {
    width: 100%;
  }
}

@media (min-width: 767px) {
  .stats__wrapper {
    padding-bottom: 165px;
  }
}
</style>