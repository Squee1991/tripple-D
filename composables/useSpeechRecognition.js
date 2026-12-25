import { ref } from 'vue'
import { Capacitor } from '@capacitor/core'
import { SpeechRecognition } from '@capacitor-community/speech-recognition'

const LANGUAGE = 'de-DE'
const MAX_ALTERNATIVES = 5
const FINAL_RESULT_WAIT_MS = 700
const FIRST_WORD_WAIT_MS = 15000
const THINKING_PAUSE_MS = 4000
const MAX_LISTENING_MS = 60000
const EARLY_END_MS = 1500
const RETRY_DELAY_MS = 300
const DEVICE_RESUME_DELAY_MS = 400
const PERMISSION_ERRORS = ['not-allowed', 'audio-capture']
const UNAVAILABLE_ERRORS = ['network', 'service-not-allowed', 'language-not-supported']

const joinVariants = (firstPart, secondPart) => {
	if (!firstPart.length) return secondPart
	if (!secondPart.length) return firstPart
	const variantCount = Math.max(firstPart.length, secondPart.length)
	return Array.from({ length: variantCount }, (_, index) =>
		`${firstPart[index] || firstPart[0]} ${secondPart[index] || secondPart[0]}`)
}

export function useSpeechRecognition() {
	const isListening = ref(false)
	let spokenBefore = []
	let transcripts = []
	let isAnswerComplete = null
	let finishListening = null
	let listeners = []
	let browserRecognition = null
	let limitTimer = null
	let silenceTimer = null
	let restartTimer = null
	let startedAt = 0
	let hasRetried = false
	let isStopRequested = false
	const failure = ref('')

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

	const getSpokenVariants = () => joinVariants(spokenBefore, transcripts)

	const waitForSilence = (delay) => {
		clearTimeout(silenceTimer)
		silenceTimer = setTimeout(stop, delay)
	}

	const rememberTranscripts = (matches) => {
		const cleanMatches = (matches || []).map(match => String(match || '').trim()).filter(Boolean)
		if (!cleanMatches.length) return
		const hasNewWords = cleanMatches[0].toLowerCase() !== transcripts[0]?.toLowerCase()
		transcripts = cleanMatches
		if (!finishListening || isStopRequested) return
		if (isAnswerComplete?.(getSpokenVariants())) stop()
		else if (hasNewWords) waitForSilence(THINKING_PAUSE_MS)
	}

	const removeListeners = async () => {
		const activeListeners = listeners
		listeners = []
		await Promise.all(activeListeners.map(listener => listener.remove().catch(() => {})))
	}

	const hasSpoken = () => Boolean(spokenBefore.length || transcripts.length)

	const shouldRestart = () => {
		if (isStopRequested || failure.value) return false
		return hasSpoken() || (!hasRetried && Date.now() - startedAt < EARLY_END_MS)
	}

	const getRestartDelay = () => {
		if (!transcripts.length) return RETRY_DELAY_MS
		return Capacitor.isNativePlatform() ? DEVICE_RESUME_DELAY_MS : 0
	}

	const restart = () => {
		hasRetried = true
		restartTimer = setTimeout(async () => {
			await removeListeners()
			restartTimer = null
			if (isStopRequested) return
			spokenBefore = getSpokenVariants()
			transcripts = []
			await startRecognizer()
		}, getRestartDelay())
	}

	const complete = () => {
		if (!finishListening || (restartTimer && !isStopRequested)) return
		if (shouldRestart()) {
			restart()
			return
		}
		clearTimeout(limitTimer)
		clearTimeout(silenceTimer)
		const resolveListening = finishListening
		finishListening = null
		setTimeout(async () => {
			isListening.value = false
			await removeListeners()
			resolveListening([...getSpokenVariants()])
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
		browserRecognition.continuous = !/Android/i.test(navigator.userAgent)
		browserRecognition.maxAlternatives = MAX_ALTERNATIVES
		browserRecognition.onresult = (event) => {
			const phraseParts = Array.from(event.results, result =>
				Array.from(result, alternative => alternative.transcript.trim()).filter(Boolean))
			rememberTranscripts(phraseParts.reduce(joinVariants, []))
		}
		browserRecognition.onerror = (event) => {
			console.error('Speech recognition:', event.error)
			if (PERMISSION_ERRORS.includes(event.error)) failure.value = 'permission'
			else if (UNAVAILABLE_ERRORS.includes(event.error)) failure.value = 'unavailable'
		}
		browserRecognition.onend = complete
		browserRecognition.start()
	}

	const startRecognizer = async () => {
		startedAt = Date.now()
		try {
			if (Capacitor.isNativePlatform()) await listenOnDevice()
			else listenInBrowser()
		} catch (error) {
			console.error(error)
			complete()
		}
	}

	const listen = async (isComplete = null) => {
		if (isListening.value) return []
		spokenBefore = []
		transcripts = []
		isAnswerComplete = isComplete
		failure.value = ''
		hasRetried = false
		isStopRequested = false
		isListening.value = true
		const result = new Promise(resolve => {
			finishListening = resolve
		})
		limitTimer = setTimeout(stop, MAX_LISTENING_MS)
		waitForSilence(FIRST_WORD_WAIT_MS)
		await startRecognizer()
		return result
	}

	const stopRecognizer = async () => {
		if (Capacitor.isNativePlatform()) await SpeechRecognition.stop()
		else browserRecognition?.stop()
	}

	const stop = async () => {
		if (!isListening.value || isStopRequested) return
		isStopRequested = true
		await stopRecognizer().catch(() => {})
		complete()
	}

	return { isListening, failure, isSupported, askPermission, listen, stop }
}
