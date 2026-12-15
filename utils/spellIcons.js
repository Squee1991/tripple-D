const icons = import.meta.glob('../assets/images/spellIcons/*.svg', { eager: true, import: 'default' })

const iconById = Object.fromEntries(
	Object.entries(icons).map(([path, url]) => [path.split('/').pop().replace('.svg', ''), url])
)

const FALLBACK_EMOJI = { der: '⚔️', die: '✨', das: '🛡️' }

export function spellIcon(spellId) {
	return iconById[spellId] || ''
}

export function spellFallback(article) {
	return FALLBACK_EMOJI[article] || '❔'
}
