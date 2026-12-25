const QUOTE_PAIRS = { '«': ['»'], '“': ['”'], '„': ['”', '“'], '"': ['"'] }
const GERMAN_TEXT = /^[A-Za-zÄÖÜäöüß0-9\s,.!?’'-]+$/
const MIN_WORDS = 2
const MAX_WORDS = 12
const GAP = '___'

export const SPEAKING_PHRASE_COUNT = 8

const COLON_PROMPT_TYPES = ['select', 'reorder']

const SKIPPED_QUESTIONS = new Set([
	'eastPlainNewOne.questTask14',
	'eastPlainNewTwo.questTask12',
	'eastPlainNewThree.questTask14',
	'eastPlainNewEight.questTask14',
	'placePrepositionsSix.questTask1',
	'timeGageQuestNine.questEight'
])

const splitAfterColon = (text) => {
	const colonIndex = text.indexOf(':')
	if (colonIndex <= 0) return null
	return { meaning: text.slice(colonIndex + 1).trim(), sentence: '' }
}

const splitQuestion = (text, taskType) => {
	const openIndex = [...text].findIndex(character => QUOTE_PAIRS[character])
	if (openIndex === -1 && COLON_PROMPT_TYPES.includes(taskType)) return splitAfterColon(text)
	if (openIndex <= 0) return null
	const closers = QUOTE_PAIRS[text[openIndex]]
	const closeIndex = [...text].findIndex((character, index) => index > openIndex && closers.includes(character))
	if (closeIndex === -1) return null
	return {
		meaning: text.slice(openIndex + 1, closeIndex).trim(),
		sentence: text.slice(closeIndex + 1).trim().replace(/^[:：]\s*/, '').trim()
	}
}

const getGermanSentence = (task, sentence) => {
	if (task.type === 'select') return task.answer
	if (task.type === 'reorder') return (task.correctOrder || []).join(' ')
	if (task.type === 'input' && sentence.includes(GAP)) return sentence.replace(GAP, task.correctAnswer)
	return ''
}

const countWords = (text) => text.split(/\s+/).filter(Boolean).length

const countSentences = (text) => text
	.replace(/\([^)]*\)/g, '')
	.split(/[.!?…]+/)
	.filter(part => part.trim())
	.length

const hasExtraContext = (german, meaning) => {
	if (!/[.!?…]/.test(german)) return false
	return countSentences(meaning) > countSentences(german)
}

const isSpeakable = (german, meaning) => {
	if (!german || !meaning || !GERMAN_TEXT.test(german)) return false
	if (meaning.includes(german) || german.includes(GAP)) return false
	if (hasExtraContext(german, meaning)) return false
	const wordCount = countWords(german)
	return wordCount >= MIN_WORDS && wordCount <= MAX_WORDS
}

const shuffle = (items) => {
	const shuffled = [...items]
	for (let index = shuffled.length - 1; index > 0; index--) {
		const randomIndex = Math.floor(Math.random() * (index + 1))
		;[shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]]
	}
	return shuffled
}

export function getQuestSpeakingPhrases(tasks, translate, count) {
	const phrases = new Map()
	for (const task of tasks || []) {
		if (!task?.question || SKIPPED_QUESTIONS.has(task.question)) continue
		const parts = splitQuestion(String(translate(task.question)), task.type)
		if (!parts) continue
		const german = String(getGermanSentence(task, parts.sentence) || '').trim()
		if (!isSpeakable(german, parts.meaning)) continue
		const key = german.toLowerCase()
		if (!phrases.has(key)) phrases.set(key, { german, meaning: parts.meaning })
	}
	return shuffle([...phrases.values()]).slice(0, count)
}

export function hasEnoughSpeakingPhrases(tasks, translate) {
	return getQuestSpeakingPhrases(tasks, translate, SPEAKING_PHRASE_COUNT).length === SPEAKING_PHRASE_COUNT
}
