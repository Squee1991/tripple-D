import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getAuth } from 'firebase/auth'
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore'
import { OPEN_DIALOGUES_FOR_TESTING } from '~/utils/testingAccess.js'

export const DIALOGUE_LANDS = [
	'east-plain', 'meet-meadow', 'stone-reach', 'question-gorge', 'market-square', 'change-river', 'family-tree',
	'clock-tower', 'routine-mill', 'power-pass', 'hearty-inn', 'dress-bazaar', 'wind-valley', 'lake-ruins',
	'north-cliffs', 'storm-coast', 'master-lands', 'wild-lands', 'healer-hut', 'a1-summit',
	'past-simple', 'past-land', 'place-prepositions', 'direction-prepositions', 'action-prepositions', 'action-valley', 'requests-land', 'order-valley', 'calendar-valley', 'time-road', 'comparison-hills', 'advice-garden', 'choice-crossing', 'nobody-village', 'future-land', 'edge-images', 'secret-lands', 'definite-indefinite', 'time-gate', 'a2-summit'
]
export const TALK_NEEDS_LAND = false
export const DIALOGUE_ENABLED = false
export const FREE_DIALOGUE_LAND = 'east-plain'
export const DAILY_DIALOGUE_LIMIT = 3

const todayKey = () => {
	const today = new Date()
	return `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`
}

export const useDialogueStore = defineStore('dialogueStore', () => {
	const db = getFirestore()
	const results = ref({})
	const daily = ref({ date: '', count: 0 })

	const progressRef = () => {
		const user = getAuth().currentUser
		return user ? doc(db, 'users', user.uid, 'dialogue', 'progress') : null
	}

	async function loadUserProgress() {
		const docRef = progressRef()
		if (!docRef) return
		try {
			const snap = await getDoc(docRef)
			const data = snap.exists() ? snap.data() : {}
			results.value = data.results || {}
			daily.value = data.daily || { date: '', count: 0 }
		} catch (error) {
			console.error(error)
		}
	}

	function hasDialogue(regionId) {
		return DIALOGUE_ENABLED && DIALOGUE_LANDS.includes(regionId)
	}

	function isDialogueAllowed(regionId, isPremium) {
		return OPEN_DIALOGUES_FOR_TESTING || isPremium || regionId === FREE_DIALOGUE_LAND
	}

	function usedToday() {
		return daily.value.date === todayKey() ? daily.value.count : 0
	}

	function hasDialoguesLeft() {
		return OPEN_DIALOGUES_FOR_TESTING || usedToday() < DAILY_DIALOGUE_LIMIT
	}

	async function countDialogue() {
		daily.value = { date: todayKey(), count: usedToday() + 1 }
		const docRef = progressRef()
		if (!docRef) return
		try {
			await setDoc(docRef, { daily: daily.value }, { merge: true })
		} catch (error) {
			console.error(error)
		}
	}

	function resultOf(regionId) {
		return results.value[regionId] || null
	}

	async function saveResult(regionId, correct, total) {
		const previous = resultOf(regionId)
		const best = Math.max(correct, previous?.correct || 0)
		const result = { correct: best, total, finishedAt: Date.now() }
		results.value = { ...results.value, [regionId]: result }
		const docRef = progressRef()
		if (!docRef) return
		try {
			await setDoc(docRef, { results: { [regionId]: result } }, { merge: true })
		} catch (error) {
			console.error(error)
		}
	}

	return {
		results,
		loadUserProgress,
		hasDialogue,
		isDialogueAllowed,
		hasDialoguesLeft,
		countDialogue,
		resultOf,
		saveResult
	}
})
