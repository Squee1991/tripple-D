<template>
  <div class="speaking-page">
    <VQuestSpeaking
        :show="phrases.length > 0"
        :phrases="phrases"
        @done="finish"
        @skip="backToLand"
    />
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import VQuestSpeaking from '~/src/components/V-QuestSpeaking.vue'
import { getQuestSpeakingPhrases, SPEAKING_PHRASE_COUNT } from '~/utils/questSpeakingPhrases.js'
import { saveSpeakingResult } from '~/utils/speakingProgress.js'
import { showInterstitial, preloadInterstitial } from '~/utils/admob.js'

definePageMeta({ robots: { index: false, follow: false } })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { $track } = useNuxtApp()
const phrases = ref([])

const regionId = String(route.query.region || '')
const stopId = String(route.query.stop || '')
const questIds = String(route.query.quests || '').split(',').filter(Boolean)

const backToLand = () => {
  router.replace(regionId ? `/location/${regionId}` : '/')
}

const finish = ({ correctCount, total }) => {
  saveSpeakingResult(regionId, stopId, correctCount)
  $track('quest_speaking_done', { region: regionId, stop_id: stopId, correct_count: correctCount, total })
  showInterstitial(backToLand)
}

const loadPhrases = async () => {
  const response = await fetch(`/quests/quests-${regionId}.json`)
  if (!response.ok) return []
  const data = await response.json()
  const quests = Array.isArray(data) ? data : (data.quests || [data])
  const tasks = quests
    .filter(quest => questIds.includes(String(quest.questId)))
    .flatMap(quest => quest.tasks || [])
  return getQuestSpeakingPhrases(tasks, t, SPEAKING_PHRASE_COUNT)
}

onMounted(async () => {
  preloadInterstitial()
  const loadedPhrases = await loadPhrases().catch(() => [])
  if (loadedPhrases.length < SPEAKING_PHRASE_COUNT) {
    backToLand()
    return
  }
  phrases.value = loadedPhrases
})
</script>

<style scoped>
.speaking-page {
  min-height: 100%;
  background: rgb(20, 24, 34);
}
</style>
