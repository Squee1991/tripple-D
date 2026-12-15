<template>
  <div class="arena" :style="{ '--tavern': `url(${TavernImage})`, '--surface': `url(${SurfaceImage})`, '--hedgehog': `url(${HedgehogIcon})` }">
    <div v-if="!game" class="arena__loading">Загрузка дуэли...</div>
    <div v-else class="table">
      <button
          v-for="corner in corners"
          :key="corner.id"
          type="button"
          class="corner"
          :class="['corner--' + corner.id, { 'corner--poke': pokedCorner === corner.id }]"
          @click="pokeCorner(corner.id)"
      >
        <span class="corner__gem" :class="'corner__gem--' + corner.id">
          <img v-if="corner.id === 'hedgehog'" class="corner__img" :src="HedgehogIcon" alt="">
          <template v-else>{{ corner.label }}</template>
        </span>
        <span v-if="pokedCorner === corner.id" class="corner__pop">{{ corner.pop }}</span>
      </button>

      <div ref="boardRef" class="board">
        <button class="btn-icon-back board__back" type="button" @click="router.push('/duel')">
          <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none"
               stroke="#374151" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <line x1="19" y1="12" x2="5" y2="12"></line>
            <polyline points="12 19 5 12 12 5"></polyline>
          </svg>
        </button>

        <div class="enemy-hand">
          <span
              v-for="(card, index) in bot.hand"
              :key="card.uid"
              class="card-back enemy-hand__card"
              :style="fanStyle(index, bot.hand.length, 3)"
          ></span>
        </div>

        <div class="deck deck--enemy" :class="{ 'deck--empty': !bot.deck.length }">
          <span v-for="layer in pileLayers(bot.deck.length)" :key="layer" class="card-back deck__card" :style="{ '--layer': layer }"></span>
          <span class="deck__count">{{ bot.deck.length }}</span>
        </div>

        <button
            type="button"
            class="hero hero--enemy"
            data-target="hero"
            :class="{ 'hero--target': isHeroTargetable, 'hero--hit': heroHit.bot }"
            @click="onBotHeroClick"
        >
          <span class="hero__portrait">
            <img class="hero__img" :src="HedgehogIcon" alt="">
          </span>
          <span class="hero__hp">{{ bot.hp }}</span>
          <span class="hero__name">{{ bot.name }}</span>
          <span v-if="heroHit.bot" :key="heroHit.botKey" class="hero__damage">-{{ heroHit.bot }}</span>
        </button>

        <TransitionGroup tag="div" name="summon" class="lane lane--enemy">
          <VBattleMinion
              v-for="card in bot.field"
              :key="card.uid"
              :card="card"
              :targetable="targetCardUids.includes(card.uid)"
              :data-target="card.uid"
              @pick="onBotCardClick"
              @mouseenter="hoveredCard = card"
              @mouseleave="hoveredCard = null"
          />
        </TransitionGroup>

        <div class="midline">
          <div class="scroll">
            <span v-if="showAttackHint" class="scroll__line scroll__line--hint">
              Тяни стрелку от своей карты к врагу, чтобы атаковать
            </span>
            <template v-else>
              <span v-for="(line, index) in game.log.slice(0, 2)" :key="index + line" class="scroll__line">{{ line }}</span>
            </template>
          </div>

          <span class="medallion">
            <span class="medallion__label">Раунд</span>
            <span class="medallion__round">{{ game.round }}</span>
          </span>

          <div class="midline__right">
            <span v-if="isMyTurn" class="timer" :class="{ 'timer--low': isTimeRunningOut }">
              <svg class="timer__ring" viewBox="0 0 36 36">
                <circle class="timer__track" cx="18" cy="18" r="15"/>
                <circle class="timer__progress" cx="18" cy="18" r="15" :style="{ strokeDashoffset: timerOffset }"/>
              </svg>
              <span class="timer__value">{{ secondsLeft }}</span>
            </span>
            <button
                type="button"
                class="end-turn"
                :class="{ 'end-turn--bot': !isMyTurn, 'end-turn--glow': isMyTurn && !hasMovesLeft, 'end-turn--hurry': isTimeRunningOut }"
                :disabled="!isMyTurn"
                @click="finishTurn"
            >
              {{ isMyTurn ? 'Конец хода' : 'Ход ежа' }}
            </button>
          </div>
        </div>

        <TransitionGroup tag="div" name="summon" class="lane lane--mine">
          <VBattleMinion
              v-for="card in player.field"
              :key="card.uid"
              :card="card"
              :ready="isMyTurn && canAttack(card)"
              :selected="selectedAttackerUid === card.uid"
              @pointerdown="onMinionPointerDown($event, card)"
              @mouseenter="hoveredCard = card"
              @mouseleave="hoveredCard = null"
          />
        </TransitionGroup>

        <div class="hero hero--mine" :class="{ 'hero--hit': heroHit.player }">
          <span class="hero__portrait">
            <img v-if="authStore.avatarUrl" class="hero__img" :src="authStore.avatarUrl" alt="">
          </span>
          <span class="hero__hp">{{ player.hp }}</span>
          <span class="hero__name">{{ authStore.name || player.name }}</span>
          <span v-if="heroHit.player" :key="heroHit.playerKey" class="hero__damage">-{{ heroHit.player }}</span>
        </div>

        <div class="deck deck--mine" :class="{ 'deck--empty': !player.deck.length }">
          <span v-for="layer in pileLayers(player.deck.length)" :key="layer" class="card-back deck__card" :style="{ '--layer': layer }"></span>
          <span class="deck__count">{{ player.deck.length }}</span>
        </div>

        <TransitionGroup tag="div" name="draw" class="hand">
          <div
              v-for="(card, index) in player.hand"
              :key="card.uid"
              class="hand__slot"
              :class="{ 'hand__slot--selected': selectedHandUid === card.uid }"
              :style="fanStyle(index, player.hand.length, 1)"
          >
            <VBattleHandCard :card="card" :playable="canPlayNow" @pick="onHandCardClick"/>
          </div>
        </TransitionGroup>

        <transition name="fade">
          <div v-if="previewCard" :key="previewCard.uid" class="preview-slot">
            <VBattleCardPreview :card="previewCard" :is-enemy="isEnemyCard(previewCard)" @close="closePreview"/>
          </div>
        </transition>

        <svg v-if="aim.active && aim.moved" class="aim">
          <defs>
            <marker id="aim-head" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill="#ef4444"/>
            </marker>
          </defs>
          <line :x1="aim.fromX" :y1="aim.fromY" :x2="aim.toX" :y2="aim.toY" class="aim__line" marker-end="url(#aim-head)"/>
          <circle :cx="aim.toX" :cy="aim.toY" r="18" class="aim__ring"/>
        </svg>

        <transition name="fade">
          <div v-if="selectedHandCard" class="picker" @click.self="selectedHandUid = null">
            <span class="picker__title">Какой артикль у «{{ selectedHandCard.de }}»?</span>
            <div class="picker__buttons">
              <button
                  v-for="article in ARTICLES"
                  :key="article"
                  type="button"
                  class="picker__button"
                  :class="'picker__button--' + article"
                  @click="chooseArticle(article)"
              >
                {{ article }}
              </button>
            </div>
          </div>
        </transition>

        <transition name="banner">
          <div v-if="banner" :key="banner.key" class="banner" :class="'banner--' + banner.type">{{ banner.text }}</div>
        </transition>

        <div v-if="game.winner" class="finish">
          <div class="finish__box">
            <img class="finish__img" :src="HedgehogIcon" alt="">
            <span class="finish__title">{{ finishTitle }}</span>
            <button class="finish__button" type="button" @click="startGame">Ещё раз</button>
            <button class="finish__button finish__button--secondary" type="button" @click="router.push('/duel')">К дуэли</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import VBattleMinion from '~/src/components/V-battleMinion.vue'
import VBattleHandCard from '~/src/components/V-battleHandCard.vue'
import VBattleCardPreview from '~/src/components/V-battleCardPreview.vue'
import HedgehogIcon from '~/assets/images/AssistantIcon.png'
import SurfaceImage from '~/assets/images/locations-images/HeroSquare.jpg'
import TavernImage from '~/assets/images/locations-images/HeartyInn.jpg'
import { userBattleStore } from '~/store/BattleStore.js'
import { userAuthStore } from '~/store/authStore.js'
import {
  ARTICLES, buildDeck, createGame, randomItem, playCard, endTurn, attack, canAttack, canPlay,
  validTargets, botChooseCard, botChooseAttack
} from '~/utils/battleEngine.js'

useSeoMeta({ robots: 'noindex, nofollow' })

const BOT_DELAY = 900
const TURN_SECONDS = 45
const LOW_TIME_SECONDS = 15
const TIMER_LENGTH = 2 * Math.PI * 15
const CORNER_POKE_MS = 1200

const router = useRouter()
const battleStore = userBattleStore()
const authStore = userAuthStore()

const game = ref(null)
const selectedHandUid = ref(null)
const selectedAttackerUid = ref(null)
const inspected = ref(null)
const hoveredCard = ref(null)
const banner = ref(null)
const secondsLeft = ref(TURN_SECONDS)
const heroHit = reactive({ player: 0, bot: 0, playerKey: 0, botKey: 0 })
const boardRef = ref(null)
const aim = reactive({ active: false, moved: false, wasSelected: false, fromX: 0, fromY: 0, toX: 0, toY: 0, startX: 0, startY: 0 })
let isLeaving = false
let bannerTimer = null
let turnTimer = null
const heroTimers = {}
const corners = [
  { id: 'der', label: 'der', pop: 'der Tisch' },
  { id: 'die', label: 'die', pop: 'die Lampe' },
  { id: 'das', label: 'das', pop: 'das Buch' },
  { id: 'hedgehog', label: '', pop: 'Viel Glück!' }
]
const pokedCorner = ref(null)
let cornerTimer = null

const player = computed(() => game.value.sides.player)
const bot = computed(() => game.value.sides.bot)
const isMyTurn = computed(() => !game.value.winner && game.value.turn === 'player')
const canPlayNow = computed(() => canPlay(game.value, 'player') && player.value.hand.length > 0)
const hasMovesLeft = computed(() => canPlayNow.value || player.value.field.some(canAttack))
const selectedHandCard = computed(() => player.value.hand.find(card => card.uid === selectedHandUid.value) || null)
const targets = computed(() => selectedAttackerUid.value ? validTargets(game.value, 'player') : { cards: [], hero: false })
const targetCardUids = computed(() => targets.value.cards)
const isHeroTargetable = computed(() => targets.value.hero)
const fieldCards = computed(() => [...player.value.field, ...bot.value.field])
const previewCard = computed(() => [hoveredCard.value, inspected.value].find(card => card && fieldCards.value.includes(card)) || null)
const showAttackHint = computed(() => isMyTurn.value && game.value.round <= 3 && !selectedAttackerUid.value && player.value.field.some(canAttack))
const isTimeRunningOut = computed(() => isMyTurn.value && secondsLeft.value <= LOW_TIME_SECONDS)
const timerOffset = computed(() => TIMER_LENGTH * (1 - secondsLeft.value / TURN_SECONDS))

const finishTitle = computed(() => {
  if (game.value.winner === 'player') return 'Победа!'
  if (game.value.winner === 'bot') return 'Поражение'
  return 'Ничья'
})

const wait = (delay) => new Promise(resolve => setTimeout(resolve, delay))

function fanStyle(index, total, spread) {
  const offset = index - (total - 1) / 2
  return {
    '--offset': offset,
    '--lift': Math.abs(offset) * 6 * spread + 'px',
    '--angle': offset * 5 * spread + 'deg',
    '--gaps': Math.max(total - 1, 1),
    zIndex: index + 1
  }
}

function pokeCorner(cornerId) {
  clearTimeout(cornerTimer)
  pokedCorner.value = null
  requestAnimationFrame(() => { pokedCorner.value = cornerId })
  cornerTimer = setTimeout(() => { pokedCorner.value = null }, CORNER_POKE_MS)
}

function isEnemyCard(card) {
  return bot.value.field.includes(card)
}

function closePreview() {
  inspected.value = null
  hoveredCard.value = null
}

function pileLayers(count) {
  return Math.min(count, 5)
}

function showBanner(text, type) {
  clearTimeout(bannerTimer)
  banner.value = { text, type, key: Date.now() }
  bannerTimer = setTimeout(() => { banner.value = null }, 1300)
}

function watchHero(sideKey) {
  watch(() => game.value?.sides[sideKey].hp, (hp, previous) => {
    if (previous === undefined || hp >= previous) return
    heroHit[sideKey] = previous - hp
    heroHit[sideKey + 'Key'] += 1
    clearTimeout(heroTimers[sideKey])
    heroTimers[sideKey] = setTimeout(() => { heroHit[sideKey] = 0 }, 900)
  })
}

watchHero('player')
watchHero('bot')

function stopTurnTimer() {
  clearInterval(turnTimer)
  turnTimer = null
}

function startTurnTimer() {
  stopTurnTimer()
  secondsLeft.value = TURN_SECONDS
  turnTimer = setInterval(() => {
    secondsLeft.value -= 1
    if (secondsLeft.value <= 0) finishTurn()
  }, 1000)
}

watch(
    () => game.value && !game.value.winner && game.value.turn === 'player' ? game.value : null,
    (current) => current ? startTurnTimer() : stopTurnTimer()
)

async function startGame() {
  const [words, spells] = await Promise.all([battleStore.loadWords(), battleStore.loadSpells()])
  const themes = Object.keys(words).filter(key => ARTICLES.every(article => words[key].some(word => word.article === article)))
  const playerTheme = themes.includes(battleStore.selectedTheme) ? battleStore.selectedTheme : randomItem(themes)
  const botTheme = randomItem(themes.filter(key => key !== playerTheme))
  selectedHandUid.value = null
  selectedAttackerUid.value = null
  inspected.value = null
  game.value = createGame(buildDeck(words[playerTheme], spells, battleStore.battleDeck), buildDeck(words[botTheme], spells))
  showBanner('Твой ход', 'turn')
}

function onHandCardClick(card) {
  inspected.value = null
  if (!canPlayNow.value) {
    inspected.value = card
    return
  }
  selectedAttackerUid.value = null
  selectedHandUid.value = selectedHandUid.value === card.uid ? null : card.uid
}

function chooseArticle(article) {
  const result = playCard(game.value, 'player', selectedHandUid.value, article)
  selectedHandUid.value = null
  if (result) showBanner(result.correct ? `${result.card.article} ${result.card.de}` : `Нет! ${result.card.article} ${result.card.de}`, result.correct ? 'good' : 'bad')
}

function boardPoint(event) {
  const rect = boardRef.value.getBoundingClientRect()
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}

function onMinionPointerDown(event, card) {
  inspected.value = card
  if (!isMyTurn.value || !canAttack(card)) return
  const rect = event.currentTarget.getBoundingClientRect()
  const boardRect = boardRef.value.getBoundingClientRect()
  const point = boardPoint(event)
  selectedHandUid.value = null
  aim.wasSelected = selectedAttackerUid.value === card.uid
  selectedAttackerUid.value = card.uid
  Object.assign(aim, {
    active: true,
    moved: false,
    fromX: rect.left + rect.width / 2 - boardRect.left,
    fromY: rect.top + rect.height / 3 - boardRect.top,
    toX: point.x,
    toY: point.y,
    startX: event.clientX,
    startY: event.clientY
  })
  window.addEventListener('pointermove', onAimMove)
  window.addEventListener('pointerup', onAimEnd)
  window.addEventListener('pointercancel', onAimEnd)
}

function onAimMove(event) {
  const point = boardPoint(event)
  aim.toX = point.x
  aim.toY = point.y
  if (Math.hypot(event.clientX - aim.startX, event.clientY - aim.startY) > 12) aim.moved = true
}

function stopAim() {
  aim.active = false
  window.removeEventListener('pointermove', onAimMove)
  window.removeEventListener('pointerup', onAimEnd)
  window.removeEventListener('pointercancel', onAimEnd)
}

function onAimEnd(event) {
  const moved = aim.moved
  stopAim()
  if (!moved) {
    if (aim.wasSelected) selectedAttackerUid.value = null
    return
  }
  const targetElement = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-target]')
  const targetId = targetElement?.dataset.target
  if (targetId === 'hero' && isHeroTargetable.value) attackTarget({ type: 'hero' })
  else if (targetId && targetCardUids.value.includes(Number(targetId))) attackTarget({ type: 'card', uid: Number(targetId) })
  else selectedAttackerUid.value = null
}

function attackTarget(target) {
  attack(game.value, 'player', selectedAttackerUid.value, target)
  selectedAttackerUid.value = null
  inspected.value = null
}

function onBotCardClick(card) {
  if (targetCardUids.value.includes(card.uid)) attackTarget({ type: 'card', uid: card.uid })
  else inspected.value = card
}

function onBotHeroClick() {
  if (isHeroTargetable.value) attackTarget({ type: 'hero' })
}

async function finishTurn() {
  if (!isMyTurn.value) return
  stopTurnTimer()
  stopAim()
  selectedHandUid.value = null
  selectedAttackerUid.value = null
  inspected.value = null
  endTurn(game.value)
  await runBotTurn()
}

async function runBotTurn() {
  const current = game.value
  const isStale = () => isLeaving || game.value !== current
  await wait(BOT_DELAY)
  if (isStale()) return
  const choice = botChooseCard(current)
  if (choice) {
    const result = playCard(current, 'bot', choice.uid, choice.article)
    if (result && !result.correct) showBanner('Ёж ошибся с артиклем!', 'good')
  }
  while (!current.winner) {
    const move = botChooseAttack(current)
    if (!move) break
    await wait(BOT_DELAY)
    if (isStale()) return
    attack(current, 'bot', move.attackerUid, move.target)
  }
  await wait(BOT_DELAY / 2)
  if (isStale() || current.winner) return
  endTurn(current)
  showBanner('Твой ход', 'turn')
}

onMounted(startGame)

onBeforeUnmount(() => {
  isLeaving = true
  clearTimeout(bannerTimer)
  clearTimeout(cornerTimer)
  stopTurnTimer()
  stopAim()
})
</script>
<style scoped>
.arena {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: max(8px, env(safe-area-inset-top)) 8px max(8px, env(safe-area-inset-bottom));
  background: #1b120b;
  font-family: "Nunito", sans-serif;
  overflow: hidden;
  user-select: none;
}

.arena::before {
  content: "";
  position: absolute;
  inset: -30px;
  background: var(--tavern) center / cover no-repeat;
  filter: blur(8px) brightness(0.35);
}

.arena__loading {
  position: relative;
  color: #fff3d6;
  font-family: Georgia, serif;
  font-size: 20px;
}

.table {
  position: relative;
  width: 100%;
  height: 100%;
  padding: 16px;
  border-radius: 30px;
  background:
      repeating-linear-gradient(91deg, rgba(0, 0, 0, 0.1) 0 2px, transparent 2px 9px),
      repeating-linear-gradient(89deg, rgba(255, 220, 160, 0.05) 0 1px, transparent 1px 23px),
      linear-gradient(180deg, #8a5a32, #5c3a1e 50%, #7a4e2a);
  box-shadow:
      0 0 0 2px #2a1a0d,
      inset 0 2px 0 rgba(255, 220, 160, 0.35),
      inset 0 -3px 0 rgba(0, 0, 0, 0.4),
      0 24px 60px rgba(0, 0, 0, 0.75);
}

.table::after {
  content: "";
  position: absolute;
  inset: 10px;
  border: 3px solid #c9a227;
  border-radius: 24px;
  box-shadow: 0 0 0 2px #5c3a1e, inset 0 0 0 1px rgba(255, 236, 170, 0.5);
  pointer-events: none;
}

.corner {
  position: absolute;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 62px;
  height: 62px;
  padding: 0;
  border: 4px solid #c9a227;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 35%, #a8a29e, #44403c);
  box-shadow: 0 0 0 3px #5c3a1e, 0 6px 12px rgba(0, 0, 0, 0.6);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.corner--der {
  top: -10px;
  left: -10px;
}

.corner--die {
  top: -10px;
  right: -10px;
}

.corner--das {
  bottom: -10px;
  left: -10px;
}

.corner--hedgehog {
  bottom: -10px;
  right: -10px;
}

.corner--poke {
  animation: corner-poke 0.6s ease-out;
}

.corner__gem {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  color: #fff;
  font-family: Georgia, serif;
  font-size: 14px;
  font-weight: 900;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
  overflow: hidden;
}

.corner__gem--der {
  background: radial-gradient(circle at 35% 30%, #bbf7d0, #16a34a 55%, #14532d);
  box-shadow: 0 0 12px #4ade80, inset 0 0 8px rgba(255, 255, 255, 0.4);
}

.corner__gem--die {
  background: radial-gradient(circle at 35% 30%, #fecaca, #dc2626 55%, #7f1d1d);
  box-shadow: 0 0 12px #f87171, inset 0 0 8px rgba(255, 255, 255, 0.4);
}

.corner__gem--das {
  background: radial-gradient(circle at 35% 30%, #bfdbfe, #2563eb 55%, #1e3a8a);
  box-shadow: 0 0 12px #60a5fa, inset 0 0 8px rgba(255, 255, 255, 0.4);
}

.corner__gem--hedgehog {
  background: #fffbe8;
  box-shadow: 0 0 12px rgba(253, 230, 138, 0.8);
}

.corner__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.corner__pop {
  position: absolute;
  top: 50%;
  left: 50%;
  padding: 4px 10px;
  border: 2px solid #c9a227;
  border-radius: 10px;
  background: #2a1a0d;
  color: #ffd765;
  font-family: Georgia, serif;
  font-size: 13px;
  font-weight: 900;
  white-space: nowrap;
  animation: corner-pop 1.2s ease-out forwards;
  pointer-events: none;
}

.corner--der .corner__pop,
.corner--das .corner__pop {
  margin-left: 30px;
}

.corner--die .corner__pop,
.corner--hedgehog .corner__pop {
  margin-left: -30px;
  transform: translateX(-100%);
}

.board {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  height: 100%;
  border-radius: 20px;
  background:
      radial-gradient(ellipse at 50% 50%, rgba(255, 248, 225, 0.35), rgba(255, 248, 225, 0.15) 55%, rgba(60, 35, 10, 0.45) 100%),
      var(--surface) center / cover no-repeat;
  box-shadow: inset 0 0 0 3px rgba(42, 26, 13, 0.6), inset 0 0 60px rgba(42, 26, 13, 0.7);
  overflow: hidden;
}

.board__back {
  position: absolute;
  top: 12px;
  left: 56px;
  z-index: 30;
}

.btn-icon-back {
  background: #fff;
  border: 3px solid #2b2b2b;
  border-radius: 12px;
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 2px 2px 0px #2b2b2b;
  transition: transform 0.1s, box-shadow 0.1s;
}

.btn-icon-back:active {
  transform: translate(2px, 2px);
  box-shadow: 0px 0px 0px #2b2b2b;
}

.card-back {
  display: block;
  border: 3px solid #c9a227;
  border-radius: 9px;
  background:
      var(--hedgehog) center / 58% no-repeat,
      radial-gradient(circle at 50% 50%, #fffbe8 0 30%, #c9a227 31% 34%, transparent 35%),
      repeating-linear-gradient(45deg, rgba(255, 255, 255, 0.07) 0 5px, transparent 5px 10px),
      linear-gradient(160deg, #2f6b4f, #17382a);
  box-shadow: inset 0 0 0 2px #17382a, 0 4px 8px rgba(0, 0, 0, 0.55);
}

.enemy-hand {
  position: relative;
  flex-shrink: 0;
  width: 100%;
  height: 92px;
}

.enemy-hand__card {
  position: absolute;
  top: 8px;
  left: calc(50% - 30px + var(--offset) * 44px);
  width: 60px;
  height: 84px;
  transform: translateY(calc(var(--lift) * -1)) rotate(calc(var(--angle) * -1));
  transform-origin: 50% -60%;
}

.deck {
  position: absolute;
  right: 26px;
  z-index: 4;
  width: 92px;
  height: 128px;
}

.deck--enemy {
  top: 14%;
}

.deck--mine {
  bottom: 22%;
}

.deck__card {
  position: absolute;
  inset: 0;
  transform: translate(calc(var(--layer) * -3px), calc(var(--layer) * -3px));
}

.deck__count {
  position: absolute;
  left: 50%;
  bottom: -14px;
  transform: translateX(-50%);
  min-width: 40px;
  padding: 2px 10px;
  border: 2px solid #c9a227;
  border-radius: 12px;
  background: #2a1a0d;
  color: #ffd765;
  font-size: 16px;
  font-weight: 900;
  text-align: center;
}

.deck--empty .deck__count {
  color: #f87171;
}

.hero {
  position: relative;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0;
  border: none;
  background: none;
  font-family: inherit;
}

.hero__portrait {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 86px;
  height: 96px;
  border: 5px solid #c9a227;
  border-radius: 48% 48% 42% 42%;
  background: radial-gradient(circle at 50% 35%, #6b6560, #2d2926);
  box-shadow: 0 0 0 3px #5c3a1e, 0 8px 16px rgba(0, 0, 0, 0.6), inset 0 0 10px rgba(0, 0, 0, 0.7);
  overflow: hidden;
  transition: box-shadow 0.2s;
}

.hero__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.hero__hp {
  position: absolute;
  right: -14px;
  top: 62px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 40px;
  border: 2px solid #7f1d1d;
  border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%;
  background: radial-gradient(circle at 40% 35%, #f87171, #b91c1c);
  color: #fff;
  font-size: 18px;
  font-weight: 900;
  text-shadow: 0 1px 2px #000;
}

.hero__name {
  margin-top: 4px;
  padding: 2px 14px;
  border: 2px solid #c9a227;
  border-radius: 10px;
  background: linear-gradient(#3b2412, #24150a);
  color: #fff3d6;
  font-family: Georgia, serif;
  font-size: 12px;
  font-weight: 700;
}

.hero--target {
  cursor: pointer;
}

.hero--target .hero__portrait {
  box-shadow: 0 0 0 4px #ef4444, 0 0 22px #ef4444;
}

.hero--hit .hero__portrait {
  animation: hero-shake 0.35s;
}

.hero__damage {
  position: absolute;
  top: 30px;
  padding: 3px 10px;
  border-radius: 50%;
  background: #dc2626;
  color: #fff;
  font-size: 22px;
  font-weight: 900;
  box-shadow: 0 0 0 2px #fff;
  animation: hero-damage 0.9s ease-out forwards;
  pointer-events: none;
}

.lane {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: calc(100% - 250px);
  max-width: 820px;
  min-height: 124px;
  margin: 6px 0;
  border: 2px solid rgba(255, 240, 200, 0.35);
  border-radius: 22px;
  background: rgba(60, 40, 20, 0.28);
  box-shadow: inset 0 0 20px rgba(30, 18, 6, 0.35), 0 0 0 1px rgba(42, 26, 13, 0.3);
  backdrop-filter: blur(1px);
}

.midline {
  position: relative;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 58px;
  padding: 0 20px;
}

.midline::before {
  content: "";
  position: absolute;
  left: 20px;
  right: 20px;
  top: 50%;
  height: 4px;
  border-radius: 2px;
  background: linear-gradient(90deg, transparent, #8a6a1a 12%, #e8c44a 50%, #8a6a1a 88%, transparent);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
  transform: translateY(-50%);
}

.scroll {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  max-width: 30%;
  min-width: 0;
  padding: 5px 12px;
  border: 2px solid #b9985b;
  border-radius: 8px;
  background: linear-gradient(#fffbe8, #efe0bd);
  box-shadow: 0 3px 6px rgba(0, 0, 0, 0.35);
}

.scroll__line {
  color: #3b2412;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.scroll__line:nth-child(2) {
  opacity: 0.5;
}

.scroll__line--info,
.scroll__line--hint {
  white-space: normal;
}

.scroll__line--hint {
  color: #14532d;
}

.medallion {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 62px;
  height: 62px;
  border: 4px solid #c9a227;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 35%, #5c3a1e, #2a1a0d);
  box-shadow: 0 0 0 3px #5c3a1e, 0 4px 10px rgba(0, 0, 0, 0.55);
  transform: translate(-50%, -50%);
}

.medallion__label {
  color: #e8c44a;
  font-size: 8px;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 1px;
}

.medallion__round {
  color: #ffd765;
  font-family: Georgia, serif;
  font-size: 22px;
  font-weight: 900;
  line-height: 1;
  text-shadow: 0 2px 3px #000;
}

.midline__right {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
}

.end-turn {
  min-width: 118px;
  padding: 10px 14px;
  border: 3px solid #7a5b12;
  border-radius: 16px;
  background: linear-gradient(#ffe08a, #d4a017);
  box-shadow: 0 4px 0 #7a5b12, 0 6px 12px rgba(0, 0, 0, 0.4);
  color: #3e2503;
  font-family: Georgia, serif;
  font-size: 15px;
  font-weight: 900;
  cursor: pointer;
  transition: transform 0.1s;
}

.end-turn:active {
  transform: translateY(2px);
}

.end-turn--glow {
  background: linear-gradient(#86efac, #16a34a);
  border-color: #14532d;
  box-shadow: 0 4px 0 #14532d, 0 0 18px #4ade80;
  color: #fff;
  animation: end-turn-pulse 1.4s ease-in-out infinite;
}

.end-turn--hurry {
  background: linear-gradient(#fdba74, #ea580c);
  border-color: #7c2d12;
  box-shadow: 0 4px 0 #7c2d12, 0 0 18px #fb923c;
  color: #fff;
}

.end-turn--bot {
  background: linear-gradient(#d6d3d1, #a8a29e);
  border-color: #57534e;
  box-shadow: 0 4px 0 #57534e;
  color: #44403c;
  cursor: default;
}

.timer {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
}

.timer__ring {
  position: absolute;
  inset: 0;
  transform: rotate(-90deg);
}

.timer__track {
  fill: #2a1a0d;
  stroke: rgba(201, 162, 39, 0.35);
  stroke-width: 4;
}

.timer__progress {
  fill: none;
  stroke: #ffd765;
  stroke-width: 4;
  stroke-linecap: round;
  stroke-dasharray: 94.25;
  transition: stroke-dashoffset 1s linear;
}

.timer--low .timer__progress {
  stroke: #f97316;
}

.timer--low {
  animation: timer-shake 0.5s ease-in-out infinite;
}

.timer__value {
  position: relative;
  color: #fff3d6;
  font-size: 14px;
  font-weight: 900;
}

.hand {
  position: relative;
  flex-shrink: 0;
  width: 100%;
  height: 118px;
}

.hand__slot {
  position: absolute;
  top: 6px;
  left: calc(50% - 60px + var(--offset) * min(70px, (100vw - 190px) / var(--gaps)));
  transform: translateY(var(--lift)) rotate(var(--angle));
  transform-origin: 50% 120%;
  transition: transform 0.2s, left 0.25s;
}

@media (hover: hover) {
  .hand__slot:hover {
    z-index: 30 !important;
    transform: translateY(-80px) scale(1.12);
  }
}

.hand__slot--selected {
  z-index: 40 !important;
  transform: translateY(-120px) scale(1.25);
}

.draw-enter-active {
  transition: transform 0.55s cubic-bezier(0.2, 0.8, 0.3, 1), opacity 0.3s;
}

.draw-enter-from {
  opacity: 0;
  transform: translate(40vw, -14vh) rotate(-25deg) scale(0.5);
}

.draw-leave-active {
  transition: transform 0.35s, opacity 0.35s;
}

.draw-leave-to {
  opacity: 0;
  transform: translateY(-200px) scale(0.7);
}

.summon-enter-active {
  transition: transform 0.4s cubic-bezier(0.3, 1.6, 0.5, 1), opacity 0.3s;
}

.summon-enter-from {
  opacity: 0;
  transform: translateY(-30px) scale(1.4);
}

.summon-leave-active {
  transition: transform 0.4s, opacity 0.4s, filter 0.4s;
}

.summon-leave-to {
  opacity: 0;
  transform: scale(0.4) rotate(-15deg);
  filter: grayscale(1);
}

.summon-move {
  transition: transform 0.3s;
}

.preview-slot {
  position: absolute;
  top: 50%;
  left: 28px;
  z-index: 33;
  transform: translateY(-50%);
}

.aim {
  position: absolute;
  inset: 0;
  z-index: 38;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.aim__line {
  stroke: #ef4444;
  stroke-width: 7;
  stroke-linecap: round;
  stroke-dasharray: 14 10;
  filter: drop-shadow(0 0 4px rgba(0, 0, 0, 0.6));
  animation: aim-flow 0.6s linear infinite;
}

.aim__ring {
  fill: rgba(239, 68, 68, 0.25);
  stroke: #ef4444;
  stroke-width: 4;
}

.picker {
  position: absolute;
  inset: 0;
  z-index: 35;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding-bottom: 120px;
  background: radial-gradient(ellipse at 50% 45%, rgba(20, 12, 5, 0.25), rgba(20, 12, 5, 0.65));
}

.picker__title {
  padding: 8px 18px;
  border: 2px solid #c9a227;
  border-radius: 12px;
  background: linear-gradient(#3b2412, #24150a);
  color: #fff3d6;
  font-family: Georgia, serif;
  font-size: 18px;
  font-weight: 700;
}

.picker__buttons {
  display: flex;
  gap: 12px;
}

.picker__button {
  width: 84px;
  height: 84px;
  border: 4px solid #c9a227;
  border-radius: 50%;
  color: #fff;
  font-family: Georgia, serif;
  font-size: 24px;
  font-weight: 900;
  text-shadow: 0 2px 3px #000;
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.5);
  cursor: pointer;
  transition: transform 0.1s;
}

.picker__button:active {
  transform: scale(0.94);
}

.picker__button--der {
  background: radial-gradient(circle at 35% 30%, #bbf7d0, #16a34a 55%, #14532d);
}

.picker__button--die {
  background: radial-gradient(circle at 35% 30%, #fecaca, #dc2626 55%, #7f1d1d);
}

.picker__button--das {
  background: radial-gradient(circle at 35% 30%, #bfdbfe, #2563eb 55%, #1e3a8a);
}

.banner {
  position: absolute;
  top: 44%;
  left: 50%;
  z-index: 45;
  padding: 12px 34px;
  border: 3px solid #c9a227;
  border-radius: 18px;
  background: linear-gradient(#3b2412, #1f1209);
  box-shadow: 0 0 0 3px #5c3a1e, 0 10px 30px rgba(0, 0, 0, 0.6);
  color: #ffd765;
  font-family: Georgia, serif;
  font-size: 26px;
  font-weight: 900;
  white-space: nowrap;
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.banner--good {
  border-color: #4ade80;
  color: #bbf7d0;
}

.banner--bad {
  border-color: #ef4444;
  color: #fecaca;
}

.banner-enter-active {
  transition: transform 0.3s cubic-bezier(0.3, 1.6, 0.5, 1), opacity 0.2s;
}

.banner-leave-active {
  transition: opacity 0.25s;
}

.banner-enter-from {
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.5);
}

.banner-leave-to {
  opacity: 0;
}

.finish {
  position: absolute;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(10, 6, 2, 0.7);
}

.finish__box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  width: 290px;
  padding: 24px 18px;
  border: 4px solid #c9a227;
  border-radius: 22px;
  background: radial-gradient(ellipse at 60% 40%, #fffbe8 60%, #e8d6b7 100%);
  box-shadow: 0 0 0 4px #5c3a1e, 0 20px 50px rgba(0, 0, 0, 0.7);
}

.finish__img {
  width: 90px;
  height: 90px;
  margin-top: -64px;
  border: 4px solid #c9a227;
  border-radius: 50%;
  background: #fffbe8;
}

.finish__title {
  color: #3e2503;
  font-family: Georgia, serif;
  font-size: 30px;
  font-weight: 900;
}

.finish__button {
  width: 100%;
  padding: 12px;
  border: 3px solid #7a5b12;
  border-radius: 14px;
  background: linear-gradient(#ffe08a, #d4a017);
  box-shadow: 0 4px 0 #7a5b12;
  color: #3e2503;
  font-family: Georgia, serif;
  font-size: 17px;
  font-weight: 900;
  cursor: pointer;
}

.finish__button--secondary {
  background: linear-gradient(#e5e7eb, #9ca3af);
  border-color: #4b5563;
  box-shadow: 0 4px 0 #4b5563;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@media (max-width: 600px) {
  .table {
    padding: 10px;
    border-radius: 22px;
  }

  .table::after {
    inset: 6px;
    border-radius: 18px;
  }

  .corner {
    width: 40px;
    height: 40px;
    border-width: 3px;
  }

  .corner__gem {
    width: 28px;
    height: 28px;
    font-size: 10px;
  }

  .board__back {
    left: 34px;
  }

  .deck {
    right: 10px;
    width: 56px;
    height: 78px;
  }

  .deck--enemy {
    top: 13%;
  }

  .deck__count {
    font-size: 13px;
  }

  .enemy-hand {
    height: 74px;
  }

  .enemy-hand__card {
    left: calc(50% - 23px + var(--offset) * 30px);
    width: 46px;
    height: 64px;
  }

  .lane {
    width: calc(100% - 16px);
  }

  .scroll {
    max-width: 34%;
  }

  .preview-slot {
    left: 6px;
    transform: translateY(-50%) scale(0.78);
    transform-origin: left center;
  }

  .end-turn {
    min-width: 0;
    padding: 8px 10px;
    font-size: 13px;
  }

  .timer {
    width: 34px;
    height: 34px;
  }
}

@keyframes corner-poke {
  30% {
    transform: scale(1.18) rotate(-8deg);
  }
  60% {
    transform: scale(0.95) rotate(6deg);
  }
}

@keyframes corner-pop {
  0% {
    opacity: 0;
    translate: 0 0;
  }
  15% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    translate: 0 -40px;
  }
}

@keyframes hero-shake {
  25% {
    transform: translateX(-5px);
  }
  75% {
    transform: translateX(5px);
  }
}

@keyframes hero-damage {
  from {
    opacity: 1;
    transform: scale(1.3);
  }
  to {
    opacity: 0;
    transform: translateY(-28px);
  }
}

@keyframes end-turn-pulse {
  50% {
    box-shadow: 0 4px 0 #14532d, 0 0 30px #4ade80;
  }
}

@keyframes timer-shake {
  25% {
    transform: rotate(-6deg);
  }
  75% {
    transform: rotate(6deg);
  }
}

@keyframes aim-flow {
  to {
    stroke-dashoffset: -24;
  }
}
</style>
