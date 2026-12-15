<template>
  <button
      type="button"
      class="minion"
      :class="{
        'minion--ready': ready,
        'minion--selected': selected,
        'minion--target': targetable,
        'minion--guardian': card.guardian,
        'minion--divine': card.divine,
        'minion--frozen': card.frozen || card.stunned,
        'minion--hit': hitAmount
      }"
      @click="$emit('pick', card)"
  >
    <span class="minion__portrait">
      <img v-if="icon" class="minion__art" :src="icon" alt="">
      <span v-else class="minion__emoji">{{ fallback }}</span>
      <span v-if="card.shield > 0" class="minion__shield">{{ card.shield }}</span>
    </span>
    <span class="minion__stat minion__stat--attack">
      <img class="minion__stat-bg" :src="SwordsIcon" alt="">
      <span class="minion__stat-value" :class="{ 'minion__stat-value--buff': card.attack > card.spell.defaultAttack }">{{ card.attack }}</span>
    </span>
    <span class="minion__stat minion__stat--health">
      <img class="minion__stat-bg" :src="ShieldIcon" alt="">
      <span class="minion__stat-value" :class="{ 'minion__stat-value--hurt': card.health < card.spell.defaultHealth }">{{ card.health }}</span>
    </span>
    <span class="minion__name">{{ card.de }}</span>
    <span v-if="badges.length" class="minion__badges">{{ badges.join('') }}</span>
    <span v-if="hitAmount" :key="hitKey" class="minion__damage">-{{ hitAmount }}</span>
  </button>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import SwordsIcon from '~/assets/images/swords.svg'
import ShieldIcon from '~/assets/images/shield.svg'
import { spellIcon, spellFallback } from '~/utils/spellIcons.js'

const props = defineProps({
  card: { type: Object, required: true },
  ready: { type: Boolean, default: false },
  selected: { type: Boolean, default: false },
  targetable: { type: Boolean, default: false }
})

defineEmits(['pick'])

const icon = computed(() => spellIcon(props.card.spell.id))
const fallback = computed(() => spellFallback(props.card.article))
const hitAmount = ref(0)
const hitKey = ref(0)
let hitTimer = null

const badges = computed(() => {
  const card = props.card
  const effectTypes = card.effects.map(effect => effect.type)
  return [
    card.thorns && '🌵',
    card.reflect && '🔁',
    card.absorb && '💚',
    card.mirror && '🪞',
    card.stunned && '💫',
    effectTypes.includes('burn') && '🔥',
    effectTypes.includes('poison') && '☠️',
    effectTypes.includes('weaken') && '🔻'
  ].filter(Boolean)
})

watch(() => props.card.health, (health, previous) => {
  if (health >= previous) return
  hitAmount.value = previous - health
  hitKey.value += 1
  clearTimeout(hitTimer)
  hitTimer = setTimeout(() => { hitAmount.value = 0 }, 900)
})
</script>

<style scoped>
.minion {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 74px;
  padding: 0;
  border: none;
  background: none;
  font-family: "Nunito", sans-serif;
  cursor: pointer;
  transition: transform 0.2s;
  touch-action: none;
  -webkit-tap-highlight-color: transparent;
}

.minion__portrait {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 66px;
  height: 84px;
  border: 4px solid #c9a227;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 35%, #6b6560, #3a3532);
  box-shadow: 0 0 0 2px #5c3a1e, 0 8px 14px rgba(0, 0, 0, 0.55), inset 0 0 8px rgba(0, 0, 0, 0.6);
  overflow: visible;
  transition: box-shadow 0.2s, filter 0.2s;
}

.minion__art {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}

.minion__emoji {
  font-size: 30px;
}

.minion__shield {
  position: absolute;
  top: -8px;
  left: 50%;
  transform: translateX(-50%);
  min-width: 22px;
  padding: 1px 5px;
  border: 2px solid #fff;
  border-radius: 10px;
  background: #3b82f6;
  color: #fff;
  font-size: 12px;
  font-weight: 900;
}

.minion--ready .minion__portrait {
  box-shadow: 0 0 0 3px #4ade80, 0 0 18px #4ade80, 0 8px 14px rgba(0, 0, 0, 0.55);
}

.minion--selected {
  transform: translateY(-10px) scale(1.08);
}

.minion--selected .minion__portrait {
  box-shadow: 0 0 0 3px #facc15, 0 0 22px #facc15;
}

.minion--target .minion__portrait {
  box-shadow: 0 0 0 3px #ef4444, 0 0 18px #ef4444;
  animation: minion-pulse 0.9s ease-in-out infinite;
}

.minion--guardian .minion__portrait {
  border-color: #e5e7eb;
  border-width: 5px;
  border-radius: 40% 40% 50% 50%;
}

.minion--divine .minion__portrait {
  filter: drop-shadow(0 0 8px #fde047);
}

.minion--frozen .minion__portrait {
  filter: saturate(0.3) brightness(1.1) drop-shadow(0 0 6px #7dd3fc);
}

.minion--hit .minion__portrait {
  animation: minion-shake 0.35s;
}

.minion__stat {
  position: absolute;
  top: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
}

.minion__stat--attack {
  left: -6px;
}

.minion__stat--health {
  right: -6px;
}

.minion__stat-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.minion__stat-value {
  position: relative;
  color: #fff;
  font-size: 18px;
  font-weight: 900;
  text-shadow: 0 1px 3px #000, 0 0 2px #000;
}

.minion__stat-value--buff {
  color: #4ade80;
}

.minion__stat-value--hurt {
  color: #f87171;
}

.minion__name {
  max-width: 86px;
  margin-top: 6px;
  padding: 1px 6px;
  border: 1px solid #c9a227;
  border-radius: 8px;
  background: rgba(42, 26, 13, 0.85);
  color: #fff3d6;
  font-family: Georgia, serif;
  font-size: 10px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.minion__badges {
  position: absolute;
  top: -6px;
  right: -4px;
  font-size: 12px;
}

.minion__damage {
  position: absolute;
  top: 26px;
  left: 50%;
  transform: translateX(-50%);
  padding: 2px 8px;
  color: #fff;
  font-family: Georgia, serif;
  font-size: 24px;
  font-weight: 900;
  text-shadow: 0 0 8px #f43f5e, 0 0 16px #f43f5e;
  animation: minion-damage 0.9s ease-out forwards;
  pointer-events: none;
}

@keyframes minion-pulse {
  50% {
    transform: scale(1.06);
  }
}

@keyframes minion-shake {
  25% {
    transform: translateX(-4px);
  }
  75% {
    transform: translateX(4px);
  }
}

@keyframes minion-damage {
  from {
    opacity: 1;
    transform: translate(-50%, 0) scale(1.2);
  }
  to {
    opacity: 0;
    transform: translate(-50%, -24px) scale(1);
  }
}
</style>
