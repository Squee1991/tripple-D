<script setup>
import { computed, watch, onBeforeUnmount } from 'vue'
import SwitchMascot from '~/assets/images/SwitchLanguageMascot.svg?raw'

const { languageSwitch, hideLanguageSwitch } = useLanguageSwitch()
const colors = ['#a98be0', '#15bec3', '#f59e0b', '#3b82f6']
const glyphs = [
  'A', 'Ä', 'B', 'Ö', 'G', 'Ü', 'K', 'ß', 'M', 'S',
  'Ж', 'Я', 'Ш', 'Ф', 'Д', 'Ю', 'Б', 'Л', 'Ц', 'Э',
  'ع', 'ب', 'ش', 'ج', 'م', 'ق', 'ك', 'ل', 'ح', 'ف',
  'अ', 'क', 'म', 'ग', 'ह', 'न', 'स', 'र', 'त', 'ज',
  'C', 'D', 'E', 'L', 'P', 'R', 'T', 'W', 'Z', 'H',
  'Г', 'И', 'П', 'Ы', 'Ё', 'Й', 'Ч', 'Щ', 'Ь', 'Ъ',
  'ت', 'ث', 'خ', 'د', 'ر', 'س', 'ص', 'ط', 'ظ', 'غ',
  'ब', 'प', 'ल', 'व', 'श', 'ध', 'भ', 'य', 'ट', 'ण',
]
let closeTimer = null

const between = (min, max) => min + Math.random() * (max - min)

const letters = computed(() => {
  if (!languageSwitch.value) return []
  return glyphs.map((glyph, index) => {
    const angle = between(0, Math.PI * 2)
    const distance = between(55, 180)
    const offsetX = Math.cos(angle) * distance * between(0.75, 1.15)
    const offsetY = Math.sin(angle) * distance * between(0.9, 1.35)
    const turn = between(140, 320) * (Math.random() < 0.5 ? -1 : 1)
    const tilt = between(-25, 25)
    return {
      glyph,
      style: {
        left: `calc(50% + ${Math.round(offsetX)}px)`,
        top: `calc(50% + ${Math.round(offsetY)}px)`,
        color: colors[index % colors.length],
        fontSize: `${Math.round(between(14, 28))}px`,
        opacity: between(0.55, 1).toFixed(2),
        '--wobble': `${Math.round(between(8, 22))}px`,
        '--turn': `${Math.round(turn)}deg`,
        '--counter': `${Math.round(-turn + tilt)}deg`,
        '--duration': `${between(2.6, 4).toFixed(2)}s`,
        '--drift-x': `${Math.round(between(-25, 25))}px`,
        '--drift-y': `${Math.round(between(-25, 25))}px`,
      },
    }
  })
})

watch(() => languageSwitch.value?.id, (switchId) => {
  clearTimeout(closeTimer)
  if (switchId) closeTimer = setTimeout(hideLanguageSwitch, 2800)
})

onBeforeUnmount(() => clearTimeout(closeTimer))
</script>

<template>
  <Teleport to="body">
    <Transition name="lang-switch">
      <div v-if="languageSwitch" :key="languageSwitch.id" class="lang-switch" dir="ltr" @click="hideLanguageSwitch">
        <div class="lang-switch__field">
          <span v-for="letter in letters" :key="letter.glyph" class="lang-switch__spot" :style="letter.style">
            <span class="lang-switch__spin">
              <span class="lang-switch__offset">
                <span class="lang-switch__letter">{{ letter.glyph }}</span>
              </span>
            </span>
          </span>
          <div class="lang-switch__mascot" v-html="SwitchMascot"></div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.lang-switch {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: var(--bg);
  font-family: "Nunito", sans-serif;
}

.lang-switch__field {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.lang-switch__spot {
  position: absolute;
  width: 0;
  height: 0;
  font-weight: 900;
  line-height: 1;
  animation: letterDrift 2.8s ease-in-out both;
}

.lang-switch__spin {
  position: absolute;
  animation: letterTurn var(--duration) linear both;
}

.lang-switch__offset {
  position: absolute;
  transform: translateX(var(--wobble));
}

.lang-switch__letter {
  position: absolute;
  display: block;
  translate: -50% -50%;
  animation: letterCounter var(--duration) linear both;
}

.lang-switch__mascot {
  position: relative;
  z-index: 1;
  width: 130px;
}

.lang-switch__mascot::after {
  content: "";
  position: absolute;
  left: 50%;
  bottom: -10px;
  width: 125%;
  height: 26px;
  border-radius: 50%;
  transform: translateX(-50%);
  background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.22) 0%, rgba(0, 0, 0, 0.1) 45%, rgba(0, 0, 0, 0) 72%);
  z-index: -1;
}

.lang-switch__mascot :deep(svg) {
  position: relative;
  display: block;
  width: 100%;
  height: auto;
}

.lang-switch-enter-active {
  transition: opacity 0.25s ease;
}

.lang-switch-leave-active {
  transition: opacity 0.35s ease;
}

.lang-switch-enter-from,
.lang-switch-leave-to {
  opacity: 0;
}

@keyframes letterDrift {
  to {
    transform: translate(var(--drift-x), var(--drift-y));
  }
}

@keyframes letterTurn {
  to {
    transform: rotate(var(--turn));
  }
}

@keyframes letterCounter {
  to {
    rotate: var(--counter);
  }
}
</style>
