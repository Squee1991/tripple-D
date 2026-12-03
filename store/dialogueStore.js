import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getAuth } from 'firebase/auth'
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore'

export const DIALOGUE_LANDS = ['east-plain', 'meet-meadow', 'stone-reach', 'question-gorge']
export const TALK_NEEDS_LAND = false

export const useDialogueStore = defineStore('dialogueStore', () => {
	const db = getFirestore()
	const results = ref({})

	const progressRef = () => {
		const user = getAuth().currentUser
		return user ? doc(db, 'users', user.uid, 'dialogue', 'progress') : null
	}

	async function loadUserProgress() {
		const docRef = progressRef()
		if (!docRef) return
		try {
			const snap = await getDoc(docRef)
			results.value = snap.exists() ? snap.data().results || {} : {}
		} catch (error) {
			console.error(error)
		}
	}

	function hasDialogue(regionId) {
		return DIALOGUE_LANDS.includes(regionId)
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
		resultOf,
		saveResult
	}
})
