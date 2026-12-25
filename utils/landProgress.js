import { OLD_QUEST_LANDS } from '~/utils/questLandMap.js'
import { regions } from '~/utils/regions.js'
import { isRegionVisible } from '~/utils/germanLevel.js'
import { LAND_QUESTS } from '~/utils/landQuests.js'
import { OPEN_ALL_FOR_TESTING } from '~/utils/testingAccess.js'

// Сколько квестов земли пройдено (success), для кольца вокруг земли на карте.
// Квест засчитан и по старому id (alias), пока прогресс не перенесён на новый.
export function landCompletion(questProgress, landId) {
	const quests = LAND_QUESTS[landId] || []
	const done = quests.filter(ids => ids.some(id => questProgress?.[id]?.success)).length
	return { done, total: quests.length }
}

const LAND_ORDER = Object.values(regions).flat()

// Земля перед этой по карте (по всему курсу), у первой земли её нет
export function previousRegion(regionId) {
	const i = LAND_ORDER.findIndex(r => r.id === regionId)
	return i > 0 ? LAND_ORDER[i - 1] : null
}

// Предыдущая земля пройдена целиком: тогда эта земля открыта, даже если уровня пока не хватает
export function isPrevLandDone(questProgress, regionId) {
	const prev = previousRegion(regionId)
	if (!prev) return false
	const { done, total } = landCompletion(questProgress, prev.id)
	return total > 0 && done >= total
}

// Земли, в которых у игрока уже есть прогресс. Такая земля всегда открыта, даже если
// после перестройки карты она требует больший уровень: человек учил, значит доступ остаётся.
// В старых записях нет поля region, для них земля определяется по id квеста.
export function landsWithProgress(questProgress) {
	const lands = new Set()
	for (const [questId, entry] of Object.entries(questProgress || {})) {
		if (!entry) continue
		const land = entry.region || OLD_QUEST_LANDS[questId]
		if (land) lands.add(land)
	}
	return lands
}

function visibleLands(germanLevel) {
	return LAND_ORDER.filter(region => isRegionVisible(region.id, germanLevel))
}

function furthestPlayedIndex(lands, questProgress) {
	const playedLands = landsWithProgress(questProgress)
	return lands.findLastIndex(region => playedLands.has(region.id))
}

function isOpenedByLegacyLevel(lands, landIndex, legacyLevel) {
	if (!legacyLevel) return false
	return (lands[landIndex].level || 0) - (lands[0].level || 0) <= legacyLevel
}

export function isLandOpen(questProgress, regionId, germanLevel, legacyLevel = 0) {
	if (OPEN_ALL_FOR_TESTING) return true
	const lands = visibleLands(germanLevel)
	const landIndex = lands.findIndex(region => region.id === regionId)
	if (landIndex === -1) return false
	if (landIndex === 0) return true
	return landIndex <= furthestPlayedIndex(lands, questProgress)
		|| isPrevLandDone(questProgress, regionId)
		|| isOpenedByLegacyLevel(lands, landIndex, legacyLevel)
}

export function nextQuest(questProgress, germanLevel) {
	const lands = visibleLands(germanLevel)
	const startIndex = Math.max(furthestPlayedIndex(lands, questProgress), 0)
	for (const region of lands.slice(startIndex)) {
		const quests = LAND_QUESTS[region.id] || []
		const questIndex = quests.findIndex(questIds => !questIds.some(questId => questProgress?.[questId]?.success))
		if (questIndex !== -1) {
			return { region, questId: quests[questIndex][0], number: questIndex + 1, total: quests.length }
		}
	}
	return null
}
