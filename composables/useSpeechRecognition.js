import { ref } from 'vue'
import { Capacitor } from '@capacitor/core'
import { SpeechRecognition } from '@capacitor-community/speech-recognition'

const LANGUAGE = 'de-DE'
const MAX_ALTERNATIVES = 5
const FINAL_RESULT_WAIT_MS = 700
const MAX_LISTENING_MS = 15000

export function useSpeechRecognition() {
	const isListening = ref(false)
	let transcripts = []
	let finishListening = null
	let listeners = []
	let browserRecognition = null
	let limitTimer = null

	const getBrowserRecognitionClass = () => window.SpeechRecognition || window.webkitSpeechRecognition || null

	const isSupported = async () => {
		if (!Capacitor.isNativePlatform()) return Boolean(getBrowserRecognitionClass())
		try {
			const { available } = await SpeechRecognition.available()
			return available
		} catch {
			return false
		}
	}

	const askPermission = async () => {
		if (!Capacitor.isNativePlatform()) return true
		try {
			const current = await SpeechRecognition.checkPermissions()
			if (current.speechRecognition === 'granted') return true
			const requested = await SpeechRecognition.requestPermissions()
			return requested.speechRecognition === 'granted'
		} catch {
			return false
		}
	}

	const rememberTranscripts = (matches) => {
		const cleanMatches = (matches || []).map(match => String(match || '').trim()).filter(Boolean)
		if (cleanMatches.length) transcripts = cleanMatches
	}

	const removeListeners = async () => {
		const activeListeners = listeners
		listeners = []
		await Promise.all(activeListeners.map(listener => listener.remove().catch(() => {})))
	}

	const complete = () => {
		clearTimeout(limitTimer)
		if (!finishListening) return
		const resolveListening = finishListening
		finishListening = null
		setTimeout(async () => {
			isListening.value = false
			await removeListeners()
			resolveListening([...transcripts])
		}, FINAL_RESULT_WAIT_MS)
	}

	const listenOnDevice = async () => {
		listeners = await Promise.all([
			SpeechRecognition.addListener('partialResults', data => rememberTranscripts(data.matches)),
			SpeechRecognition.addListener('listeningState', data => {
				if (data.status === 'stopped') complete()
			})
		])
		await SpeechRecognition.start({
			language: LANGUAGE,
			maxResults: MAX_ALTERNATIVES,
			partialResults: true,
			popup: false
		})
	}

	const listenInBrowser = () => {
		const RecognitionClass = getBrowserRecognitionClass()
		browserRecognition = new RecognitionClass()
		browserRecognition.lang = LANGUAGE
		browserRecognition.interimResults = true
		browserRecognition.maxAlternatives = MAX_ALTERNATIVES
		browserRecognition.onresult = (event) => {
			const latestResult = event.results[event.results.length - 1]
			rememberTranscripts(Array.from(latestResult, alternative => alternative.transcript))
		}
		browserRecognition.onerror = complete
		browserRecognition.onend = complete
		browserRecognition.start()
	}

	const listen = async () => {
		if (isListening.value) return []
		transcripts = []
		isListening.value = true
		const result = new Promise(resolve => {
			finishListening = resolve
		})
		limitTimer = setTimeout(stop, MAX_LISTENING_MS)
		try {
			if (Capacitor.isNativePlatform()) await listenOnDevice()
			else listenInBrowser()
		} catch {
			complete()
		}
		return result
	}

	const stopRecognizer = async () => {
		if (Capacitor.isNativePlatform()) await SpeechRecognition.stop()
		else browserRecognition?.stop()
	}

	const stop = async () => {
		if (!isListening.value) return
		await stopRecognizer().catch(() => {})
		complete()
	}

	return { isListening, isSupported, askPermission, listen, stop }
}
