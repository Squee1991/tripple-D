const NUMBER_WORDS = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf']
const WORDS_PER_ALLOWED_MISS = 6
const LONG_WORD_LENGTH = 4

const normalizeGermanWord = (word) => {
	const cleanWord = String(word)
		.toLowerCase()
		.replace(/ß/g, 'ss')
		.replace(/[’'`´]/g, '')
		.replace(/[^a-z0-9äöü]/g, '')
	const isNumber = /^\d+$/.test(cleanWord)
	return (isNumber && NUMBER_WORDS[Number(cleanWord)]) || cleanWord
}

const splitIntoWords = (text) => String(text).split(/\s+/).map(normalizeGermanWord).filter(Boolean)

const getEditDistance = (first, second) => {
	let previousRow = Array.from({ length: second.length + 1 }, (_, index) => index)
	for (let firstIndex = 1; firstIndex <= first.length; firstIndex++) {
		const currentRow = [firstIndex]
		for (let secondIndex = 1; secondIndex <= second.length; secondIndex++) {
			const substitutionCost = first[firstIndex - 1] === second[secondIndex - 1] ? 0 : 1
			currentRow.push(Math.min(
				previousRow[secondIndex] + 1,
				currentRow[secondIndex - 1] + 1,
				previousRow[secondIndex - 1] + substitutionCost
			))
		}
		previousRow = currentRow
	}
	return previousRow[second.length]
}

const isSameWord = (expectedWord, spokenWord) => {
	if (expectedWord === spokenWord) return true
	if (expectedWord.length < LONG_WORD_LENGTH) return false
	return getEditDistance(expectedWord, spokenWord) <= 1
}

const findMatchedIndexes = (expectedWords, spokenWords) => {
	const table = Array.from({ length: expectedWords.length + 1 }, () => new Array(spokenWords.length + 1).fill(0))
	for (let expectedIndex = expectedWords.length - 1; expectedIndex >= 0; expectedIndex--) {
		for (let spokenIndex = spokenWords.length - 1; spokenIndex >= 0; spokenIndex--) {
			table[expectedIndex][spokenIndex] = isSameWord(expectedWords[expectedIndex], spokenWords[spokenIndex])
				? table[expectedIndex + 1][spokenIndex + 1] + 1
				: Math.max(table[expectedIndex + 1][spokenIndex], table[expectedIndex][spokenIndex + 1])
		}
	}
	const matchedIndexes = new Set()
	let expectedIndex = 0
	let spokenIndex = 0
	while (expectedIndex < expectedWords.length && spokenIndex < spokenWords.length) {
		if (isSameWord(expectedWords[expectedIndex], spokenWords[spokenIndex])) {
			matchedIndexes.add(expectedIndex)
			expectedIndex++
			spokenIndex++
		} else if (table[expectedIndex + 1][spokenIndex] >= table[expectedIndex][spokenIndex + 1]) {
			expectedIndex++
		} else {
			spokenIndex++
		}
	}
	return matchedIndexes
}

const compareWithTranscript = (expected, transcript) => {
	const expectedTokens = String(expected).split(/\s+/).filter(Boolean)
	const expectedWords = expectedTokens.map(normalizeGermanWord)
	const countedWords = expectedWords.filter(Boolean)
	const matchedIndexes = findMatchedIndexes(countedWords, splitIntoWords(transcript))
	let countedIndex = 0
	const words = expectedTokens.map((token, tokenIndex) => {
		if (!expectedWords[tokenIndex]) return { text: token, isMatched: true }
		const isMatched = matchedIndexes.has(countedIndex)
		countedIndex++
		return { text: token, isMatched }
	})
	const missedCount = countedWords.length - matchedIndexes.size
	const allowedMisses = Math.floor(countedWords.length / WORDS_PER_ALLOWED_MISS)
	return { transcript, words, matchedCount: matchedIndexes.size, isCorrect: missedCount <= allowedMisses }
}

export function compareSpokenPhrase(expected, transcripts) {
	const results = (transcripts || []).map(transcript => compareWithTranscript(expected, transcript))
	if (!results.length) return null
	return results.reduce((best, result) => {
		if (result.isCorrect !== best.isCorrect) return result.isCorrect ? result : best
		return result.matchedCount > best.matchedCount ? result : best
	})
}

export function isWholePhraseSaid(expected, transcripts) {
	return Boolean(compareSpokenPhrase(expected, transcripts)?.words.every(word => word.isMatched))
}
