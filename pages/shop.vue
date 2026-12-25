<template>
  <div class="shop-page">
    <div class="page-header">
      <VBackBtnNav data-track="shop_back_click"/>
      <h1 class="page-title">{{ t('cabinetSidebar.valueThree') }}</h1>
    </div>
    <div class="shop-page__body">
      <VShop/>
    </div>
  </div>
</template>

<script setup>
import VBackBtnNav from '~/src/components/V-backBtnNav.vue'
import VShop from '~/src/components/V-shop.vue'

definePageMeta({ robots: { index: false, follow: false } })

const { t } = useI18n()
</script>

<style scoped>
.shop-page {
  font-family: "Nunito", sans-serif;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 0 10px;
}

.page-header {
  display: flex;
  align-items: center;
  gap: 15px;
  padding: 5px 0 15px;
  flex-shrink: 0;
}

.page-title {
  font-size: 23px;
  font-weight: 700;
  color: var(--title);
  margin: 0;
}

.shop-page__body {
  flex: 1;
  min-height: 0;
}
</style>
