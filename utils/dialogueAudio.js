export const DIALOGUE_AUDIO_BUCKET = 'tripple-d-dev.firebasestorage.app'
export const DIALOGUE_AUDIO_FOLDER = 'audio/dialogues'

const hashText = async (text) => {
	const bytes = new TextEncoder().encode(text.trim())
	const digest = await crypto.subtle.digest('SHA-1', bytes)
	return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

export const getDialogueAudioPath = async (text) => `${DIALOGUE_AUDIO_FOLDER}/${await hashText(text)}.mp3`

export const getDialogueAudioUrl = async (text) => {
	const storagePath = encodeURIComponent(await getDialogueAudioPath(text))
	return `https://firebasestorage.googleapis.com/v0/b/${DIALOGUE_AUDIO_BUCKET}/o/${storagePath}?alt=media`
}
