<template>
  <div class="profile-wrapper">
    <nav class="panel-grid">
      <NuxtLink
          v-for="panelLink in panelLinks"
          :key="panelLink.id"
          :to="panelLink.route"
          :data-track="'cabinet_panel_' + panelLink.id"
          class="stat-card panel-card"
      >
        <img class="panel-card__icon" :src="panelLink.icon" alt="">
        <span class="panel-card__label">{{ panelLink.title }}</span>
      </NuxtLink>
    </nav>
    <h3 class="section-title">{{ t('personalAccount.statsAndAchievements') }}</h3>
    <div class="stats-grid">
      <div v-for="card in dataStats" class="stat-card">
        <div class="stat-icon" :class="card.classIcon">
          <img :src="card.icon" alt="daily">
        </div>
        <div class="stat-info">
          <span class="stat-value">{{ card.value }}</span>
          <span class="stat-label">{{ card.label}}</span>
        </div>
      </div>
    </div>
    <VBanner
        :text="t('personalAccount.streakTitle')"
        :icon="StreakIcon"
    />
    <div class="marathon-grid">
      <div class="stat-card marathon-card easy">
        <div class="difficulty-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="2" y="14" width="5" height="8" rx="2.5" fill="#ffffff"/>
            <rect x="9.5" y="8" width="5" height="14" rx="2.5" fill="rgba(255,255,255,0.4)"/>
            <rect x="17" y="2" width="5" height="20" rx="2.5" fill="rgba(255,255,255,0.4)"/>
          </svg>
        </div>
        <div class="stat-info">
          <span class="stat-value">{{ gameStore.personalBests?.[1] || 0 }}</span>
          <span class="stat-label">{{ t('marathonPrepare.difficultEasy') }}</span>
        </div>
      </div>
      <div class="stat-card marathon-card normal">
        <div class="difficulty-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="2" y="14" width="5" height="8" rx="2.5" fill="#ffffff"/>
            <rect x="9.5" y="8" width="5" height="14" rx="2.5" fill="#ffffff"/>
            <rect x="17" y="2" width="5" height="20" rx="2.5" fill="rgba(255,255,255,0.4)"/>
          </svg>
        </div>
        <div class="stat-info">
          <span class="stat-value">{{ gameStore.personalBests?.[2] || 0 }}</span>
          <span class="stat-label">{{ t('marathonPrepare.difficultNormal') }}</span>
        </div>
      </div>
      <div class="stat-card marathon-card hard">
        <div class="difficulty-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="2" y="14" width="5" height="8" rx="2.5" fill="#ffffff"/>
            <rect x="9.5" y="8" width="5" height="14" rx="2.5" fill="#ffffff"/>
            <rect x="17" y="2" width="5" height="20" rx="2.5" fill="#ffffff"/>
          </svg>
        </div>
        <div class="stat-info">
          <span class="stat-value">{{ gameStore.personalBests?.[3] || 0 }}</span>
          <span class="stat-label">{{ t('marathonPrepare.difficultHard') }}</span>
        </div>
      </div>
    </div>
    <div class="premium__management">
      <div v-if="!authStore.isPremium" class="premium-banner"
           :class="{
        'is-active': authStore.isPremium && !authStore.subscriptionCancelled,
        'is-cancelled': authStore.isPremium && authStore.subscriptionCancelled
      }"
      >
        <div class="premium-top">
          <div class="premium-text">
            <p v-if="authStore.isPremium && !authStore.subscriptionCancelled">
              📅 {{ t('cabinet.nextPayment') }} {{ formattedSubscriptionEndDate }}
            </p>
            <p v-else-if="authStore.isPremium && authStore.subscriptionCancelled">
              📅 {{ t('cabinet.access') }} {{ formattedSubscriptionEndDate }}
            </p>
            <p v-else>
              {{ t('premiumBannerText.text')}}
            </p>
          </div>
          <img
              :src="PlusIcon"
              alt="Plus Logo"
              class="premium-logo"
              :class="{ 'grayscale-logo': !authStore.isPremium }"
          />
        </div>
        <div class="premium-actions">
          <button
              v-if="!authStore.isPremium"
              @click="routeToPay"
              class="premium-action-btn"
          >
            {{ t('cabinet.buyPremium') }}
          </button>
          <button
              v-if="authStore.isPremium && !authStore.subscriptionCancelled && authStore.paymentSource === 'stripe'"
              @click.stop="openCancelModal"
              class="premium-action-btn btn-cancel"
          >
            {{ t('cabinet.cancelBtn') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, onMounted, watch } from 'vue'
import { useRouter} from "vue-router";
import { userAuthStore } from '~/store/authStore.js'
import { useRankUserStore } from '~/store/rankStore.js'
import { dailyStore } from '~/store/dailyStore.js'
import { useGameStore } from '~/store/marafonStore.js'
import { userlangStore } from '~/store/learningStore.js'
import { AWARDS } from '~/utils/awards'
import Unranked from '~/assets/images/Unranked.png'
import VBanner from "~/src/components/V-banner.vue";
import StreakIcon from '~/assets/images/fire.svg'
import PlusIcon from '~/assets/images/PlusLogo.png'

import RewardIcon from '~/assets/images/rewards.svg'
import DailyIcon from '~/assets/images/daily.svg'
import HatsIcon from '~/assets/images/hatsNAv.svg'
import GraphIcon from '~/assets/images/graph.svg'
import AchievementsPanelIcon from '~/assets/images/AchPanelIcon.svg'
import RankedIcon from '~/assets/images/RankedIcon.svg'

const { t, locale } = useI18n()

const panelLinks = computed(() => [
  { id: 'stats', icon: GraphIcon, title: t('accountPanel.stats'), route: '/statistics' },
  { id: 'achievement', icon: AchievementsPanelIcon, title: t('accountPanel.achievement'), route: '/achievements' },
  { id: 'ranked', icon: RankedIcon, title: t('accountPanel.ranked'), route: '/leaderboard' }
])
const authStore = userAuthStore()
const rankStore = useRankUserStore()
const dStore = dailyStore()
const gameStore = useGameStore()
const langStore  = userlangStore()
const router = useRouter()

const completedDailyQuests = computed(() => {
  if (!dStore.todayQuests) return 0
  return dStore.todayQuests.filter(quest => quest.isCompleted).length
})

const routeToPay = () => {
  router.push('/pay')
}

const formattedSubscriptionEndDate = computed(() => {
  if (!authStore.subscriptionEndsAt) return '-'
  const date = new Date(authStore.subscriptionEndsAt)
  return date.toLocaleDateString(locale.value, {year: 'numeric', month: 'long', day: 'numeric'})
})

const totalAchievements = computed(() => AWARDS.length)
const unlockedAchievements = ref(0)

const calculateUnlocked = () => {
  if (typeof window === 'undefined') return
  try {
    const storageKey = `awards_shown_v1_${authStore.uid || 'anon'}`
    const raw = localStorage.getItem(storageKey)
    const shown = new Set(raw ? JSON.parse(raw) : [])

    let count = 0
    AWARDS.forEach(award => {
      if (award.key === 'registerAchievement' || shown.has(award.key)) {
        count++
      }
    })
    unlockedAchievements.value = count
  } catch (e) {
    unlockedAchievements.value = 1
  }
}

onMounted(() => {
  calculateUnlocked()
  dStore.updateProgressFromCounters()
  if (gameStore.fetchRecord) gameStore.fetchRecord()
})



watch(() => authStore.uid, () => {
  calculateUnlocked()
})

const toRoman = (n) => {
  const map = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII']
  return map[n] || String(n)
}

const currentRankInfo = computed(() => {
  const hats = authStore.totalHats ?? 0
  let best = {
    rankTitle: 'v-rank.rank_0',
    lvlIndex: 0,
    hatsNeed: 0,
    icon: Unranked
  }

  for (const rank of rankStore.ranksData || []) {
    for (let idx = 0; idx < (rank.levels?.length || 0); idx++) {
      const lvl = rank.levels[idx]
      const need = lvl?.hats ?? 0

      if (hats >= need && need >= best.hatsNeed) {
        const icon = rank.icons?.[idx]?.icon ?? rank.icon ?? Unranked
        best = { rankTitle: rank.title, lvlIndex: idx, hatsNeed: need, icon }
      }
    }
  }
  return best
})

const currentRankTitle = computed(() => {
  const titleKey = currentRankInfo.value.rankTitle
  const translatedName = t(titleKey)
  if (titleKey === 'v-rank.rank_0') {
    return translatedName
  }
  return `${translatedName} ${toRoman(currentRankInfo.value.lvlIndex + 1)}`
})

const currentRankIcon = computed(() => currentRankInfo.value.icon)

const achievementsProgress = computed(() => {
  return `${unlockedAchievements.value} / ${totalAchievements.value}`
})


const dataStats = ref([
  {id: "daily" , icon: DailyIcon, classIcon: 'xp-icon',  value: `${completedDailyQuests.value} / 3` , label: t('dailyPanel.title')},
  {id: "rank" , icon: currentRankIcon, classIcon: 'title-icon',  value: currentRankTitle , label: t('galaxyCabinet.rank')},
  {id: "rewards" , icon: RewardIcon, classIcon: 'achievement-icon',  value: achievementsProgress , label:t('awardModal.title')},
  {id: "hats" , icon: HatsIcon, classIcon: 'streak-icon',  value: authStore.totalHats , label:"Шляпы"}
])

</script>

<style scoped>
.profile-wrapper {
  display: flex;
  flex-direction: column;
  padding: 10px 5px 60px 5px;
  height: 100%;
}

.panel-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin: 4px 0 23px;
}

.stat-card.panel-card {
  flex-direction: column;
  justify-content: center;
  padding: 10px 6px;
  text-align: center;
  text-decoration: none;
}

.stat-card.panel-card:active {
  transform: translateY(3px);
}

.panel-card__icon {
  width: 42px;
  height: 42px;
  object-fit: contain;
}

.panel-card__label {
  max-width: 100%;
  overflow-wrap: anywhere;
  font-size: 13px;
  font-weight: 800;
  color: var(--titleColor);
}

.section-title {
  margin: 5px 0 10px 0;
  font-size: 19px;
  color: var(--titleColor);
  font-weight: 800;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 15px;
  margin-bottom: 23px;
}

.marathon-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin-bottom: 10px;
}

.stat-card {
  background-color: var(--tabBg);
  border-radius: 12px;
  padding: 15px 11px;
  display: flex;
  align-items: center;
  gap: 8px;
  border: 1px solid var(--tabsSlideBorderColor);
  transition: transform 0.2s ease;
  box-shadow: var(--boxShadowMobile);
}

.stat-icon {
  font-size: 24px;
  width: 45px;
  height: 45px;
  display: flex;
  justify-content: center;
  align-items: center;
  border-radius: 10px;
  overflow: hidden;
  flex-shrink: 0;
}

.stat-icon.title-icon {
  width: 54px;
  height: 54px;
}

.stat-icon img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.stat-info {
  display: flex;
  flex-direction: column;
}

.stat-value {
  font-size: 16px;
  font-weight: 800;
  color: var(--titleColor);
}

.stat-label {
  font-size: 12px;
  color: var(--titleColor);
  margin-top: 2px;
}

.marathon-card {
  flex-direction: column;
  justify-content: center;
  padding: 18px 6px;
  gap: 8px;
  text-align: center;
}

.difficulty-icon {
  width: 45px;
  height: 45px;
  display: flex;
  justify-content: center;
  align-items: center;
  border-radius: 10px;
  margin-bottom: 4px;
}

.marathon-card.easy .difficulty-icon {
  background: linear-gradient(135deg, #4ade80, #22c55e);
  box-shadow: inset 0 2px 4px rgba(255, 255, 255, 0.4), inset 0 -2px 4px rgba(0, 0, 0, 0.15), 0 4px 8px rgba(34, 197, 94, 0.25);
  border: 1px solid #16a34a;
}

.marathon-card.normal .difficulty-icon {
  background: linear-gradient(135deg, #fbbf24, #f59e0b);
  box-shadow: inset 0 2px 4px rgba(255, 255, 255, 0.4), inset 0 -2px 4px rgba(0, 0, 0, 0.15), 0 4px 8px rgba(245, 158, 11, 0.25);
  border: 1px solid #d97706;
}

.marathon-card.hard .difficulty-icon {
  background: linear-gradient(135deg, #f87171, #ef4444);
  box-shadow: inset 0 2px 4px rgba(255, 255, 255, 0.4), inset 0 -2px 4px rgba(0, 0, 0, 0.15), 0 4px 8px rgba(239, 68, 68, 0.25);
  border: 1px solid #dc2626;
}

@media (max-width: 400px) {
  .stats-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.premium-banner {
  margin-top: 5px;
  background: linear-gradient(180deg, #38bdf8 0%, #0284c7 100%);
  border-radius: 24px;
  padding: 15px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  color: #ffffff;
  box-shadow: 0 3px 0 rgba(236, 72, 153, 0.25);
  position: relative;
  overflow: hidden;
  gap: 15px;
}

.premium-banner::after {
  content: '';
  position: absolute;
  top: -50%;
  left: -50%;
  width: 200%;
  height: 200%;
  background: linear-gradient(to right, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0.1) 50%, rgba(255, 255, 255, 0) 100%);
  transform: rotate(30deg);
  pointer-events: none;
}

.premium-banner.is-active {
  background: linear-gradient(180deg, #38bdf8 0%, #0284c7 100%);
  box-shadow: 0 8px 20px rgba(16, 185, 129, 0.25);
}

.premium-banner.is-cancelled {
  background: linear-gradient(135deg, #f59e0b, #d97706);
  box-shadow: 0 8px 20px rgba(245, 158, 11, 0.25);
}

.premium-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  gap: 15px;
  z-index: 1;
}

.premium-text {
  flex: 1;
}

.premium-logo {
  height: 84px;
  display: block;
  object-fit: contain;
  flex-shrink: 0;
}

.grayscale-logo {
  filter: grayscale(1);
}

.premium-text p {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  opacity: 0.95;
  line-height: 1.3;
}

.premium-actions {
  z-index: 1;
  display: flex;
  width: 100%;
}

.premium-action-btn {
  background: #ffffff;
  color: #db2777;
  border: none;
  border-radius: 24px;
  padding: 14px 20px;
  font-family: inherit;
  font-weight: 900;
  font-size: 17px;
  cursor: pointer;
  box-shadow: 0 4px 0 rgba(0, 0, 0, 0.1);
  transition: all 0.1s ease;
  width: 100%;
}

.premium-action-btn:active {
  transform: translateY(4px);
  box-shadow: 0 0 0 transparent;
}

.premium-banner.is-active .premium-action-btn {
  color: #059669;
}

.premium-banner.is-cancelled .premium-action-btn {
  color: #d97706;
}

.premium-action-btn.btn-cancel {
  background: rgba(255, 255, 255, 0.15);
  color: #ffffff;
  border: 2px solid #ffffff;
  box-shadow: none;
}

.premium-action-btn.btn-cancel:hover {
  background: rgba(255, 255, 255, 0.25);
}

.premium-action-btn.btn-cancel:active {
  transform: translateY(2px);
  background: rgba(255, 255, 255, 0.3);
}

@media (max-width: 480px) {
  .premium-logo {
    height: 70px;
  }
}
</style>