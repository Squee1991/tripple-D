import { ref } from 'vue'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { TextToSpeech } from '@capacitor-community/text-to-speech'
import { Capacitor } from '@capacitor/core'

const LEVEL_GAIN = 5
const LEVEL_SMOOTHING = 0.45

export function useHedgehogVoice() {
	const isSpeaking = ref(false)
	const mouthLevel = ref(null)
	const clips = new Map()
	let audioContext = null
	let analyser = null
	let currentSource = null
	let frameId = null

	const ensureContext = async () => {
		if (!audioContext) {
			audioContext = new (window.AudioContext || window.webkitAudioContext)()
			analyser = audioContext.createAnalyser()
			analyser.fftSize = 1024
			analyser.connect(audioContext.destination)
		}
		if (audioContext.state === 'suspended') await audioContext.resume()
	}

	const base64ToArrayBuffer = (base64) => {
		const binary = atob(base64)
		const bytes = new Uint8Array(binary.length)
		for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
		return bytes.buffer
	}

	const loadClip = (text) => {
		if (!clips.has(text)) {
			const hedgehogVoice = httpsCallable(getFunctions(undefined, 'us-central1'), 'hedgehogVoice')
			const clip = hedgehogVoice({ text })
				.then(async response => {
					if (response.data?.error || !response.data?.audio) throw new Error(response.data?.error || 'NO_AUDIO')
					await ensureContext()
					return audioContext.decodeAudioData(base64ToArrayBuffer(response.data.audio))
				})
				.catch(error => {
					clips.delete(text)
					throw error
				})
			clips.set(text, clip)
		}
		return clips.get(text)
	}

	const trackLevel = () => {
		const samples = new Uint8Array(analyser.fftSize)
		const measure = () => {
			analyser.getByteTimeDomainData(samples)
			let sum = 0
			for (const sample of samples) {
				const centered = (sample - 128) / 128
				sum += centered * centered
			}
			const loudness = Math.min(1, Math.sqrt(sum / samples.length) * LEVEL_GAIN)
			mouthLevel.value = (mouthLevel.value || 0) * LEVEL_SMOOTHING + loudness * (1 - LEVEL_SMOOTHING)
			frameId = requestAnimationFrame(measure)
		}
		measure()
	}

	const playClip = (buffer) => new Promise(resolve => {
		currentSource = audioContext.createBufferSource()
		currentSource.buffer = buffer
		currentSource.connect(analyser)
		currentSource.onended = () => {
			cancelAnimationFrame(frameId)
			mouthLevel.value = 0
			currentSource = null
			resolve()
		}
		trackLevel()
		currentSource.start()
	})

	const speakWithDevice = async (text) => {
		mouthLevel.value = null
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

	const speak = async (text) => {
		isSpeaking.value = true
		try {
			await ensureContext()
			const buffer = await loadClip(text)
			await playClip(buffer)
		} catch (error) {
			console.error(error)
			await speakWithDevice(text)
		} finally {
			isSpeaking.value = false
			mouthLevel.value = 0
		}
	}

	const stop = () => {
		cancelAnimationFrame(frameId)
		if (currentSource) {
			currentSource.onended = null
			currentSource.stop()
			currentSource = null
		}
		if (Capacitor.isNativePlatform()) TextToSpeech.stop().catch(() => {})
		else if ('speechSynthesis' in window) window.speechSynthesis.cancel()
		isSpeaking.value = false
		mouthLevel.value = 0
	}

	return { isSpeaking, mouthLevel, ensureContext, speak, stop }
}
