import { ref } from 'vue'
import { TextToSpeech } from '@capacitor-community/text-to-speech'
import { Capacitor } from '@capacitor/core'
import { getDialogueAudioUrl } from '~/utils/dialogueAudio.js'

const RECORDING_WAIT_MS = 2000
const RECORDING_CHECK_MS = 4000

export function useHedgehogVoice() {
	const isSpeaking = ref(false)
	let currentRecording = null
	let hasAllRecordings = true

	const isRecorded = async (text) => {
		const recording = new Audio(await getDialogueAudioUrl(text))
		return new Promise(resolve => {
			const timer = setTimeout(() => resolve(true), RECORDING_CHECK_MS)
			const finish = (isFound) => {
				clearTimeout(timer)
				resolve(isFound)
			}
			recording.onloadedmetadata = () => finish(true)
			recording.onerror = () => finish(false)
			recording.preload = 'metadata'
			recording.load()
		})
	}

	const prepareVoice = async (texts) => {
		const checks = await Promise.all(texts.map(isRecorded))
		hasAllRecordings = checks.every(Boolean)
	}

	const prepareRecording = async (text) => {
		const recording = new Audio(await getDialogueAudioUrl(text))
		recording.preload = 'auto'
		return new Promise(resolve => {
			const timer = setTimeout(() => resolve(recording), RECORDING_WAIT_MS)
			recording.oncanplaythrough = () => {
				clearTimeout(timer)
				resolve(recording)
			}
			recording.onerror = () => {
				clearTimeout(timer)
				resolve(null)
			}
			recording.load()
		})
	}

	const playRecording = (recording) => new Promise(resolve => {
		const finish = (isPlayed) => {
			currentRecording = null
			resolve(isPlayed)
		}
		currentRecording = recording
		recording.onended = () => finish(true)
		recording.onerror = () => finish(false)
		recording.play().catch(() => finish(false))
	})

	const speakWithDevice = async (text) => {
		if (Capacitor.isNativePlatform()) {
			await TextToSpeech.speak({ text, lang: 'de-DE', rate: 0.9, pitch: 1.1, volume: 1.0 })
			return
		}
		if (!('speechSynthesis' in window)) return
		await new Promise(resolve => {
			window.speechSynthesis.cancel()
			const utterance = new SpeechSynthesisUtterance(text)
			utterance.lang = 'de-DE'
			utterance.rate = 0.9
			utterance.pitch = 1.1
			utterance.onend = resolve
			utterance.onerror = resolve
			window.speechSynthesis.speak(utterance)
		})
	}

	const speakText = async (text, loadedRecording, announce) => {
		const recording = await loadedRecording
		announce()
		if (recording && await playRecording(recording)) return
		await speakWithDevice(text)
	}

	const speak = async (texts, onStart = () => {}) => {
		let isAnnounced = false
		const announce = () => {
			if (isAnnounced) return
			isAnnounced = true
			onStart()
		}
		const spokenTexts = texts.filter(Boolean)
		if (!spokenTexts.length) {
			announce()
			return
		}
		isSpeaking.value = true
		try {
			const loadedRecordings = spokenTexts.map(text => hasAllRecordings ? prepareRecording(text) : null)
			for (const [index, text] of spokenTexts.entries()) {
				await speakText(text, loadedRecordings[index], announce)
			}
		} finally {
			announce()
			isSpeaking.value = false
		}
	}

	const stop = () => {
		if (currentRecording) {
			currentRecording.onended = null
			currentRecording.onerror = null
			currentRecording.pause()
			currentRecording = null
		}
		if (Capacitor.isNativePlatform()) TextToSpeech.stop().catch(() => {})
		else if ('speechSynthesis' in window) window.speechSynthesis.cancel()
		isSpeaking.value = false
	}

	return { isSpeaking, prepareVoice, speak, stop }
}
