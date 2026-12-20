<template>
  <div class="location-page">
    <div v-if="isAdLoading" class="ad-overlay">
      <div class="ad-spinner"></div>
    </div>
    <div class="location__wrapper">
      <header class="location-header" :class="{ 'rtl-locale': locale === 'ar' }">
        <VBackBtn/>
        <h1 class="region__title-name">{{ t(currentRegion?.name || '') }}</h1>
        <VHearts
            v-if="!authStore.isPremium"
            class="location-header__lives"
            :lives="chainStore.lives"
            :max-lives="chainStore.maxLives"
            :last-life-at-ms="chainStore.lastLifeAtMs"
            :regen-interval-ms="chainStore.currentRegenIntervalMs"
            show-timer
            compact
        />
      </header>
      <div class="quests">
        <div v-if="errorMessage" class="error">{{ t('locationQuests.error') }}</div>
        <VTransition v-else-if="processedQuests.length">
          <VQuestPath
              :quests="processedQuests"
              :region="currentRegion"
              :write-progress="writeProgress"
              :speaking-results="speakingResults"
              :chest-claimed="chestClaimed"
              :chest-reward="CHEST_REWARD"
              :has-dialogue="dialogueStore.hasDialogue(currentRegion?.id)"
              :dialogue-result="dialogueStore.resultOf(currentRegion?.id)"
              :dialogue-premium="!dialogueStore.isDialogueAllowed(currentRegion?.id, authStore.isPremium)"
              @talk="handleTalk"
              @start="handleStartQuest"
              @learn="handleLearnWords"
              @write="handleWrite"
              @speak="handleSpeak"
              @claim-chest="handleClaimChest"
          />
        </VTransition>

        <div v-else-if="!isLoading" class="empty">{{ t('locationQuests.notFound') }}</div>
      </div>
    </div>
    <VReviveModal
        :show="showNoLivesModal"
        :correct-count="0"
        :required-tasks="0"
        :wallet="wallet"
        :can-buy-life="canBuyLife"
        :remaining-ads="showRewardBtn ? remainingAds : null"
        @purchase="purchaseLife"
        @watchAd="watchAdForLife"
        @back="closeModal"
        :cancel-text="t('themeModal.close')"
    />
    <VLandIntro v-if="hasLandIntro" v-model="showLandIntro" :region="currentRegion"/>
    <VPlusModal v-model="showPremiumModal" on-demand/>
  </div>
</template>

<script setup>
import {ref, computed, watch, onMounted} from "vue";
import {useRoute, useRouter} from "vue-router";
import {regions} from "~/utils/regions.js";
import {userChainStore} from "~/store/chainStore.js";
import {userlangStore} from '~/store/learningStore.js';
import {userAuthStore} from "~/store/authStore.js";
import {useSeoMeta} from '#imports';
import VHearts from '../../src/components/V-hearts.vue';
import VBackBtn from "~/src/components/V-back-btn.vue";
import VQuestPath from "~/src/components/V-questPath.vue";
import VReviveModal from "~/src/components/V-reviveModal.vue";
import {showRewarded} from '~/utils/admob.js';
import VTransition from "~/src/components/V-transition.vue";
import {Capacitor} from "@capacitor/core";
import VLandIntro from "~/src/components/V-landIntro.vue";
import {isLandIntroSeen} from "~/utils/landIntro.js";
import {requestReviewAtPeak} from "~/utils/appReview.js";
import {useDictationStore} from "~/store/dictationStore.js";
import {useDialogueStore} from "~/store/dialogueStore.js";
import {getRegionSpeakingResults} from "~/utils/speakingProgress.js";
import VPlusModal from "~/src/components/overlays/V-plusModal.vue";

const route = useRoute();
const router = useRouter();
const {t, te, locale} = useI18n();
const chainStore = userChainStore();
const langStore = userlangStore();
const authStore = userAuthStore();
const dictationStore = useDictationStore();
const dialogueStore = useDialogueStore();
const { $track } = useNuxtApp()
const questList = ref([]);
const isLoading = ref(true);
const errorMessage = ref("");
const showRewardBtn = ref(false);
const showNoLivesModal = ref(false);
const showPremiumModal = ref(false);
const isAdLoading = ref(false);
const pendingQuest = ref(null);
const PRICE = 5;
const MAX_ADS = 5;
const remainingAds = ref(MAX_ADS);
const mobile = Capacitor.isNativePlatform();
const wallet = computed(() => Number(langStore.points || 0));
const canBuyLife = computed(() => wallet.value >= PRICE);

useSeoMeta({
  robots: 'noindex, nofollow'
});

const isApplication = () => {
  if (mobile) {
    showRewardBtn.value = true;
  }
}

const currentRegionKey = computed(() => String(route.query.region || route.params.id || ""));
const currentRegion = computed(() => {
  const allRegionsList = Object.values(regions).flat();
  return allRegionsList.find((r) => r.pathTo === currentRegionKey.value);
});

const questsUrl = computed(() => {
  return `/quests/quests-${currentRegionKey.value}.json`;
});

function updateRemainingAds() {
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
  const statsStr = localStorage.getItem('adRewardStats');

  if (!statsStr) {
    remainingAds.value = MAX_ADS;
    return;
  }

  try {
    const stats = JSON.parse(statsStr);
    if (stats.date !== todayKey) {
      remainingAds.value = MAX_ADS;
    } else {
      remainingAds.value = Math.max(0, MAX_ADS - stats.count);
    }
  } catch (e) {
    remainingAds.value = MAX_ADS;
  }
}

async function fetchQuests() {
  if (!currentRegionKey.value) return;
  isLoading.value = true;
  errorMessage.value = "";
  questList.value = [];
  try {
    const response = await fetch(questsUrl.value);
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`);
    }
    const data = await response.json();
    questList.value = Array.isArray(data) ? data : (data.quests || [data]);
  } catch (err) {
    errorMessage.value = err.message;
  } finally {
    isLoading.value = false;
  }
}

const processedQuests = computed(() => {
  return questList.value.map((quest) => {
    let userProgress = chainStore.questProgress?.[quest.questId];
    if (!userProgress && Array.isArray(quest.aliases)) {
      const foundAliasId = quest.aliases.find((aliasId) => chainStore.questProgress?.[aliasId]);
      if (foundAliasId) {
        userProgress = chainStore.questProgress[foundAliasId];
      }
    }
    const safeProgress = userProgress || {};
    const hasMistakes = !!(safeProgress.wrongIndices && safeProgress.wrongIndices.length > 0);
    const isSuccess = !!safeProgress.success;
    const isPerfect = isSuccess && !hasMistakes;

    let btnStyle = {};
    if (hasMistakes) {
      btnStyle = {
        background: 'linear-gradient(180deg, #ff82a9 0%, #e6517d 100%)',
        color: '#fff',
        boxShadow: '0 4px 0 #d64671'
      };
    } else if (isPerfect) {
      btnStyle = {
        background: 'linear-gradient(180deg, #6a74a5 0%, #5d7fc1 100%)',
        color: '#fff',
        boxShadow: '0 4px 0 #4f6ca8'
      };
    }

    return {
      ...quest,
      isSuccess,
      isCompleted: !!safeProgress.completed,
      hasMistakes,
      isPerfect,
      btnStyle
    };
  });
});

function proceedToQuest(quest) {
  router.push({
    path: `/location/quest-${quest.questId}`,
    query: {region: currentRegionKey.value}
  });
}

function handleStartQuest(quest) {
  if (!quest?.questId) return;
  // через задания не перескакиваем: можно только пройденные и первое непройденное
  const index = processedQuests.value.findIndex(item => item.questId === quest.questId);
  const firstOpen = processedQuests.value.findIndex(item => !item.isSuccess);
  if (firstOpen !== -1 && index > firstOpen && !quest.isSuccess && !quest.hasMistakes) return;
  isApplication();
  if (!authStore.isPremium && chainStore.lives <= 0) {
    pendingQuest.value = quest;
    showNoLivesModal.value = true;
    return;
  }

  proceedToQuest(quest);
}

function handleLearnWords(quest) {
  if (!quest?.questId) return;
  // материал закрытого задания не открываем, как и само задание
  const index = processedQuests.value.findIndex(item => item.questId === quest.questId);
  const firstOpen = processedQuests.value.findIndex(item => !item.isSuccess);
  if (firstOpen !== -1 && index > firstOpen && !quest.isSuccess && !quest.hasMistakes) return;
  router.push({
    path: `/location/word-session`,
    query: { questId: quest.questId, region: currentRegionKey.value }
  });
}

// ветка «Письмо»: диктант из фраз квеста, после него — обратно на эту землю
// письмо открывается только после прохождения квеста (тряску и подсказку показывает VQuestPath)
function handleWrite(quest) {
  if (!quest?.questId || !currentRegion.value || !quest.isSuccess) return;
  dictationStore.setCurrent(currentRegion.value.id, quest.questId);
  router.push({
    path: '/dictation/session',
    query: {back: `/location/${currentRegionKey.value}`}
  });
}

function handleSpeak(stop) {
  if (!stop?.isOpen || !currentRegionKey.value) return;
  router.push({
    path: '/location/speaking',
    query: {region: currentRegionKey.value, stop: stop.id, quests: stop.questIds.join(',')}
  });
}

const speakingResults = computed(() => getRegionSpeakingResults(currentRegionKey.value));

const dictationParts = ref([]);

const writeProgress = computed(() => {
  const progress = dictationStore.userProgress[currentRegion.value?.id] || {};
  return Object.fromEntries(dictationParts.value.map(part => [part.id, {
    done: part.items.filter(item => progress[item.id] === 'success').length,
    total: part.items.length
  }]));
});

const CHEST_REWARD = 10;

const chestClaimed = computed(() => dictationStore.isChestClaimed(currentRegion.value?.id));

function handleTalk() {
  if (!dialogueStore.isDialogueAllowed(currentRegion.value?.id, authStore.isPremium)) {
    showPremiumModal.value = true;
    return;
  }
  router.push({path: '/location/dialogue', query: {region: currentRegion.value?.id}});
}

async function handleClaimChest() {
  const regionId = currentRegion.value?.id;
  if (!regionId) return;
  // сначала отмечаем сундук открытым, чтобы награду нельзя было получить дважды
  if (!await dictationStore.claimChest(regionId)) return;
  await langStore.addPoints(CHEST_REWARD);
  // Земля пройдена целиком: удачный момент попросить оценку (после анимации награды)
  setTimeout(async () => {
    if (await requestReviewAtPeak()) $track('app_review_requested', {region_id: regionId, reason: 'land'});
  }, 2500);
}

async function loadDictation() {
  const regionId = currentRegion.value?.id;
  if (!regionId) return;
  dictationParts.value = await dictationStore.fetchRegion(regionId);
}

async function trySpendLocal(amount) {
  amount = Number(amount) || 0;
  if (amount <= 0) return true;
  if ((langStore.points ?? 0) < amount) return false;

  langStore.points -= amount;
  langStore.articlesSpentForAchievement = Number(langStore.articlesSpentForAchievement || 0) + amount;
  if (typeof langStore.saveToFirebase === 'function') {
    try {
      await langStore.saveToFirebase();
    } catch {
    }
  }
  return true;
}

async function purchaseLife() {
  if (!canBuyLife.value) return;
  const ok = await trySpendLocal(PRICE);
  if (!ok) return;

  await chainStore.addLife(1);
  showNoLivesModal.value = false;
  $track('life_purchased_with_points', {
    price: PRICE,
    region: currentRegionKey.value
  });

  if (pendingQuest.value) {
    proceedToQuest(pendingQuest.value);
    pendingQuest.value = null;
  }
}

function watchAdForLife() {
  isAdLoading.value = true;

  $track('rewarded_ad_requested', { region: currentRegionKey.value });
  showRewarded(
      async () => {
        await chainStore.addLife(1);
        updateRemainingAds();
        showNoLivesModal.value = false;

        $track('rewarded_ad_completed', { region: currentRegionKey.value });
        if (pendingQuest.value) {
          proceedToQuest(pendingQuest.value);
          pendingQuest.value = null;
        }
      },
      (gotReward) => {
        isAdLoading.value = false;
        if (!gotReward) {
          $track('rewarded_ad_skipped', { region: currentRegionKey.value });
        }
      }
  );
}

function closeModal() {
  $track('lives_modal_dismissed', { region: currentRegionKey.value });
  showNoLivesModal.value = false;
  pendingQuest.value = null;
}

watch(currentRegionKey, fetchQuests, {immediate: true});
watch(() => currentRegion.value?.id, loadDictation, {immediate: true});

// Ёжик один раз рассказывает, что изучаем в этой земле
const showLandIntro = ref(false);
const hasLandIntro = computed(() => !!currentRegion.value && te(`landIntro.${currentRegion.value.id}.p1`));

watch(() => currentRegion.value?.id, (id) => {
  showLandIntro.value = !!id && hasLandIntro.value && !isLandIntroSeen(id);
}, {immediate: true});

onMounted(async () => {
  await chainStore.loadProgressFromFirebase();
  updateRemainingAds();
  await dictationStore.loadUserProgress();
  await dialogueStore.loadUserProgress();
});
</script>

<style scoped>

.location-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: hidden;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  -ms-overflow-style: none;
  color: #1b1b1b;
  font-family: "Nunito", sans-serif;
  max-width: 1200px;
  margin: 0 auto;
}

.location-page::-webkit-scrollbar {
  display: none;
  width: 0 !important;
}

/* обложка паспорта тянется до низа экрана, прокрутка — внутри неё */
.location__wrapper {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

.quests {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  padding: 0 15px 22px;
  overflow: hidden;
}

.location-header {
  display: flex;
  align-items: center;
  position: relative;
  padding: 5px 10px 15px 10px;
  border-radius: 22px;
  overflow: visible;
}

.location-header__lives {
  flex-shrink: 0;
  margin-inline-start: auto;
}

.region__title-name {
  font-size: 23px;
  color: var(--title);
  margin-left: 15px;
  text-shadow: 0px 1px var(--title);
}

.error, .empty {
  margin-top: 16px;
  padding: 12px 14px;
  border-radius: 16px;
  color: var(--title);
  font-weight: 600;
  font-size: 20px;
  text-align: center;
}

.error {
  background: #FFE7E7;
}

.empty {
  opacity: .96;
}

.quest-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 22px;
  align-items: stretch;
  margin-top: 12px;
}

.quest-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  min-height: 380px;
  background: linear-gradient(90deg, #8ddcff 0%, #bfa7ff 100%) 0 0/100% 12px no-repeat, #FFFDF3;
  color: #111;
  border: 3px solid var(--tabsSlideBorderColor);
  box-shadow: var(--boxShadowMobile);
  border-radius: 20px;
  padding: 18px 16px 16px;
  will-change: transform, opacity;
  backface-visibility: hidden;
}

.quest-card:nth-child(6n+2) {
  background: linear-gradient(90deg, #ffb4b4 0%, #ffd19a 100%) 0 0/100% 12px no-repeat, #FFFDF3;
}

.quest-card:nth-child(6n+3) {
  background: linear-gradient(90deg, #b0f2b6 0%, #8be39a 100%) 0 0/100% 12px no-repeat, #FFFDF3;
}

.quest-card:nth-child(6n+4) {
  background: linear-gradient(90deg, #ffd88c 0%, #ffc26a 100%) 0 0/100% 12px no-repeat, #FFFDF3;
}

.quest-card:nth-child(6n+5) {
  background: linear-gradient(90deg, #a7f3eb 0%, #74d8e8 100%) 0 0/100% 12px no-repeat, #FFFDF3;
}

.quest-card:nth-child(6n) {
  background: linear-gradient(90deg, #f9a8ff 0%, #d8b4fe 100%) 0 0/100% 12px no-repeat, #FFFDF3;
}

.quest-card::before {
  content: "";
  position: absolute;
  inset: 8px;
  border-radius: 16px;
  outline: 10px solid #fff;
  pointer-events: none;
}

.quest-card.completed {
  opacity: .98;
}

.stamp__icon-wrapper {
  border: 2px solid #747aff;
  border-radius: 50%;
  margin: 5px auto;
  width: 90px;
  height: 90px;
  display: flex;
  justify-content: center;
  align-items: center;
  background: #00c2ff;
  position: relative;
  z-index: 2;
}

.stamp__icon {
  width: 60px;
}

.stamp {
  position: absolute;
  top: -4px;
  right: -10px;
  transform: rotate(4deg);
  font-size: 12px;
  background: linear-gradient(180deg, #6a74a5 0%, #5d7fc1 100%);
  color: white;
  border-radius: 12px;
  padding: 10px 14px;
  font-weight: 900;
  letter-spacing: .04em;
  box-shadow: 0 4px 0 rgba(0, 0, 0, 0.15);
  z-index: 3;
}

.stamp--mistakes {
  background: linear-gradient(180deg, #ff82a9 0%, #e6517d 100%);
}

.quest__description {
  margin: 5px 0;
  color: #2b2b2b;
  position: relative;
  z-index: 2;
  font-weight: 600;
}

.quest-meta {
  margin-top: auto;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  position: relative;
  z-index: 2;
}

.quest-meta .rewards-container {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  height: 44px;
  font-weight: 600;
  padding: 6px 12px;
  font-size: 14px;
  background: white;
  border-radius: 15px;
  border: 3px solid #e0dcdc;
  box-shadow: 0 2px 0 rgba(0, 0, 0, 0.05);
}

.reward-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 16px;
}

.icon-articlus {
  width: 24px;
  height: 24px;
  vertical-align: middle;
}

.xp-badge-3d {
  color: white;
  font-family: "Nunito", sans-serif;
  font-size: 12px;
  font-weight: 900;
  text-transform: uppercase;
  line-height: 1;
  letter-spacing: 0.5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 5px 6px;
  margin-bottom: 2px;
  border-radius: 8px;
  background: linear-gradient(135deg, #3b82f6 0%, #a855f7 50%, #3b82f6 100%);
  background-size: 200% 200%;
  box-shadow: inset 0 -2px 0 rgba(0, 0, 0, 0.2),
  inset 0 1px 1px rgba(255, 255, 255, 0.5),
  0 2px 4px rgba(0, 0, 0, 0.15);
  border: 1.5px solid rgba(255, 255, 255, 0.9);
  text-shadow: 0 0 4px rgba(255, 255, 255, 0.8),
  0 0 1px rgba(0, 0, 0, 0.3);
}

.btn {
  position: relative;
  z-index: 2;
  padding: 12px 22px;
  margin-top: 12px;
  border-radius: 34px;
  font-size: 17px;
  font-weight: 900;
  letter-spacing: .02em;
  border: none;
  background: linear-gradient(180deg, #6bba5e 0%, #47a14f 100%);
  color: white;
  cursor: pointer;
  box-shadow: 0 4px 0 #44883a;
  transition: transform 0.1s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.1s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: hidden;
}

.btn:active {
  transform: translateY(4px);
  box-shadow: 0 0px 0 transparent;
}

@media (max-width: 767px) {
  .quest-list {
    grid-template-columns: 1fr;
    gap: 16px;
  }
}

@media (max-width: 766px) {
  .quest-list {
    grid-template-columns: 1fr;
    gap: 16px;
    margin-top: 8px;
  }

  .quest-card {
    min-height: auto;
    padding: 14px;
    gap: 8px;
    border-radius: 16px;
  }

  .stamp__icon-wrapper {
    width: 70px;
    height: 70px;
  }

  .stamp__icon {
    width: 45px;
  }

  .quest-card::before {
    inset: 6px;
    outline: 8px solid #fff;
  }

  .quest__description, .error, .empty {
    font-size: 15px;
  }

  .quest-meta .rewards-container {
    font-size: 14px;
    padding: 4px 8px;
  }
}

@media (min-width: 768px) {
  .location-header.rtl-locale::after {
    right: auto;
    left: 0;
    transform: rotate(-8deg);
  }
}

.quest-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
  position: relative;
  z-index: 2;
}

.btn--secondary {
  background: #7f82d9;
  color: white;
  box-shadow: 0 5px 0 #5759aa;
  margin-top: 0;
}

.btn--secondary:active {
  box-shadow: 0 0px 0 transparent;
}

.quest-actions .btn {
  margin-top: 0;
}
/* письмо: закрыто, пока квест не пройден */
.btn--write {
  background: linear-gradient(180deg, #ffb04d 0%, #ff9600 100%);
  box-shadow: 0 5px 0 #cc6f00;
  margin-top: 0;
}

.btn--write-locked {
  background: #a0aec0;
  box-shadow: 0 5px 0 #718096;
}

.btn--write-done {
  background: linear-gradient(180deg, #ffd43b 0%, #ffc800 100%);
  box-shadow: 0 5px 0 #e5a400;
}

.btn--write:active {
  box-shadow: 0 0px 0 transparent;
}

.btn--shake {
  animation: write-shake 0.4s ease;
}

.write-hint {
  margin: -2px 0 0;
  padding: 7px 12px;
  border-radius: 12px;
  background: #1e272e;
  color: #fff;
  font-size: 13px;
  font-weight: 800;
  text-align: center;
}

@keyframes write-shake {
  0%, 100% {
    translate: 0 0;
  }
  25% {
    translate: -6px 0;
  }
  50% {
    translate: 6px 0;
  }
  75% {
    translate: -4px 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .btn--shake {
    animation: none;
  }
}
</style>