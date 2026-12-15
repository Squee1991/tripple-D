<template>
  <div class="preview" :class="'preview--' + card.article" @click="$emit('close')">
    <span class="preview__owner">{{ isEnemy ? 'Карта ежа' : 'Твоя карта' }}</span>
    <div class="preview__frame">
      <span class="preview__name">
        <span class="preview__article">{{ card.article }}</span> {{ card.de }}
      </span>
      <span class="preview__translation">{{ card.ru }}</span>
      <span class="preview__image">
        <img v-if="icon" class="preview__art" :src="icon" alt="">
        <span v-else class="preview__emoji">{{ fallback }}</span>
      </span>
      <span class="preview__spell">{{ card.spell.name }}</span>
      <span class="preview__description">{{ card.spell.description }}</span>
      <span class="preview__stat preview__stat--attack">
        <img class="preview__stat-bg" :src="SwordsIcon" alt="">
        <span class="preview__stat-value" :class="statClass(card.attack, card.spell.defaultAttack)">{{ card.attack }}</span>
      </span>
      <span class="preview__stat preview__stat--health">
        <img class="preview__stat-bg" :src="ShieldIcon" alt="">
        <span class="preview__stat-value" :class="statClass(card.health, card.spell.defaultHealth)">{{ card.health }}</span>
      </span>
    </div>
    <ul v-if="statuses.length" class="preview__statuses">
      <li v-for="status in statuses" :key="status" class="preview__status">{{ status }}</li>
    </ul>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import SwordsIcon from '~/assets/images/swords.svg'
import ShieldIcon from '~/assets/images/shield.svg'
import { spellIcon, spellFallback } from '~/utils/spellIcons.js'

const props = defineProps({
  card: { type: Object, required: true },
  isEnemy: { type: Boolean, default: false }
})

defineEmits(['close'])

const icon = computed(() => spellIcon(props.card.spell.id))
const fallback = computed(() => spellFallback(props.card.article))

const statuses = computed(() => {
  const card = props.card
  const turnsOf = (type) => card.effects.find(effect => effect.type === type)?.turns
  return [
    card.attacksLeft > 0 && !props.isEnemy && `⚔️ Может атаковать: ${card.attacksLeft} раз`,
    card.shield > 0 && `🛡️ Щит: заблокирует ещё ${card.shield} урона`,
    card.divine && '✨ Божественный щит: следующий удар не пройдёт',
    card.guardian && '🎯 Страж: враги должны сначала бить его',
    card.thorns && '🌵 Шипы: атакующий получает 1 урон',
    card.reflect && '🔁 Отражение: первый урон вернётся атакующему',
    card.absorb && '💚 Поглощение: следующий удар вылечит героя',
    card.mirror && '🪞 Зеркало: первый эффект отразится',
    card.stunned && '💫 Оглушено: пропускает ход',
    card.frozen && '❄️ Заморожено: пропускает ход',
    turnsOf('burn') && `🔥 Горит: -1 здоровье, ещё ${turnsOf('burn')} хода`,
    turnsOf('poison') && `☠️ Отравлено: -1 здоровье, ещё ${turnsOf('poison')} хода`,
    turnsOf('weaken') && `🔻 Ослаблено: атака снижена, ещё ${turnsOf('weaken')} хода`
  ].filter(Boolean)
})

function statClass(value, base) {
  if (value > base) return 'preview__stat-value--up'
  if (value < base) return 'preview__stat-value--down'
  return ''
}
</script>

<style scoped>
.preview {
  --article-color: #2563eb;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  width: 210px;
  font-family: "Nunito", sans-serif;
  cursor: pointer;
  animation: preview-in 0.18s ease-out;
}

.preview--der {
  --article-color: #16a34a;
}

.preview--die {
  --article-color: #dc2626;
}

.preview--das {
  --article-color: #2563eb;
}

.preview__owner {
  padding: 2px 12px;
  border: 2px solid #c9a227;
  border-radius: 10px;
  background: #2a1a0d;
  color: #ffd765;
  font-size: 12px;
  font-weight: 900;
}

.preview__frame {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  min-height: 290px;
  padding: 46px 14px 30px;
  border: 5px solid #b9985b;
  border-radius: 26px;
  background:
      linear-gradient(#7d7d6a, #7d7d6a) top / 100% 40px no-repeat,
      radial-gradient(ellipse at 60% 40%, #fffbe8 60%, #e8d6b7 100%);
  box-shadow: 0 0 0 3px var(--article-color), 0 14px 30px rgba(0, 0, 0, 0.6);
}

.preview__name {
  position: absolute;
  top: 7px;
  left: 0;
  right: 0;
  padding: 0 10px;
  color: #fff;
  font-family: Georgia, serif;
  font-size: 18px;
  font-weight: 700;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.preview__article {
  padding: 0 6px;
  border-radius: 6px;
  background: var(--article-color);
}

.preview__translation {
  color: #7a591a;
  font-size: 12px;
  font-weight: 800;
}

.preview__image {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 92px;
  height: 112px;
  margin-top: 6px;
  border: 4px solid #8d7c7c;
  border-radius: 50%;
  background: #524e4e;
  overflow: hidden;
}

.preview__art {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.preview__emoji {
  font-size: 40px;
}

.preview__spell {
  margin-top: 8px;
  color: #000;
  font-size: 16px;
  font-weight: 900;
  text-align: center;
}

.preview__description {
  margin-top: 4px;
  color: #7a591a;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.25;
  text-align: center;
}

.preview__stat {
  position: absolute;
  bottom: -16px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 50px;
  height: 50px;
}

.preview__stat--attack {
  left: -18px;
}

.preview__stat--health {
  right: -18px;
}

.preview__stat-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.preview__stat-value {
  position: relative;
  color: #efe8e8;
  font-size: 28px;
  font-weight: 900;
  text-shadow: 0 1px 3px #000;
}

.preview__stat-value--up {
  color: #4ade80;
}

.preview__stat-value--down {
  color: #f87171;
}

.preview__statuses {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  margin: 10px 0 0;
  padding: 8px 10px;
  border: 2px solid #b9985b;
  border-radius: 12px;
  background: linear-gradient(#fffbe8, #efe0bd);
  list-style: none;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.4);
}

.preview__status {
  color: #3b2412;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.25;
}

@keyframes preview-in {
  from {
    opacity: 0;
    transform: translateX(-16px) scale(0.92);
  }
}
</style>
