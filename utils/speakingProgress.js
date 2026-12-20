const STORAGE_KEY = 'quest_speaking_results'

const readAllResults = () => {
	try {
		return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
	} catch {
		return {}
	}
}

export function getRegionSpeakingResults(regionId) {
	return readAllResults()[regionId] || {}
}

export function saveSpeakingResult(regionId, stopId, correctCount) {
	const allResults = readAllResults()
	const regionResults = allResults[regionId] || {}
	regionResults[stopId] = Math.max(Number(regionResults[stopId] || 0), correctCount)
	allResults[regionId] = regionResults
	localStorage.setItem(STORAGE_KEY, JSON.stringify(allResults))
}
