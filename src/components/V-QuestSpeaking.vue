<template>
  <Transition name="speaking-fade">
    <div v-if="show" class="speaking">
      <Transition name="speaking-slide" mode="out-in">
        <section v-if="stage === 'intro'" key="intro" class="speaking__screen">
          <div class="speaking__top">
            <button class="btn-icon-back speaking__back" type="button" @click="emit('skip')">
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none"
                   stroke="grey" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
                <line x1="19" y1="12" x2="5" y2="12"></line>
                <polyline points="12 19 5 12 12 5"></polyline>
              </svg>
            </button>
          </div>
          <div class="speaking__center">
            <div class="speaking__mascot speaking__mascot--picture">
              <img :src="TeacherMascot" alt="" class="speaking__picture">
            </div>
            <h2 class="speaking__headline">{{ t('questSpeaking.introTitle') }}</h2>
            <p class="speaking__text">{{ t('questSpeaking.introText') }}</p>
            <p v-if="unavailableText" class="speaking__notice">{{ unavailableText }}</p>
          </div>
          <div class="speaking__actions">
            <template v-if="unavailableText">
              <button class="speaking__btn speaking__btn--primary" @click="emit('skip')">{{ t('questSpeaking.next') }}</button>
            </template>
            <template v-else>
              <button class="speaking__btn speaking__btn--primary" @click="startPhrases">{{ t('questSpeaking.start') }}</button>
            </template>
          </div>
        </section>

        <section v-else-if="stage === 'phrase'" :key="`phrase-${phraseIndex}`" class="speaking__screen">
          <div class="speaking__top">
            <button class="btn-icon-back speaking__back" type="button" @click="emit('skip')">
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none"
                   stroke="grey" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
                <line x1="19" y1="12" x2="5" y2="12"></line>
                <polyline points="12 19 5 12 12 5"></polyline>
              </svg>
            </button>
            <div class="speaking__progress">
              <span
                  v-for="(phrase, index) in phrases"
                  :key="index"
                  class="speaking__progress-step"
                  :class="`speaking__progress-step--${getStepState(index)}`"
              ></span>
            </div>
          </div>

          <div class="speaking__center speaking__center--top">
            <div class="speaking__label">{{ t('questSpeaking.title') }}</div>
            <div class="speaking__card">{{ currentPhrase.meaning }}</div>

            <div v-if="result" class="speaking__answer" :class="result.isCorrect ? 'speaking__answer--correct' : 'speaking__answer--wrong'">
              <div class="speaking__verdict">{{ result.isCorrect ? t('questSpeaking.correct') : t('questSpeaking.almost') }}</div>
              <div class="speaking__sentence">
                <span
                    v-for="(word, index) in result.words"
                    :key="index"
                    class="speaking__word"
                    :class="{ 'speaking__word--missed': !word.isMatched }"
                >{{ word.text }}</span>
                <SoundBtn :text="currentPhrase.german"/>
              </div>
              <div v-if="!result.isCorrect" class="speaking__heard">{{ t('questSpeaking.heard') }}: «{{ result.transcript }}»</div>
            </div>

            <template v-else>
              <p v-if="isNothingHeard" class="speaking__notice">{{ t('questSpeaking.nothingHeard') }}</p>
              <p v-if="unavailableText" class="speaking__notice">{{ unavailableText }}</p>
              <button
                  class="speaking__mic"
                  :class="{ 'speaking__mic--listening': recognition.isListening.value }"
                  @click="toggleListening"
              >
                <img :src="MicIcon" alt="microphone" class="speaking__mic-icon">
              </button>
              <p class="speaking__hint">
                {{ recognition.isListening.value ? t('questSpeaking.listening') : t('questSpeaking.hint') }}
              </p>
            </template>
          </div>

          <div class="speaking__actions">
            <template v-if="result">
              <button class="speaking__btn speaking__btn--primary" @click="goNext">{{ t('questSpeaking.next') }}</button>
              <button v-if="!result.isCorrect" class="speaking__btn speaking__btn--secondary" @click="tryAgain">
                {{ t('questSpeaking.tryAgain') }}
              </button>
            </template>
            <button v-else-if="unavailableText" class="speaking__btn speaking__btn--primary" @click="emit('skip')">
              {{ t('questSpeaking.next') }}
            </button>
          </div>
        </section>

        <section v-else key="summary" class="speaking__screen">
          <div class="speaking__center">
            <div class="speaking__mascot speaking__mascot--large">
              <DotLottieVue
                  :data="JSON.stringify(correctCount * 2 >= phrases.length ? HedgehogThumbsUp : HedgehogShrug)"
                  :autoplay="true"
                  :loop="true"
                  class="speaking__lottie"
              />
            </div>
            <p class="speaking__score">{{ t('questSpeaking.summaryScore', { correct: correctCount, total: phrases.length }) }}</p>
            <div class="speaking__preview">
              <span
                  v-for="(phrase, index) in phrases"
                  :key="index"
                  class="speaking__preview-step"
                  :class="phraseResults[index] ? 'speaking__preview-step--correct' : 'speaking__preview-step--wrong'"
              >{{ phraseResults[index] ? '✓' : '✗' }}</span>
            </div>
          </div>
          <div class="speaking__actions">
            <button class="speaking__btn speaking__btn--primary" @click="finish">{{ t('questSpeaking.finish') }}</button>
          </div>
        </section>
      </Transition>
    </div>
  </Transition>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { DotLottieVue } from '@lottiefiles/dotlottie-vue'
import SoundBtn from '~/src/components/soundBtn.vue'
import MicIcon from '~/assets/images/microphone.svg'
import TeacherMascot from '~/assets/images/AudioTeacherMoscot.svg'
import HedgehogThumbsUp from '~/assets/animation/hedgehog_thumbs_up.json'
import HedgehogShrug from '~/assets/animation/hedgehog_shrug_2.json'
import { compareSpokenPhrase, isWholePhraseSaid } from '~/utils/speechMatch.js'
import { useSpeechRecognition } from '~/composables/useSpeechRecognition.js'
import { playCorrect, playWrong } from '~/utils/soundManager.js'

const props = defineProps({
  show: { type: Boolean, default: false },
  phrases: { type: Array, default: () => [] }
})

const emit = defineEmits(['done', 'skip'])

const { t } = useI18n()
const recognition = useSpeechRecognition()
const stage = ref('intro')
const phraseIndex = ref(0)
const phraseResults = ref([])
const result = ref(null)
const isNothingHeard = ref(false)
const unavailableText = ref('')

const currentPhrase = computed(() => props.phrases[phraseIndex.value] || { german: '', meaning: '' })
const correctCount = computed(() => phraseResults.value.filter(Boolean).length)

const getStepState = (index) => {
  if (index === phraseIndex.value) {
    if (!result.value) return 'current'
    return result.value.isCorrect ? 'correct' : 'wrong'
  }
  if (index > phraseIndex.value) return 'pending'
  return phraseResults.value[index] ? 'correct' : 'wrong'
}

const resetPhrase = () => {
  result.value = null
  isNothingHeard.value = false
}

const prepare = async () => {
  stage.value = 'intro'
  phraseIndex.value = 0
  phraseResults.value = []
  resetPhrase()
  unavailableText.value = await recognition.isSupported() ? '' : t('questSpeaking.unavailable')
}

const startPhrases = () => {
  stage.value = 'phrase'
}

const toggleListening = async () => {
  if (recognition.isListening.value) {
    await recognition.stop()
    return
  }
  isNothingHeard.value = false
  if (!await recognition.askPermission()) {
    unavailableText.value = t('questSpeaking.permission')
    return
  }
  const transcripts = await recognition.listen(variants => isWholePhraseSaid(currentPhrase.value.german, variants))
  if (!transcripts.length && recognition.failure.value) {
    unavailableText.value = t(`questSpeaking.${recognition.failure.value}`)
    return
  }
  const comparison = compareSpokenPhrase(currentPhrase.value.german, transcripts)
  if (!comparison) {
    isNothingHeard.value = true
    return
  }
  if (comparison.isCorrect) playCorrect()
  else playWrong()
  result.value = comparison
}

const tryAgain = () => {
  resetPhrase()
}

const goNext = () => {
  phraseResults.value[phraseIndex.value] = result.value.isCorrect
  if (phraseIndex.value >= props.phrases.length - 1) {
    stage.value = 'summary'
    return
  }
  phraseIndex.value += 1
  resetPhrase()
}

const finish = () => {
  emit('done', { correctCount: correctCount.value, total: props.phrases.length })
}

watch(() => props.show, (isShown) => {
  if (isShown) prepare()
  else recognition.stop()
}, { immediate: true })

onBeforeUnmount(() => {
  recognition.stop()
})
</script>

<style scoped>
.speaking {
  position: fixed;
  inset: 0;
  z-index: 99999;
  background: rgba(20, 24, 34, 0.97);
  backdrop-filter: blur(5px);
  color: #fff;
  font-family: "Nunito", sans-serif;
  text-align: center;
}

.speaking__screen {
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 16px 16px 28px;
}

.speaking__top {
  position: relative;
  flex-shrink: 0;
  min-height: 40px;
  display: flex;
  align-items: center;
  gap: 14px;
  margin: -11px -6px 0;
}

.speaking__back {
  position: absolute;
  inset-inline-start: 0;
}

.btn-icon-back {
  background: #fff;
  border: 3px solid var(--tabsSlideBorderColor, #ccc);
  box-shadow: var(--boxShadowMobile, 0 4px 0 #ccc);
  border-radius: 12px;
  width: 40px;
  min-width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: transform 0.1s, box-shadow 0.1s;
}

.btn-icon-back:active {
  transform: translate(2px, 2px);
  box-shadow: 0 0 0 #2b2b2b;
}

.speaking__progress {
  flex: 1;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 0 52px;
  gap: 4px;
  min-width: 0;
}

.speaking__progress-step {
  position: relative;
  flex: 0 1 18px;
  width: 18px;
  height: 17px;
  border-radius: 8px;
  background: rgba(127, 127, 127, 0.3);
  transition: background 0.3s ease, box-shadow 0.3s ease;
}

.speaking__progress-step--current::after,
.speaking__progress-step--correct::after,
.speaking__progress-step--wrong::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 4px;
  right: 4px;
  height: 4px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.35);
}

.speaking__progress-step--correct {
  background: linear-gradient(180deg, #66d16e 0%, #43a047 100%);
}

.speaking__progress-step--wrong {
  background: linear-gradient(180deg, #f2706c 0%, #d9534f 100%);
}

.speaking__progress-step--current {
  background: linear-gradient(110deg, #3d7bf5 40%, #8fb4ff 50%, #3d7bf5 60%);
  background-size: 250% 100%;
  box-shadow: 0 0 8px rgba(61, 123, 245, 0.55);
  animation: speaking-step-shine 1.6s linear infinite;
}

@keyframes speaking-step-shine {
  from {
    background-position: 100% 0;
  }
  to {
    background-position: -150% 0;
  }
}


.speaking__center {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
}

.speaking__center--top {
  justify-content: flex-start;
  padding-top: 32px;
}

.speaking__mascot {
  width: 180px;
  height: 180px;
}

.speaking__mascot--large {
  width: 280px;
  height: 280px;
  margin: -30px 0;
}

.speaking__mascot--picture {
  width: 200px;
  height: 236px;
}

.speaking__picture {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.speaking__lottie {
  width: 100%;
  height: 100%;
}

.speaking__headline {
  margin: 0;
  font-size: 28px;
  font-weight: 900;
}

.speaking__text {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  line-height: 1.4;
  opacity: 0.8;
}

.speaking__score {
  margin: 0;
  font-size: 26px;
  font-weight: 800;
}

.speaking__preview {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 14px;
  max-width: 280px;
}

.speaking__preview-step {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.1);
  border: 2px solid rgba(255, 255, 255, 0.25);
  font-size: 22px;
  font-weight: 900;
}

.speaking__preview-step--correct {
  background: #58cc02;
  border-color: #46a302;
}

.speaking__preview-step--wrong {
  background: #ff9600;
  border-color: #d97f00;
}

.speaking__label {
  font-size: 15px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  opacity: 0.7;
}

.speaking__card {
  width: 100%;
  padding: 6px 8px;
  color: #fff;
  font-size: 24px;
  font-weight: 900;
  line-height: 1.3;
}

.speaking__answer {
  width: 100%;
  padding: 16px;
  border-radius: 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.speaking__answer--correct {
  background: rgba(88, 204, 2, 0.15);
  border: 2px solid #58cc02;
}

.speaking__answer--wrong {
  background: rgba(255, 150, 0, 0.15);
  border: 2px solid #ff9600;
}

.speaking__verdict {
  font-weight: 900;
  font-size: 18px;
}

.speaking__sentence {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 22px;
  font-weight: 800;
}

.speaking__word {
  color: #7ee03a;
}

.speaking__word--missed {
  color: #ff6b6b;
  text-decoration: underline;
}

.speaking__heard {
  font-size: 15px;
  opacity: 0.75;
}

.speaking__notice {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: #ffb84d;
}

.speaking__mic {
  width: 96px;
  height: 96px;
  border-radius: 50%;
  border: none;
  background: linear-gradient(180deg, #8c7cf0, #6c5ce7);
  box-shadow: 0 6px 0 #4b3db8;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: transform 0.1s, box-shadow 0.1s;
}

.speaking__mic:active {
  transform: translateY(4px);
  box-shadow: 0 2px 0 #4b3db8;
}

.speaking__mic--listening {
  background: linear-gradient(180deg, #ff7a7a, #ff4b4b);
  box-shadow: 0 6px 0 #c93636;
  animation: speakingPulse 1.2s ease-in-out infinite;
}

.speaking__mic-icon {
  width: 64px;
  height: 64px;
}

.speaking__hint {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  opacity: 0.7;
}

.speaking__actions {
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
  max-width: 360px;
  min-height: 58px;
  margin: 0 auto;
}

.speaking__btn {
  width: 100%;
  padding: 16px;
  border-radius: 50px;
  border: none;
  font-family: "Nunito", sans-serif;
  font-weight: 900;
  font-size: 17px;
  text-transform: uppercase;
  cursor: pointer;
  transition: transform 0.1s, box-shadow 0.1s;
}

.speaking__btn:active {
  transform: translateY(4px);
  box-shadow: none;
}

.speaking__btn--primary {
  background: #5e7cf0;
  color: #fff;
  box-shadow: 0 6px 0 #3a52af;
}

.speaking__btn--secondary {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
  border: 2px solid rgba(255, 255, 255, 0.2);
}

@keyframes speakingPulse {
  0%, 100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.08);
  }
}

.speaking-fade-enter-active,
.speaking-fade-leave-active {
  transition: opacity 0.3s ease-out;
}

.speaking-fade-enter-from,
.speaking-fade-leave-to {
  opacity: 0;
}

.speaking-slide-enter-active,
.speaking-slide-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.speaking-slide-enter-from {
  opacity: 0;
  transform: translateX(30px);
}

.speaking-slide-leave-to {
  opacity: 0;
  transform: translateX(-30px);
}
</style>
