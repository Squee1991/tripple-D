import { ref } from 'vue'

const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/ogg;codecs=opus']
const MAX_SECONDS = 20

export function useSpeechRecorder() {
	const isRecording = ref(false)
	let mediaRecorder = null
	let stream = null
	let stopTimer = null
	let isCancelled = false

	const pickMimeType = () => {
		if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return ''
		return MIME_TYPES.find(type => MediaRecorder.isTypeSupported(type)) || ''
	}

	const releaseMicrophone = () => {
		clearTimeout(stopTimer)
		stopTimer = null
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
				releaseMicrophone()
				isRecording.value = false
				if (isCancelled || !chunks.length) {
					resolve(null)
					return
				}
				const recordedType = mediaRecorder.mimeType || mimeType || 'audio/webm'
				const audioBase64 = await blobToBase64(new Blob(chunks, { type: recordedType }))
				resolve({ audioBase64, mimeType: recordedType, durationMs: Date.now() - startedAt })
			}
		})

		const startedAt = Date.now()
		mediaRecorder.start()
		isRecording.value = true
		stopTimer = setTimeout(stop, MAX_SECONDS * 1000)
		return recording
	}

	return { isRecording, isSupported, start, stop, cancel }
}
