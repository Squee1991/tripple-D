<template>
  <div class="dialogue" :dir="locale === 'ar' ? 'rtl' : 'ltr'">
    <header class="dialogue__header">
      <button class="btn-icon-back" type="button" @click="backToLand">
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none"
             stroke="grey" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
          <line x1="19" y1="12" x2="5" y2="12"></line>
          <polyline points="12 19 5 12 12 5"></polyline>
        </svg>
      </button>
      <h1 class="dialogue__title">{{ t('hedgehogDialogue.title') }}</h1>
    </header>

    <div v-if="phase !== 'intro'" class="progress">
      <div class="progress__fill" :style="{ width: `${progress}%` }"/>
    </div>

    <div v-if="phase === 'intro'" class="intro">
      <svg class="intro__art" viewBox="0 0 120 110" aria-hidden="true">
        <ellipse cx="60" cy="103" rx="40" ry="6" fill="rgba(0, 0, 0, 0.25)"/>
        <g class="intro__bubble intro__bubble--back">
          <path d="M14 14h56a10 10 0 0 1 10 10v26a10 10 0 0 1-10 10H34l-12 11v-11h-8A10 10 0 0 1 4 50V24a10 10 0 0 1 10-10z"
                fill="#ffb02e" stroke="#d97f00" stroke-width="4" stroke-linejoin="round"/>
          <path d="M14 18h56a6 6 0 0 1 6 6v4H8v-4a6 6 0 0 1 6-6z" fill="#fff" opacity="0.3"/>
          <circle class="intro__dot" cx="26" cy="37" r="5" fill="#fff"/>
          <circle class="intro__dot" cx="42" cy="37" r="5" fill="#fff"/>
          <circle class="intro__dot" cx="58" cy="37" r="5" fill="#fff"/>
        </g>
        <g class="intro__bubble intro__bubble--front">
          <path d="M50 42h56a10 10 0 0 1 10 10v26a10 10 0 0 1-10 10h-8v11l-12-11H50a10 10 0 0 1-10-10V52a10 10 0 0 1 10-10z"
                fill="#fff" stroke="#c99a5b" stroke-width="4" stroke-linejoin="round"/>
          <path d="M50 46h56a6 6 0 0 1 6 6v20H44V52a6 6 0 0 1 6-6z" fill="#fff7e8"/>
          <circle class="intro__dot intro__dot--late" cx="62" cy="65" r="5" fill="#c99a5b"/>
          <circle class="intro__dot intro__dot--late" cx="78" cy="65" r="5" fill="#c99a5b"/>
          <circle class="intro__dot intro__dot--late" cx="94" cy="65" r="5" fill="#c99a5b"/>
        </g>
      </svg>
      <div class="intro__heading">
        <span v-if="scene && region" class="intro__label">{{ t(region.name) }}</span>
        <h2 class="intro__land">{{ introTitle }}</h2>
        <p class="intro__text">{{ introText }}</p>
      </div>
      <section v-if="scene" class="plan">
        <h3 class="plan__title">{{ t('hedgehogDialogue.planTitle') }}</h3>
        <ol class="plan__steps">
          <li v-for="(step, index) in scene.steps" :key="index" class="plan__step">
            <span class="plan__number">{{ index + 1 }}</span>
            <span class="plan__text">{{ step[language] }}</span>
          </li>
        </ol>
      </section>
      <p class="intro__tip">
        <img :src="Microphone" alt="" class="intro__tip-icon">
        <span>{{ t('hedgehogDialogue.pauseTip') }}</span>
      </p>
      <p v-if="isLimitReached" class="dialogue__error">{{ t('hedgehogDialogue.dailyLimit') }}</p>
      <button type="button" class="dialogue__primary" :disabled="!script || isLimitReached" @click="startDialogue">
        {{ t('hedgehogDialogue.start') }}
      </button>
    </div>

    <div v-else-if="phase === 'finished'" class="finish" :class="{ 'finish--recap': mistakes.length }">
      <div class="finish__stars">
        <svg v-for="star in 3" :key="star" class="finish__star" :class="{ 'finish__star--on': star <= stars }"
             viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/>
        </svg>
      </div>
      <h2 class="finish__title">{{ t('hedgehogDialogue.finishTitle') }}</h2>
      <p class="finish__text">
        {{ t('hedgehogDialogue.finishScore', { correct: correctCount, total: script.lines.length }) }}
      </p>
      <section v-if="mistakes.length" class="recap">
        <h3 class="recap__title">{{ t('hedgehogDialogue.recapTitle') }}</h3>
        <p class="recap__text">{{ t('hedgehogDialogue.recapText') }}</p>
        <div v-for="mistake in mistakes" :key="mistake.correction" class="recap__item" :class="{ 'recap__item--done': mistake.isRepeated }">
          <div class="recap__phrases">
            <span class="recap__heard" dir="ltr">{{ mistake.heard }}</span>
            <span class="recap__correction" dir="ltr">{{ mistake.correction }}</span>
          </div>
          <button
              type="button"
              class="bubble__speaker"
              :disabled="recognition.isListening.value || voice.isSpeaking.value"
              :aria-label="t('hedgehogDialogue.replay')"
              @click="voice.speak([mistake.correction])"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/>
            </svg>
          </button>
          <button
              type="button"
              class="recap__mic"
              :class="{ 'recap__mic--recording': activeMistake === mistake.correction }"
              :disabled="Boolean(activeMistake) && activeMistake !== mistake.correction"
              :aria-label="t('hedgehogDialogue.tapToTalk')"
              @click="repeatMistake(mistake)"
          >
            <svg v-if="mistake.isRepeated" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="5 13 10 18 19 7"/>
            </svg>
            <img v-else :src="Microphone" alt="" class="recap__mic-icon">
          </button>
        </div>
        <p v-if="errorText" class="dialogue__error">{{ errorText }}</p>
      </section>
      <button type="button" class="dialogue__primary" @click="backToLand">{{ t('hedgehogDialogue.backToLand') }}</button>
      <p v-if="isLimitReached" class="dialogue__error">{{ t('hedgehogDialogue.dailyLimit') }}</p>
      <button v-else type="button" class="dialogue__secondary" :disabled="Boolean(activeMistake)" @click="startDialogue">{{ t('hedgehogDialogue.again') }}</button>
    </div>

    <template v-else>
      <div ref="chat" class="chat">
        <TransitionGroup name="message">
          <div
              v-for="message in messages"
              :key="message.id"
              class="message"
              :class="message.from === 'partner' ? 'message--partner' : 'message--me'"
          >
            <div v-if="message.from === 'partner'" class="bubble bubble--partner">
              <div class="bubble__row">
                <span class="bubble__text">{{ message.text }}</span>
                <button
                    v-if="message.id === lastPartnerId"
                    type="button"
                    class="bubble__speaker"
                    :aria-label="t('hedgehogDialogue.replay')"
                    @click="replay"
                >
                  <span v-if="voice.isSpeaking.value" class="sound" aria-hidden="true">
                    <span v-for="bar in 3" :key="bar" class="sound__bar"/>
                  </span>
                  <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/>
                  </svg>
                </button>
              </div>
              <span class="bubble__translation">{{ message.translation }}</span>
            </div>

            <template v-else>
              <div class="bubble bubble--me" :class="{ 'bubble--wrong': !message.correct }">
                <span class="bubble__text">{{ message.heard }}</span>
              </div>
              <div v-if="message.correction || message.feedback" class="note" :class="{ 'note--good': message.correct }">
                <span v-if="message.correction" class="note__correction">{{ message.correction }}</span>
                <span v-if="message.feedback" class="note__feedback">{{ message.feedback }}</span>
              </div>
            </template>
          </div>

          <div v-if="isPartnerTyping" key="partner-typing" class="message message--partner">
            <div class="bubble bubble--partner bubble--typing" aria-hidden="true">
              <span v-for="dot in 3" :key="dot" class="typing__dot typing__dot--partner"/>
            </div>
          </div>

          <div v-if="phase === 'thinking'" key="thinking" class="message message--me">
            <div class="bubble bubble--me bubble--typing" aria-hidden="true">
              <span v-for="dot in 3" :key="dot" class="typing__dot"/>
            </div>
          </div>
        </TransitionGroup>
      </div>

      <div v-if="isHintOpen && currentLine" class="hint">
        <span v-if="!repeatTarget" class="hint__label">{{ t('hedgehogDialogue.hintExample') }}</span>
        <span class="hint__de">{{ repeatTarget || currentLine.example }}</span>
        <span v-if="!repeatTarget" class="hint__tr">{{ currentLine.exampleTranslation[language] }}</span>
      </div>

      <p v-if="errorText" class="dialogue__error">{{ errorText }}</p>

      <footer class="controls">
        <button
            type="button"
            class="controls__hint"
            :class="{ 'controls__hint--open': isHintOpen }"
            :disabled="phase !== 'user'"
            :aria-label="t('hedgehogDialogue.hint')"
            @click="isHintOpen = !isHintOpen"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"
               stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>
          </svg>
        </button>
        <button
            type="button"
            class="controls__mic"
            :class="{ 'controls__mic--recording': recognition.isListening.value }"
            :disabled="phase !== 'user'"
            :aria-label="t('hedgehogDialogue.tapToTalk')"
            @click="talk"
        >
          <img :src="Microphone" alt="" class="controls__mic-icon">
        </button>
        <span class="controls__status">{{ statusText }}</span>
      </footer>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { useSpeechRecognition } from '~/composables/useSpeechRecognition.js'
import { useHedgehogVoice } from '~/composables/useHedgehogVoice.js'
import { useDialogueStore } from '~/store/dialogueStore.js'
import { userAuthStore } from '~/store/authStore.js'
import { regions } from '~/utils/regions.js'
import { compareSpokenPhrase, isWholePhraseSaid } from '~/utils/speechMatch.js'
import { DIALOGUE_REACTIONS } from '~/utils/dialogueReactions.js'
import { vibrateTap, vibrateError } from '~/utils/haptics.js'
import Microphone from '~/assets/images/microphone.svg'

definePageMeta({ robots: { index: false, follow: false } })

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const dialogueStore = useDialogueStore()
const authStore = userAuthStore()
const recognition = useSpeechRecognition()
const voice = useHedgehogVoice()

const script = ref(null)
const phase = ref('intro')
const messages = ref([])
const chat = ref(null)
const lineIndex = ref(0)
const attempts = ref(0)
const repeatTarget = ref('')
const correctCount = ref(0)
const answeredLines = ref([])
const isHintOpen = ref(false)
const errorText = ref('')
const isLimitReached = ref(false)
const isPartnerTyping = ref(false)
const recentReactions = ref([])
const mistakes = ref([])
const activeMistake = ref('')
let messageId = 0
let voicePreparation = null

const MAX_ATTEMPTS = 3
const LOOK_AHEAD = 2
const OPENING_REACTION_WORDS = 3
const REPEAT_MATCH_SHARE = 0.5

const regionId = computed(() => String(route.query.region || ''))
const region = computed(() => Object.values(regions).flat().find(item => item.id === regionId.value))
const language = computed(() => locale.value.split('-')[0])
const scene = computed(() => script.value?.scene || null)
const introTitle = computed(() => scene.value?.title[language.value] || (region.value ? t(region.value.name) : ''))
const introText = computed(() => scene.value?.text[language.value] || t('hedgehogDialogue.intro'))
const currentLine = computed(() => script.value?.lines[lineIndex.value] || null)
const lastPartnerId = computed(() => [...messages.value].reverse().find(message => message.from === 'partner')?.id)

const progress = computed(() => {
  if (!script.value) return 0
  if (phase.value === 'finished') return 100
  return (lineIndex.value / script.value.lines.length) * 100
})

const stars = computed(() => {
  const total = script.value?.lines.length || 1
  const share = correctCount.value / total
  if (share >= 0.8) return 3
  if (share >= 0.5) return 2
  return 1
})

const statusText = computed(() => {
  if (recognition.isListening.value) return t('hedgehogDialogue.listening')
  if (phase.value === 'thinking') return t('hedgehogDialogue.thinking')
  if (voice.isSpeaking.value) return t('hedgehogDialogue.speaking')
  if (phase.value === 'user') return t('hedgehogDialogue.tapToTalk')
  return ''
})

const scrollDown = async () => {
  await nextTick()
  chat.value?.scrollTo({ top: chat.value.scrollHeight, behavior: 'smooth' })
}

const addMessage = (message) => {
  messageId += 1
  messages.value.push({ id: messageId, ...message })
  scrollDown()
}

const partnerSays = async ({ reactions = [], withQuestion = true } = {}) => {
  phase.value = 'partner'
  isHintOpen.value = false
  const line = currentLine.value
  const spokenReactions = reactions.map(key => DIALOGUE_REACTIONS[key]).filter(Boolean)
  const speech = [...spokenReactions.map(reaction => reaction.german), withQuestion ? line.hedgehog : ''].filter(Boolean)
  const translation = [
    ...spokenReactions.map(reaction => reaction.translation[language.value]),
    withQuestion ? line.translation[language.value] : ''
  ].filter(Boolean).join(' ')
  isPartnerTyping.value = true
  scrollDown()
  await voice.speak(speech, () => {
    isPartnerTyping.value = false
    addMessage({ from: 'partner', text: speech.join(' '), translation, speech })
  })
  phase.value = 'user'
}

const replay = () => {
  if (phase.value !== 'user' || voice.isSpeaking.value) return
  const last = messages.value.find(message => message.id === lastPartnerId.value)
  if (last) voice.speak(last.speech)
}

const startDialogue = async () => {
  if (!dialogueStore.hasDialoguesLeft()) {
    isLimitReached.value = true
    return
  }
  vibrateTap()
  voice.stop()
  dialogueStore.countDialogue()
  messages.value = []
  lineIndex.value = 0
  attempts.value = 0
  repeatTarget.value = ''
  correctCount.value = 0
  answeredLines.value = []
  recentReactions.value = []
  mistakes.value = []
  errorText.value = ''
  phase.value = 'partner'
  isPartnerTyping.value = true
  await voicePreparation
  await partnerSays()
}

const finishDialogue = async (isServerLimitReached = false) => {
  phase.value = 'finished'
  isLimitReached.value = isServerLimitReached || !dialogueStore.hasDialoguesLeft()
  correctCount.value = Math.min(correctCount.value, script.value.lines.length)
  await dialogueStore.saveResult(regionId.value, correctCount.value, script.value.lines.length)
}

const openLinesAhead = () => [...script.value.lines.keys()]
  .filter(index => index > lineIndex.value && !answeredLines.value.includes(index))
  .slice(0, LOOK_AHEAD)

const checkAnswer = async (transcripts) => {
  const hedgehogDialogue = httpsCallable(getFunctions(undefined, 'us-central1'), 'hedgehogDialogue')
  const nextLines = openLinesAhead().map(index => ({
    question: script.value.lines[index].hedgehog,
    expect: script.value.lines[index].expect
  }))
  const response = await hedgehogDialogue({
    regionId: regionId.value,
    transcripts,
    question: currentLine.value.hedgehog,
    expect: currentLine.value.expect,
    nextLines,
    level: script.value.level,
    context: script.value.context,
    recentReactions: recentReactions.value,
    userLocale: language.value
  })
  if (response.data?.error) throw new Error(response.data.error)
  return response.data
}

const checkRepeat = (transcripts) => {
  const comparison = compareSpokenPhrase(repeatTarget.value, transcripts)
  return {
    heard: comparison.transcript,
    isRepeat: comparison.isCorrect || comparison.matchedCount / comparison.words.length >= REPEAT_MATCH_SHARE,
    correct: comparison.isCorrect,
    correction: comparison.isCorrect ? '' : repeatTarget.value,
    feedback: ''
  }
}

const moveOn = async (reactions, answers = []) => {
  attempts.value = 0
  repeatTarget.value = ''
  let nextIndex = lineIndex.value + 1
  while (answeredLines.value.includes(nextIndex)) nextIndex++
  if (nextIndex >= script.value.lines.length) {
    await finishDialogue()
    return
  }
  lineIndex.value = nextIndex
  const line = currentLine.value.hedgehog
  const openingReactions = startsWithReaction(line) ? [] : reactions
  const openAnswers = answers.filter(key => !DIALOGUE_REACTIONS[key]?.coveredBy?.test(line))
  await partnerSays({ reactions: [...openAnswers, ...openingReactions] })
}

const startsWithReaction = (text) => {
  const firstSentence = text.match(/^[^.!?]*[.!?]/)?.[0] || ''
  return firstSentence.endsWith('!') && firstSentence.split(/\s+/).length <= OPENING_REACTION_WORDS
}

const stayOnLine = async (reactions, withQuestion) => {
  attempts.value += 1
  vibrateError()
  if (attempts.value >= MAX_ATTEMPTS) {
    await moveOn([])
    return
  }
  await partnerSays({ reactions, withQuestion })
}

const handleRepeat = async (result) => {
  if (result.correct) await moveOn(['richtig'])
  else await stayOnLine(['nochEinmal'], false)
}

const handleAnswer = async (result) => {
  repeatTarget.value = ''
  if (result.action === 'next') {
    const openAhead = openLinesAhead()
    const ahead = (result.answeredAhead || []).map(offset => openAhead[offset - 1]).filter(index => index !== undefined)
    answeredLines.value = [...answeredLines.value, ...ahead]
    if (attempts.value === 0) correctCount.value += 1 + ahead.length
    if (result.reaction) recentReactions.value = [...recentReactions.value, result.reaction].slice(-3)
    await moveOn([result.reaction].filter(Boolean), [result.answer].filter(Boolean))
    return
  }
  if (result.action === 'retry') {
    repeatTarget.value = result.correction
    await stayOnLine(['fast'], false)
    return
  }
  if (result.action === 'longer') {
    await stayOnLine(['ganzerSatz'], false)
    isHintOpen.value = phase.value === 'user'
    return
  }
  await stayOnLine([result.reaction], true)
}

const showAnswer = (result) => {
  addMessage({
    from: 'me',
    heard: result.heard || '…',
    correction: result.correction,
    feedback: result.feedback,
    correct: result.correct
  })
}

const rememberMistake = ({ heard, correction }) => {
  if (!correction || mistakes.value.some(mistake => mistake.correction === correction)) return
  mistakes.value.push({ heard, correction, isRepeated: false })
}

const repeatMistake = async (mistake) => {
  if (activeMistake.value) {
    await recognition.stop()
    return
  }
  errorText.value = ''
  voice.stop()
  vibrateTap()
  activeMistake.value = mistake.correction
  const transcripts = await listenToStudent(mistake.correction)
  activeMistake.value = ''
  if (!transcripts.length) return
  mistake.isRepeated = compareSpokenPhrase(mistake.correction, transcripts).isCorrect
  if (mistake.isRepeated) return
  vibrateError()
  errorText.value = t('questSpeaking.almost')
}

const listenToStudent = async (expectedPhrase = '') => {
  if (!await recognition.isSupported()) {
    errorText.value = t('questSpeaking.unavailable')
    return []
  }
  if (!await recognition.askPermission()) {
    errorText.value = t('questSpeaking.permission')
    return []
  }
  const transcripts = await recognition.listen(expectedPhrase ? variants => isWholePhraseSaid(expectedPhrase, variants) : null)
  if (!transcripts.length) {
    errorText.value = t(recognition.failure.value ? `questSpeaking.${recognition.failure.value}` : 'hedgehogDialogue.tooShort')
  }
  return transcripts
}

const talk = async () => {
  if (recognition.isListening.value) {
    await recognition.stop()
    return
  }
  errorText.value = ''
  isHintOpen.value = false
  vibrateTap()

  const transcripts = await listenToStudent(repeatTarget.value)
  if (!transcripts.length) return

  if (repeatTarget.value) {
    const result = checkRepeat(transcripts)
    if (result.isRepeat) {
      showAnswer(result)
      await handleRepeat(result)
      return
    }
  }

  phase.value = 'thinking'
  scrollDown()
  try {
    const result = await checkAnswer(transcripts)
    showAnswer(result)
    rememberMistake(result)
    await handleAnswer(result)
  } catch (error) {
    if (error.message === 'LIMIT_REACHED') {
      await finishDialogue(true)
      return
    }
    console.error(error)
    errorText.value = t('hedgehogDialogue.error')
    phase.value = 'user'
  }
}

const backToLand = () => {
  router.push(region.value ? `/location/${region.value.pathTo}` : '/')
}

onMounted(async () => {
  if (!dialogueStore.hasDialogue(regionId.value) || !dialogueStore.isDialogueAllowed(regionId.value, authStore.isPremium)) {
    router.replace(region.value ? `/location/${region.value.pathTo}` : '/')
    return
  }
  await dialogueStore.loadUserProgress()
  isLimitReached.value = !dialogueStore.hasDialoguesLeft()
  try {
    const response = await fetch(`/dialogues/${regionId.value}.json`)
    script.value = await response.json()
    voicePreparation = voice.prepareVoice([
      ...script.value.lines.map(line => line.hedgehog),
      ...Object.values(DIALOGUE_REACTIONS).map(reaction => reaction.german)
    ])
  } catch (error) {
    console.error(error)
  }
})

onBeforeUnmount(() => {
  recognition.stop()
  voice.stop()
})
</script>

<style scoped>
.dialogue {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  max-width: 640px;
  margin: 0 auto;
  padding: 6px 16px calc(12px + env(safe-area-inset-bottom));
  font-family: "Nunito", sans-serif;
  color: var(--titleColor);
}

.dialogue__header {
  display: flex;
  align-items: center;
  gap: 15px;
  margin: -6px -6px 0;
  padding: 5px 0 15px;
}

.dialogue__title {
  flex: 1;
  font-size: 23px;
  color: var(--title);
  text-shadow: 0 1px var(--title);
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

.progress {
  height: 8px;
  margin: 6px 0 10px;
  border-radius: 4px;
  background: rgba(127, 127, 127, 0.25);
  overflow: hidden;
}

.progress__fill {
  height: 100%;
  border-radius: 4px;
  background: linear-gradient(180deg, #7ee33a, #58cc02);
  box-shadow: inset 0 -2px 0 rgba(0, 0, 0, 0.12);
  transition: width 0.5s ease;
}

.intro {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: 1;
  gap: 16px;
  min-height: 0;
  padding: 10px 0 8px;
  overflow-y: auto;
  scrollbar-width: none;
  text-align: center;
}

.intro > * {
  flex-shrink: 0;
}

.intro > :first-child {
  margin-top: auto;
}

.intro > :last-child {
  margin-bottom: auto;
}

.intro__art {
  width: 116px;
  height: 106px;
  overflow: visible;
  animation: intro-pop 0.4s ease both;
}

.intro__bubble {
  transform-box: fill-box;
  animation: talk-float 3s ease-in-out infinite;
}

.intro__bubble--back {
  transform-origin: 20% 100%;
}

.intro__bubble--front {
  transform-origin: 80% 100%;
  animation-delay: -1.5s;
}

.intro__dot {
  transform-box: fill-box;
  transform-origin: center;
  animation: talk-dot 1.5s ease-in-out infinite;
}

.intro__dot:nth-of-type(2) {
  animation-delay: 0.2s;
}

.intro__dot:nth-of-type(3) {
  animation-delay: 0.4s;
}

.intro__dot--late {
  animation-delay: 0.75s;
}

.intro__dot--late:nth-of-type(2) {
  animation-delay: 0.95s;
}

.intro__dot--late:nth-of-type(3) {
  animation-delay: 1.15s;
}

@keyframes talk-float {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  50% { transform: translateY(-4px) rotate(-2deg); }
}

@keyframes talk-dot {
  0%, 60%, 100% { transform: translateY(0); opacity: 0.55; }
  30% { transform: translateY(-4px); opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .intro__bubble,
  .intro__dot {
    animation: none;
  }
}

@media (max-height: 700px) {
  .intro {
    gap: 10px;
  }

  .intro__art {
    width: 68px;
    height: 62px;
  }
}

.intro__heading {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.intro__label {
  padding: 3px 12px;
  border-radius: 20px;
  background: rgba(255, 176, 46, 0.18);
  color: #ffa412;
  font-size: 12px;
  font-weight: 900;
}

.intro__land {
  font-size: 24px;
  font-weight: 900;
  line-height: 1.15;
  color: var(--title);
}

.intro__text {
  max-width: 340px;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.4;
  opacity: 0.8;
}

.intro__tip {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  max-width: 340px;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.35;
  text-align: start;
  opacity: 0.75;
}

.intro__tip-icon {
  width: 30px;
  height: 30px;
  flex-shrink: 0;
}

.plan {
  width: 100%;
  max-width: 340px;
  padding: 12px 14px 14px;
  border-radius: 20px;
  background: #fff;
  box-shadow: 0 4px 0 #dcd7f5;
  color: #1e272e;
  text-align: start;
}

.plan__title {
  margin-bottom: 10px;
  font-size: 15px;
  font-weight: 900;
}

.plan__steps {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.plan__step {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
}

.plan__step:not(:last-child)::after {
  content: '';
  position: absolute;
  top: calc(50% + 13px);
  bottom: calc(-50% - 12px + 13px);
  inset-inline-start: 12px;
  width: 2px;
  background: #dcd7f5;
}

.plan__number {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: #6c5ce7;
  color: #fff;
  font-size: 13px;
  font-weight: 900;
}

.plan__text {
  font-size: 14px;
  font-weight: 800;
  line-height: 1.3;
}

.chat {
  display: flex;
  flex-direction: column;
  flex: 1;
  gap: 8px;
  min-height: 0;
  padding: 6px 2px 12px;
  overflow-y: auto;
  scrollbar-width: none;
}

.message {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 82%;
}

.message--partner {
  align-self: flex-start;
  align-items: flex-start;
}

.message--me {
  align-self: flex-end;
  align-items: flex-end;
}

.bubble {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 12px;
  border-radius: 16px;
  font-size: 15px;
  font-weight: 800;
  line-height: 1.3;
  text-align: start;
}

.bubble--partner {
  align-self: flex-start;
  border-bottom-left-radius: 4px;
  background: #fff;
  box-shadow: 0 3px 0 #dcd7f5;
  color: #1e272e;
}

.bubble--me {
  align-self: flex-end;
  border-bottom-right-radius: 4px;
  background: linear-gradient(180deg, #8c7cf0, #6c5ce7);
  box-shadow: 0 3px 0 #4b3db8;
  color: #fff;
}

.bubble--wrong {
  background: linear-gradient(180deg, #ffbf4d, #ffa412);
  box-shadow: 0 3px 0 #d17f00;
}

.bubble__row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.bubble__text {
  flex: 1;
  font-size: 16px;
  font-weight: 800;
}

.bubble__translation {
  font-size: 12px;
  font-weight: 700;
  opacity: 0.55;
}

.bubble__speaker {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 9px;
  background: #6c5ce7;
  box-shadow: 0 2px 0 #4b3db8;
  color: #fff;
  cursor: pointer;
}

.bubble__speaker:active {
  transform: translateY(2px);
  box-shadow: 0 1px 0 #4b3db8;
}

.bubble--typing {
  flex-direction: row;
  gap: 6px;
  padding: 11px 14px;
}

.typing__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #fff;
  animation: typing 1s ease-in-out infinite;
}

.typing__dot--partner {
  background: #6c5ce7;
}

.typing__dot:nth-child(2) {
  animation-delay: 0.15s;
}

.typing__dot:nth-child(3) {
  animation-delay: 0.3s;
}

.sound {
  display: flex;
  align-items: center;
  gap: 3px;
  height: 13px;
}

.sound__bar {
  width: 3px;
  height: 100%;
  border-radius: 2px;
  background: #fff;
  animation: sound-bar 0.8s ease-in-out infinite alternate;
}

.sound__bar:nth-child(2) {
  animation-delay: 0.2s;
}

.sound__bar:nth-child(3) {
  animation-delay: 0.4s;
}

.note {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 5px 10px;
  border-radius: 10px;
  background: #fff4e0;
  color: #7a4a00;
  text-align: start;
}

.note--good {
  background: #eafbdc;
  color: #2f6b00;
}

.note__correction {
  font-size: 13px;
  font-weight: 900;
}

.note__feedback {
  font-size: 11.5px;
  font-weight: 700;
}

.hint {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: 8px;
  padding: 7px 12px;
  border-radius: 16px;
  background: #fff8e1;
  border: 2px dashed #ffc800;
  color: #6b3a17;
}

.hint__label {
  font-size: 11px;
  font-weight: 800;
  opacity: 0.6;
}

.hint__de {
  font-size: 14px;
  font-weight: 900;
}

.hint__tr {
  font-size: 12px;
  font-weight: 700;
  opacity: 0.75;
}

.dialogue__error {
  margin-bottom: 8px;
  color: #ff4b4b;
  font-size: 14px;
  font-weight: 800;
  text-align: center;
}

.controls {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border-radius: 22px;
  background: rgba(127, 127, 127, 0.12);
}

.controls__hint {
  justify-self: start;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border: none;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 3px 0 #dcd7f5;
  color: #ffa412;
  cursor: pointer;
}

.controls__hint--open {
  background: #ffc800;
  box-shadow: 0 3px 0 #e5a400;
  color: #fff;
}

.controls__hint:disabled {
  opacity: 0.4;
}

.controls__mic {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 58px;
  height: 58px;
  border: none;
  border-radius: 50%;
  background: linear-gradient(180deg, #8c7cf0, #6c5ce7);
  box-shadow: 0 4px 0 #4b3db8;
  cursor: pointer;
  transition: transform 0.1s, box-shadow 0.1s;
}

.controls__mic:disabled {
  filter: grayscale(1);
  opacity: 0.5;
}

.controls__mic:active:not(:disabled) {
  transform: translateY(4px);
  box-shadow: 0 2px 0 #4b3db8;
}

.controls__mic--recording {
  background: linear-gradient(180deg, #ff7a7a, #ff4b4b);
  box-shadow: 0 4px 0 #c93636;
  animation: mic-pulse 1s ease-in-out infinite;
}

.controls__mic-icon {
  width: 40px;
  height: 40px;
}

.controls__status {
  justify-self: end;
  font-size: 12px;
  font-weight: 800;
  text-align: end;
  opacity: 0.75;
}

.finish {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: 1;
  justify-content: center;
  gap: 16px;
  padding-bottom: 40px;
  text-align: center;
}

.finish--recap {
  justify-content: flex-start;
  min-height: 0;
  padding: 12px 0 10px;
  overflow-y: auto;
  scrollbar-width: none;
}

.finish > * {
  flex-shrink: 0;
}

.recap {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.recap__title {
  font-size: 18px;
  font-weight: 900;
  color: var(--title);
}

.recap__text {
  margin-bottom: 4px;
  font-size: 14px;
  font-weight: 700;
  opacity: 0.7;
}

.recap__item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 3px 0 #dcd7f5;
  color: #1e272e;
}

.recap__item--done {
  background: #eafbdc;
  box-shadow: 0 3px 0 #b9e39a;
}

.recap__phrases {
  display: flex;
  flex-direction: column;
  flex: 1;
  gap: 2px;
  min-width: 0;
  text-align: start;
  overflow-wrap: anywhere;
}

.recap__heard {
  font-size: 13px;
  font-weight: 700;
  text-decoration: line-through;
  opacity: 0.55;
}

.recap__correction {
  font-size: 16px;
  font-weight: 900;
}

.recap__mic {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 50%;
  background: linear-gradient(180deg, #8c7cf0, #6c5ce7);
  box-shadow: 0 3px 0 #4b3db8;
  color: #fff;
  cursor: pointer;
}

.recap__mic:disabled,
.recap .bubble__speaker:disabled {
  opacity: 0.5;
}

.recap__item--done .recap__mic {
  background: #58cc02;
  box-shadow: 0 3px 0 #46a302;
}

.recap__mic.recap__mic--recording {
  background: linear-gradient(180deg, #ff7a7a, #ff4b4b);
  box-shadow: 0 3px 0 #c93636;
  animation: mic-pulse 1s ease-in-out infinite;
}

.recap__mic-icon {
  width: 28px;
  height: 28px;
}

.finish__stars {
  display: flex;
  gap: 8px;
}

.finish__star {
  width: 44px;
  height: 44px;
  fill: rgba(127, 127, 127, 0.35);
}

.finish__star--on {
  fill: #ffc800;
  filter: drop-shadow(0 3px 0 #e5a400);
}

.finish__title {
  font-size: 22px;
  font-weight: 900;
  color: var(--title);
}

.finish__text {
  max-width: 340px;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.4;
}

.dialogue__primary,
.dialogue__secondary {
  width: 100%;
  max-width: 340px;
  padding: 12px;
  border: none;
  border-radius: 34px;
  font-family: "Nunito", sans-serif;
  font-size: 16px;
  font-weight: 900;
  cursor: pointer;
}

.dialogue__primary {
  background: #3b82f6;
  box-shadow: 0 6px 0 #1d4ed8;
  color: #fff;
}

.dialogue__primary:disabled {
  opacity: 0.6;
}

.dialogue__secondary {
  background: rgba(127, 127, 127, 0.16);
  box-shadow: 0 5px 0 rgba(127, 127, 127, 0.3);
  color: var(--titleColor);
}

.dialogue__primary:active,
.dialogue__secondary:active {
  transform: translateY(4px);
  box-shadow: none;
}

.message-enter-active {
  transition: transform 0.3s ease, opacity 0.3s ease;
}

.message-enter-from {
  transform: translateY(14px);
  opacity: 0;
}

@keyframes intro-pop {
  from { transform: translateY(12px); opacity: 0; }
}

@keyframes typing {
  0%, 100% { transform: translateY(0); opacity: 0.5; }
  50% { transform: translateY(-4px); opacity: 1; }
}

@keyframes sound-bar {
  from { transform: scaleY(0.35); }
  to { transform: scaleY(1); }
}

@keyframes mic-pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.06); }
}
</style>
