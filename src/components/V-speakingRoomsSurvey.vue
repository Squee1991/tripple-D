<template>
  <transition name="survey-fade">
    <div v-if="active" class="survey-overlay">
      <div class="survey" role="dialog" aria-modal="true">
        <div v-if="isQuestion" class="survey__top">
          <span class="survey__progress">{{ stepNumber }} / {{ stepsTotal }}</span>
          <button type="button" class="survey__close" :aria-label="t('speakingSurvey.close')" @click="handleClose">
            ×
          </button>
        </div>

        <template v-if="step === 'intro'">
          <div class="survey__icon">🎙️</div>
          <h2 class="survey__title">{{ t('speakingSurvey.intro.title') }}</h2>
          <p class="survey__text">{{ t('speakingSurvey.intro.text') }}</p>
          <div class="survey__actions">
            <button type="button" class="survey__btn survey__btn--primary" @click="handleStart">
              {{ t('speakingSurvey.intro.start') }}
            </button>
            <button type="button" class="survey__btn survey__btn--ghost" @click="handleSkipAll">
              {{ t('speakingSurvey.skip') }}
            </button>
          </div>
        </template>

        <template v-else-if="isQuestion">
          <h2 class="survey__question">{{ t(`speakingSurvey.${step}.title`) }}</h2>
          <div class="survey__options">
            <button
                v-for="option in QUESTIONS[step].options"
                :key="option"
                type="button"
                class="survey__option"
                :class="{ 'survey__option--active': answers[step] === option }"
                @click="handleAnswer(option)"
            >
              {{ optionLabel(option) }}
            </button>
          </div>
          <div v-if="step === 'app' && answers.app === 'other'" class="survey__other">
            <input
                v-model="appOther"
                type="text"
                class="survey__input"
                maxlength="60"
                :placeholder="t('speakingSurvey.app.placeholder')"
                @keyup.enter="handleOtherSubmit"
            />
            <button type="button" class="survey__btn survey__btn--primary" @click="handleOtherSubmit">
              {{ t('speakingSurvey.next') }}
            </button>
          </div>
          <button
              v-if="QUESTIONS[step].skippable"
              type="button"
              class="survey__btn survey__btn--ghost"
              @click="handleSkipStep"
          >
            {{ t('speakingSurvey.skip') }}
          </button>
        </template>

        <template v-else-if="step === 'comment'">
          <h2 class="survey__question">{{ t('speakingSurvey.comment.title') }}</h2>
          <p class="survey__text">{{ t('speakingSurvey.comment.text') }}</p>
          <textarea
              v-model="comment"
              class="survey__input survey__textarea"
              rows="4"
              maxlength="500"
              :placeholder="t('speakingSurvey.comment.placeholder')"
          ></textarea>
          <div class="survey__actions">
            <button type="button" class="survey__btn survey__btn--primary" @click="handleCommentSubmit">
              {{ t('speakingSurvey.comment.send') }}
            </button>
            <button type="button" class="survey__btn survey__btn--ghost" @click="handleCommentSkip">
              {{ t('speakingSurvey.skip') }}
            </button>
          </div>
        </template>

        <template v-else>
          <div class="survey__icon">💙</div>
          <h2 class="survey__title">{{ t('speakingSurvey.thanks.title') }}</h2>
          <p class="survey__text">
            {{ answers.notify === 'yes' ? t('speakingSurvey.thanks.notify') : t('speakingSurvey.thanks.text') }}
          </p>
          <div class="survey__actions">
            <button type="button" class="survey__btn survey__btn--primary" @click="active = false">
              {{ t('speakingSurvey.close') }}
            </button>
          </div>
        </template>
      </div>
    </div>
  </transition>
</template>

<script setup>
import { computed, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Capacitor } from '@capacitor/core'
import { userAuthStore } from '~/store/authStore.js'

const QUESTIONS = {
  want: { options: ['yes', 'unsure', 'no'] },
  practice: { options: ['teacher', 'friends', 'apps', 'none'], skippable: true },
  app: { options: ['tandem', 'hellotalk', 'tutor', 'duolingo', 'ai', 'other'], skippable: true },
  help: { options: ['words', 'questions', 'both', 'nothing'] },
  notify: { options: ['yes', 'no'] }
}
const BRAND_LABELS = { tandem: 'Tandem', hellotalk: 'HelloTalk', duolingo: 'Duolingo' }
const MIN_ACCOUNT_AGE_MS = 3 * 24 * 60 * 60 * 1000

const { t, locale } = useI18n()
const { $track } = useNuxtApp()
const route = useRoute()
const authStore = userAuthStore()
const eventModalState = useState('eventModalState', () => 'pending')

const active = ref(false)
const step = ref('intro')
const appOther = ref('')
const comment = ref('')
const answers = reactive({ want: null, practice: null, app: null, help: null, notify: null })

const isPreview = computed(() => import.meta.dev && route.query.survey === 'rooms')
const isQuestion = computed(() => step.value in QUESTIONS)
const hasAppStep = computed(() => answers.practice === 'apps')
const stepsTotal = computed(() => (hasAppStep.value ? 5 : 4))
const stepNumber = computed(() => {
  const order = hasAppStep.value
      ? ['want', 'practice', 'app', 'help', 'notify']
      : ['want', 'practice', 'help', 'notify']
  return order.indexOf(step.value) + 1
})

const isEligible = computed(() => {
  if (!authStore.uid) return false
  if (isPreview.value) return true
  if (authStore.speakingRoomsSurvey || !authStore.germanLevel) return false
  if (eventModalState.value !== 'none') return false
  const registered = authStore.registeredAt ? new Date(authStore.registeredAt).getTime() : NaN
  return Date.now() - registered >= MIN_ACCOUNT_AGE_MS
})

watch(isEligible, (eligible) => {
  if (!eligible || active.value) return
  active.value = true
  $track?.('speaking_survey_shown')
}, { immediate: true })

watch(active, (open) => {
  if (process.client) document.body.style.overflow = open ? 'hidden' : ''
})

onUnmounted(() => {
  if (process.client && active.value) document.body.style.overflow = ''
})

function optionLabel(option) {
  return BRAND_LABELS[option] || t(`speakingSurvey.${step.value}.${option}`)
}

function save(status) {
  return authStore.saveSpeakingRoomsSurvey({
    status,
    ...answers,
    appOther: answers.app === 'other' ? appOther.value.trim().slice(0, 60) : null,
    comment: comment.value.trim().slice(0, 500) || null,
    locale: locale.value,
    platform: Capacitor.getPlatform()
  })
}

function goNext() {
  if (step.value === 'want') {
    if (answers.want === 'no') return finish()
    step.value = 'practice'
  } else if (step.value === 'practice') {
    step.value = hasAppStep.value ? 'app' : 'help'
  } else if (step.value === 'app') {
    step.value = 'help'
  } else if (step.value === 'help') {
    step.value = 'notify'
  } else {
    finish()
  }
}

function finish() {
  $track?.('speaking_survey_finished')
  save('done')
  step.value = 'comment'
}

function handleCommentSubmit() {
  if (!comment.value.trim()) return handleCommentSkip()
  $track?.('speaking_survey_comment_sent')
  save('done')
  step.value = 'thanks'
}

function handleCommentSkip() {
  comment.value = ''
  $track?.('speaking_survey_comment_skipped')
  step.value = 'thanks'
}

function handleStart() {
  $track?.('speaking_survey_started')
  step.value = 'want'
}

function handleSkipAll() {
  $track?.('speaking_survey_skipped')
  save('skipped')
  active.value = false
}

function handleClose() {
  $track?.('speaking_survey_closed')
  save('closed')
  active.value = false
}

function handleAnswer(option) {
  answers[step.value] = option
  $track?.(`speaking_survey_${step.value}_${option}`)
  if (step.value === 'app' && option === 'other') return
  goNext()
}

function handleSkipStep() {
  answers[step.value] = null
  $track?.(`speaking_survey_${step.value}_skipped`)
  goNext()
}

function handleOtherSubmit() {
  goNext()
}
</script>

<style scoped>
.survey-overlay {
  position: fixed;
  inset: 0;
  background: rgba(30, 39, 46, 0.8);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  z-index: 999999;
}

.survey {
  background: var(--bgModal);
  padding: 22px 24px calc(30px + env(safe-area-inset-bottom, 0px));
  border-radius: 20px 20px 0 0;
  border-top: 3px solid whitesmoke;
  width: 100%;
  max-width: 768px;
  max-height: 92dvh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.survey__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  margin-bottom: 10px;
}

.survey__progress {
  font-weight: 800;
  font-size: 14px;
  color: var(--title);
  opacity: 0.6;
}

.survey__close {
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 50%;
  background: rgba(128, 128, 128, 0.18);
  color: var(--title);
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
}

.survey__icon {
  font-size: 60px;
  line-height: 1;
  margin-top: 8px;
}

.survey__title {
  padding: 16px 10px 8px;
  font-weight: 900;
  font-size: 22px;
  color: var(--title);
}

.survey__text {
  font-weight: 600;
  font-size: 15px;
  line-height: 1.45;
  color: var(--title);
  opacity: 0.85;
  margin-bottom: 22px;
}

.survey__question {
  font-weight: 900;
  font-size: 19px;
  line-height: 1.35;
  color: var(--title);
  margin-bottom: 18px;
}

.survey__options {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  margin-bottom: 14px;
}

.survey__option {
  width: 100%;
  padding: 14px 16px;
  border-radius: 16px;
  border: 2px solid rgba(128, 128, 128, 0.35);
  background: none;
  color: var(--title);
  font-family: "Nunito", sans-serif;
  font-weight: 800;
  font-size: 16px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}

.survey__option--active {
  border-color: #2b6be2;
  background: rgba(43, 107, 226, 0.15);
}

.survey__other {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  margin-bottom: 14px;
}

.survey__input {
  width: 100%;
  padding: 13px 16px;
  border-radius: 16px;
  border: 2px solid rgba(128, 128, 128, 0.35);
  background: none;
  color: var(--title);
  font-family: "Nunito", sans-serif;
  font-weight: 700;
  font-size: 16px;
}

.survey__textarea {
  resize: none;
  margin-bottom: 16px;
  text-align: start;
  line-height: 1.4;
}

.survey__input:focus {
  outline: none;
  border-color: #2b6be2;
}

.survey__actions {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
}

.survey__btn {
  width: 100%;
  padding: 14px;
  border-radius: 36px;
  border: none;
  font-family: "Nunito", sans-serif;
  font-weight: 900;
  font-size: 17px;
  cursor: pointer;
  transition: transform 0.1s, box-shadow 0.1s;
}

.survey__btn--primary {
  background: #2b6be2;
  color: white;
  box-shadow: 0 5px 0 #2959b0;
  text-transform: uppercase;
}

.survey__btn--primary:active {
  transform: translateY(4px);
  box-shadow: 0 0 0 transparent;
}

.survey__btn--ghost {
  background: none;
  color: var(--title);
  opacity: 0.7;
}

.survey-fade-enter-active,
.survey-fade-leave-active {
  transition: opacity 0.2s ease-out;
}

.survey-fade-enter-from,
.survey-fade-leave-to {
  opacity: 0;
}

.survey-fade-enter-active .survey,
.survey-fade-leave-active .survey {
  transition: transform 0.2s ease-out;
}

.survey-fade-enter-from .survey,
.survey-fade-leave-to .survey {
  transform: translateY(100%);
}

@media (min-width: 768px) {
  .survey-overlay {
    align-items: center;
  }

  .survey {
    max-width: 460px;
    padding-bottom: 30px;
    border-radius: 24px;
    border: 3px solid whitesmoke;
  }
}
</style>
