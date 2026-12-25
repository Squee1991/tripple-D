import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import admin from 'firebase-admin'
import { DIALOGUE_AUDIO_BUCKET, DIALOGUE_AUDIO_FOLDER, getDialogueAudioPath } from '../../utils/dialogueAudio.js'
import { DIALOGUE_REACTIONS } from '../../utils/dialogueReactions.js'

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const DIALOGUES_DIRECTORY = path.join(PROJECT_ROOT, 'public/dialogues')
const SERVICE_ACCOUNT_PATH = path.join(PROJECT_ROOT, 'service-account-dev.json')

const readUsedPaths = async () => {
	const texts = fs.readdirSync(DIALOGUES_DIRECTORY)
		.filter(fileName => fileName.endsWith('.json'))
		.flatMap(fileName => JSON.parse(fs.readFileSync(path.join(DIALOGUES_DIRECTORY, fileName), 'utf8')).lines)
		.map(line => line.hedgehog.trim())
	const reactions = Object.values(DIALOGUE_REACTIONS).map(reaction => reaction.german)
	const paths = await Promise.all([...new Set([...reactions, ...texts])].map(getDialogueAudioPath))
	return new Set(paths)
}

const main = async () => {
	const shouldDelete = process.argv.includes('--delete')
	admin.initializeApp({
		credential: admin.credential.cert(JSON.parse(fs.readFileSync(SERVICE_ACCOUNT_PATH, 'utf8'))),
		storageBucket: DIALOGUE_AUDIO_BUCKET
	})
	const bucket = admin.storage().bucket()
	const usedPaths = await readUsedPaths()
	const [files] = await bucket.getFiles({ prefix: `${DIALOGUE_AUDIO_FOLDER}/` })
	const unusedFiles = files.filter(file => file.name.endsWith('.mp3') && !usedPaths.has(file.name))
	const storedPaths = new Set(files.map(file => file.name))
	const missingCount = [...usedPaths].filter(usedPath => !storedPaths.has(usedPath)).length

	console.log(`Stored ${files.length}, used lines ${usedPaths.size}, unused ${unusedFiles.length}, not recorded ${missingCount}`)
	if (!shouldDelete) {
		console.log('Dry run, add --delete to remove the unused files')
		return
	}
	for (const file of unusedFiles) await file.delete()
	console.log(`Deleted ${unusedFiles.length}`)
}

main().catch(error => {
	console.error(error.message)
	process.exit(1)
})
