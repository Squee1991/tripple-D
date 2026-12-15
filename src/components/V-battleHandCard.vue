<template>
  <button type="button" class="hand-card" :class="{ 'hand-card--playable': playable }" @click="$emit('pick', card)">
    <span class="hand-card__frame">
      <span class="hand-card__name">{{ card.de }}</span>
      <span class="hand-card__image">
        <img v-if="icon" class="hand-card__art" :src="icon" alt="">
        <span v-else class="hand-card__emoji">{{ fallback }}</span>
      </span>
      <span class="hand-card__spell">{{ card.spell.name }}</span>
      <span class="hand-card__description">{{ card.spell.description }}</span>
      <span class="hand-card__stat hand-card__stat--attack">
        <img class="hand-card__stat-bg" :src="SwordsIcon" alt="">
        <span class="hand-card__stat-value">{{ card.attack }}</span>
      </span>
      <span class="hand-card__stat hand-card__stat--health">
        <img class="hand-card__stat-bg" :src="ShieldIcon" alt="">
        <span class="hand-card__stat-value">{{ card.health }}</span>
      </span>
    </span>
  </button>
</template>

<script setup>
import { computed } from 'vue'
import SwordsIcon from '~/assets/images/swords.svg'
import ShieldIcon from '~/assets/images/shield.svg'
import { spellIcon, spellFallback } from '~/utils/spellIcons.js'

const props = defineProps({
  card: { type: Object, required: true },
  playable: { type: Boolean, default: false }
})

defineEmits(['pick'])

const icon = computed(() => spellIcon(props.card.spell.id))
const fallback = computed(() => spellFallback(props.card.article))
</script>

<style scoped>
.hand-card {
  display: block;
  padding: 0;
  border: none;
  background: none;
  font-family: "Nunito", sans-serif;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.hand-card__frame {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 120px;
  height: 172px;
  padding: 30px 8px 0;
  border: 4px solid #b9985b;
  border-radius: 20px 20px 22px 22px;
  background:
      linear-gradient(#7d7d6a, #7d7d6a) top / 100% 26px no-repeat,
      radial-gradient(ellipse at 60% 40%, #fffbe8 60%, #e8d6b7 100%);
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.5), 0 1px 3px #fff5c9 inset;
  transition: box-shadow 0.2s;
}

.hand-card--playable .hand-card__frame {
  box-shadow: 0 0 0 3px #4ade80, 0 0 16px #4ade80, 0 6px 14px rgba(0, 0, 0, 0.5);
}

.hand-card__name {
  position: absolute;
  top: 3px;
  left: 0;
  right: 0;
  padding: 0 6px;
  color: #fff;
  font-family: Georgia, serif;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hand-card__image {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 64px;
  border: 3px solid #8d7c7c;
  border-radius: 50%;
  background: #524e4e;
  overflow: hidden;
}

.hand-card__art {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.hand-card__emoji {
  font-size: 24px;
}

.hand-card__spell {
  margin-top: 4px;
  color: #000;
  font-size: 11px;
  font-weight: 900;
  line-height: 1.1;
  text-align: center;
}

.hand-card__description {
  margin-top: 2px;
  color: #7a591a;
  font-size: 8.5px;
  font-weight: 700;
  line-height: 1.15;
  text-align: center;
}

.hand-card__stat {
  position: absolute;
  bottom: -10px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
}

.hand-card__stat--attack {
  left: -12px;
}

.hand-card__stat--health {
  right: -12px;
}

.hand-card__stat-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.hand-card__stat-value {
  position: relative;
  color: #efe8e8;
  font-size: 18px;
  font-weight: 900;
  text-shadow: 0 1px 3px #000;
}
</style>
