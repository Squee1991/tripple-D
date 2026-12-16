import { ref } from 'vue'

const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/ogg;codecs=opus']
const MAX_SECONDS = 20
const VOICE_LEVEL = 0.03
const VOICE_FRAMES = 4
const METER_INTERVAL_MS = 50

export function useSpeechRecorder() {
	const isRecording = ref(false)
	let mediaRecorder = null
	let stream = null
	let stopTimer = null
	let isCancelled = false
	let audioContext = null
	let meterTimer = null
	let loudFrames = 0
	let isMeterWorking = false

	const pickMimeType = () => {
		if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return ''
		return MIME_TYPES.find(type => MediaRecorder.isTypeSupported(type)) || ''
	}

	const startMeter = () => {
		loudFrames = 0
		isMeterWorking = false
		const AudioContextClass = window.AudioContext || window.webkitAudioContext
		if (!AudioContextClass) return
		try {
			audioContext = new AudioContextClass()
			const analyser = audioContext.createAnalyser()
			analyser.fftSize = 1024
			audioContext.createMediaStreamSource(stream).connect(analyser)
			const samples = new Uint8Array(analyser.fftSize)
			isMeterWorking = true
			meterTimer = setInterval(() => {
				analyser.getByteTimeDomainData(samples)
				let sum = 0
				for (const sample of samples) {
					const level = (sample - 128) / 128
					sum += level * level
				}
				if (Math.sqrt(sum / samples.length) >= VOICE_LEVEL) loudFrames++
			}, METER_INTERVAL_MS)
		} catch (error) {
			isMeterWorking = false
		}
	}

	const stopMeter = () => {
		clearInterval(meterTimer)
		meterTimer = null
		audioContext?.close().catch(() => {})
		audioContext = null
	}

	const releaseMicrophone = () => {
		clearTimeout(stopTimer)
		stopTimer = null
		stopMeter()
		stream?.getTracks().forEach(track => track.stop())
		stream = null
	}

	const blobToBase64 = (blob) => new Promise((resolve, reject) => {
		const reader = new FileReader()
		reader.onloadend = () => resolve(String(reader.result).split('base64,')[1] || '')
		reader.onerror = reject
		reader.readAsDataURL(blob)
	})

	const isSupported = () => Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined'

	const stop = () => {
		if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop()
	}

	const cancel = () => {
		isCancelled = true
		stop()
		releaseMicrophone()
		isRecording.value = false
	}

	const start = async () => {
		isCancelled = false
		stream = await navigator.mediaDevices.getUserMedia({ audio: true })
		const mimeType = pickMimeType()
		mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
		const chunks = []

		const recording = new Promise(resolve => {
			mediaRecorder.ondataavailable = (event) => {
				if (event.data?.size) chunks.push(event.data)
			}
			mediaRecorder.onstop = async () => {
				const hasVoice = !isMeterWorking || loudFrames >= VOICE_FRAMES
				releaseMicrophone()
				isRecording.value = false
				if (isCancelled || !chunks.length) {
					resolve(null)
					return
				}
				const recordedType = mediaRecorder.mimeType || mimeType || 'audio/webm'
				const audioBase64 = await blobToBase64(new Blob(chunks, { type: recordedType }))
				resolve({ audioBase64, mimeType: recordedType, durationMs: Date.now() - startedAt, hasVoice })
			}
		})

		const startedAt = Date.now()
		startMeter()
		mediaRecorder.start()
		isRecording.value = true
		stopTimer = setTimeout(stop, MAX_SECONDS * 1000)
		return recording
	}

	return { isRecording, isSupported, start, stop, cancel }
}
