// Проверяет диалоги разговорной практики: все немецкие слова реплик и примеров уже были в этой земле или раньше.
// node tools/course-gen/dialogue-check.cjs [land ...]   без аргументов проверяет все public/dialogues
const fs = require('fs')

const mapOrder = [...fs.readFileSync('utils/regions.js', 'utf8').matchAll(/id: "([^"]+)"/g)].map(match => match[1])
const ruLocale = JSON.parse(fs.readFileSync('i18n/locales/ru-RU.json', 'utf8'))
const readKey = key => key.split('.').reduce((node, part) => node && node[part], ruLocale)
const resolveText = value => {
  const text = String(value || '')
  const isKey = /^[\w-]+(\.[\w-]+)+$/.test(text)
  return isKey ? String(readKey(text) || '') : text
}
const tokenize = text => String(text || '').replace(/[.,!?:;„“"()…«»¿¡]/g, ' ').split(/\s+/).filter(Boolean).filter(word => !/\d/.test(word)).map(word => word.toLowerCase())

const PROPER_NAMES = new Set(['maria', 'madrid', 'warschau', 'paul', 'anna', 'berlin', 'wien'])

const germanPart = text => text.split(/»: |”: |»:|: /).slice(1).join(' ').replace(/_+/g, ' ')
const taskTexts = task => [task.answer, task.correctAnswer, task.text, ...(task.options || []), ...(task.words || [])].map(resolveText)

const knownUntil = land => {
  const known = new Set()
  const lastIndex = mapOrder.indexOf(land)
  if (lastIndex < 0) throw new Error(`unknown land ${land}`)
  for (const currentLand of mapOrder.slice(0, lastIndex + 1)) {
    const questsPath = `public/quests/quests-${currentLand}.json`
    const grammarPath = `public/grammar/${currentLand}.json`
    if (!fs.existsSync(questsPath)) continue
    for (const quest of JSON.parse(fs.readFileSync(questsPath, 'utf8'))) {
      quest.vocabulary?.forEach(item => tokenize(item.word).forEach(word => known.add(word)))
      quest.tasks.forEach(task => {
        taskTexts(task).forEach(text => tokenize(text).forEach(word => known.add(word)))
        tokenize(germanPart(resolveText(task.question))).forEach(word => known.add(word))
      })
    }
    if (!fs.existsSync(grammarPath)) continue
    for (const card of Object.values(JSON.parse(fs.readFileSync(grammarPath, 'utf8')))) {
      card.en?.points?.forEach(point => point.examples?.forEach(example => tokenize(example.de).forEach(word => known.add(word))))
    }
  }
  return known
}

const lands = process.argv.slice(2).length
  ? process.argv.slice(2)
  : fs.readdirSync('public/dialogues').map(file => file.replace('.json', ''))

let hasProblems = false
for (const land of lands) {
  const dialogue = JSON.parse(fs.readFileSync(`public/dialogues/${land}.json`, 'utf8'))
  const known = knownUntil(land)
  const unknown = {}
  dialogue.lines.forEach((line, index) => {
    tokenize(`${line.hedgehog} ${line.example}`).forEach(word => {
      if (!known.has(word) && !PROPER_NAMES.has(word)) (unknown[word] ||= []).push(index + 1)
    })
  })
  const words = Object.entries(unknown)
  if (words.length) hasProblems = true
  console.log(`${land}: ${dialogue.lines.length} lines, ${words.length ? 'unknown: ' + words.map(([word, lineNumbers]) => `${word}(${lineNumbers.join(',')})`).join('  ') : 'ok'}`)
}
process.exitCode = hasProblems ? 1 : 0
