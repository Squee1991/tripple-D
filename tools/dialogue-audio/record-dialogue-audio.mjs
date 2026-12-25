import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import admin from 'firebase-admin'
import { Mp3Encoder } from '@breezystack/lamejs'
import { DIALOGUE_AUDIO_BUCKET, getDialogueAudioPath } from '../../utils/dialogueAudio.js'
import { DIALOGUE_REACTIONS } from '../../utils/dialogueReactions.js'

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const DIALOGUES_DIRECTORY = path.join(PROJECT_ROOT, 'public/dialogues')
const SERVICE_ACCOUNT_PATH = path.join(PROJECT_ROOT, 'service-account-dev.json')

const VOICE_MODEL = 'gemini-3.8-flash-lite-tts'
const VOICE_NAME = 'Leda'
const VOICE_STYLE = 'young woman, native speaker from Germany, standard German pronunciation, never an English accent, friendly, speaking slowly and clearly for a beginner'
const VOICE_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions'
const RATE_LIMIT_ATTEMPTS = 5
const RATE_LIMIT_FALLBACK_SECONDS = 30

const DEFAULT_SAMPLE_RATE = 24000
const MP3_BITRATE = 48
const MP3_FRAME_SAMPLES = 1152

const readOptions = () => {
	const argumentsList = process.argv.slice(2)
	const landIndex = argumentsList.indexOf('--land')
	return {
		land: landIndex >= 0 ? argumentsList[landIndex + 1] : null,
		shouldOverwrite: argumentsList.includes('--force')
	}
}

const readDialogueTexts = (land) => {
	const fileNames = fs.readdirSync(DIALOGUES_DIRECTORY)
		.filter(fileName => fileName.endsWith('.json'))
		.filter(fileName => !land || fileName === `${land}.json`)
	const texts = fileNames.flatMap(fileName => {
		const dialogue = JSON.parse(fs.readFileSync(path.join(DIALOGUES_DIRECTORY, fileName), 'utf8'))
		return dialogue.lines.map(line => line.hedgehog.trim())
	})
	const reactions = land ? [] : Object.values(DIALOGUE_REACTIONS).map(reaction => reaction.german)
	return [...new Set([...reactions, ...texts])]
}

const findAudioData = (node) => {
	if (!node || typeof node !== 'object') return null
	if (node.type === 'audio' && typeof node.data === 'string') return node.data
	const children = Array.isArray(node) ? node : Object.values(node)
	let found = null
	for (const child of children) {
		const data = findAudioData(child)
		if (data) found = data
	}
	return found
}

const wait = (milliseconds) => new Promise(resolve => setTimeout(resolve, milliseconds))

const readRetryDelay = (responseText) => {
	const seconds = Number(responseText.match(/retry in (\d+)/i)?.[1])
	return ((seconds || RATE_LIMIT_FALLBACK_SECONDS) + 1) * 1000
}

const generateSpeech = async (text, apiKey) => {
	for (let attempt = 1; attempt <= RATE_LIMIT_ATTEMPTS; attempt++) {
		try {
			return await requestSpeech(text, apiKey)
		} catch (error) {
			if (!error.retryDelay || attempt === RATE_LIMIT_ATTEMPTS) throw error
			console.log(`  rate limit, waiting ${Math.round(error.retryDelay / 1000)} s`)
			await wait(error.retryDelay)
		}
	}
}

const requestSpeech = async (text, apiKey) => {
	const response = await fetch(VOICE_ENDPOINT, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			'x-goog-api-key': apiKey
		},
		body: JSON.stringify({
			model: VOICE_MODEL,
			input: [{
				type: 'user_input',
				content: [{
					type: 'text',
					text,
					annotations: [{ type: 'speech_metadata', style: VOICE_STYLE }]
				}]
			}],
			response_format: { type: 'audio', mime_type: 'audio/wav' },
			generation_config: { speech_config: [{ voice: VOICE_NAME }] }
		})
	})
	const responseText = await response.text()
	if (!response.ok) {
		const error = new Error(`Gemini ${response.status}: ${responseText.slice(0, 300)}`)
		if (response.status === 429 && /per day/i.test(responseText)) error.isDailyLimit = true
		else if (response.status === 429) error.retryDelay = readRetryDelay(responseText)
		throw error
	}
	const audio = findAudioData(JSON.parse(responseText))
	if (!audio) throw new Error('Gemini returned no audio')
	return Buffer.from(audio, 'base64')
}

const toSamples = (bytes) => {
	const alignedBytes = new Uint8Array(bytes.length - (bytes.length % 2))
	alignedBytes.set(bytes.subarray(0, alignedBytes.length))
	return new Int16Array(alignedBytes.buffer)
}

const readWav = (wav) => {
	if (wav.toString('ascii', 0, 4) !== 'RIFF') {
		return { sampleRate: DEFAULT_SAMPLE_RATE, samples: toSamples(wav) }
	}
	let sampleRate = DEFAULT_SAMPLE_RATE
	let channelCount = 1
	let offset = 12
	while (offset + 8 <= wav.length) {
		const chunkName = wav.toString('ascii', offset, offset + 4)
		const chunkSize = wav.readUInt32LE(offset + 4)
		const chunkStart = offset + 8
		if (chunkName === 'fmt ') {
			channelCount = wav.readUInt16LE(chunkStart + 2)
			sampleRate = wav.readUInt32LE(chunkStart + 4)
		}
		if (chunkName === 'data') {
			if (channelCount !== 1) throw new Error(`Expected mono audio, got ${channelCount} channels`)
			const dataEnd = Math.min(chunkStart + chunkSize, wav.length)
			return { sampleRate, samples: toSamples(wav.subarray(chunkStart, dataEnd)) }
		}
		offset = chunkStart + chunkSize + (chunkSize % 2)
	}
	throw new Error('WAV file has no data chunk')
}

const encodeMp3 = ({ sampleRate, samples }) => {
	const encoder = new Mp3Encoder(1, sampleRate, MP3_BITRATE)
	const frames = []
	for (let start = 0; start < samples.length; start += MP3_FRAME_SAMPLES) {
		const frame = encoder.encodeBuffer(samples.subarray(start, start + MP3_FRAME_SAMPLES))
		if (frame.length) frames.push(Buffer.from(frame))
	}
	const lastFrame = encoder.flush()
	if (lastFrame.length) frames.push(Buffer.from(lastFrame))
	return Buffer.concat(frames)
}

const recordText = async ({ text, bucket, apiKey, shouldOverwrite }) => {
	const storageFile = bucket.file(await getDialogueAudioPath(text))
	const [isRecorded] = await storageFile.exists()
	if (isRecorded && !shouldOverwrite) return 'skipped'
	const mp3 = encodeMp3(readWav(await generateSpeech(text, apiKey)))
	await storageFile.save(mp3, {
		contentType: 'audio/mpeg',
		metadata: { cacheControl: 'public, max-age=31536000' }
	})
	return 'recorded'
}

const main = async () => {
	const apiKey = process.env.GEMINI_API_KEY
	if (!apiKey) throw new Error('Set GEMINI_API_KEY before running the script')
	const { land, shouldOverwrite } = readOptions()
	const texts = readDialogueTexts(land)
	if (!texts.length) throw new Error(land ? `No dialogue found for land "${land}"` : 'No dialogues found')

	admin.initializeApp({
		credential: admin.credential.cert(JSON.parse(fs.readFileSync(SERVICE_ACCOUNT_PATH, 'utf8'))),
		storageBucket: DIALOGUE_AUDIO_BUCKET
	})
	const bucket = admin.storage().bucket()

	const summary = { recorded: 0, skipped: 0, failed: 0 }
	for (const text of texts) {
		try {
			const result = await recordText({ text, bucket, apiKey, shouldOverwrite })
			summary[result] += 1
			console.log(`${result}: ${text}`)
		} catch (error) {
			if (error.isDailyLimit) {
				console.error('Daily Gemini limit reached, run the script again tomorrow')
				break
			}
			summary.failed += 1
			console.error(`failed: ${text}\n  ${error.message}`)
		}
	}
	console.log(`\nRecorded ${summary.recorded}, skipped ${summary.skipped}, failed ${summary.failed} of ${texts.length}`)
	if (summary.failed) process.exitCode = 1
}

main().catch(error => {
	console.error(error.message)
	process.exit(1)
})
