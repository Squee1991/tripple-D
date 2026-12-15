export const ARTICLES = ['der', 'die', 'das']
export const HERO_HP = 20
export const START_HAND = 3
export const MAX_HAND = 6
export const MAX_FIELD = 5
export const BOT_ACCURACY = 0.85

export const DECK_SIZE = 16

let nextUid = 1

export function shuffle(list) {
	const copy = [...list]
	for (let index = copy.length - 1; index > 0; index--) {
		const swap = Math.floor(Math.random() * (index + 1))
		;[copy[index], copy[swap]] = [copy[swap], copy[index]]
	}
	return copy
}

export function randomItem(list) {
	return list[Math.floor(Math.random() * list.length)]
}

export function opponentOf(sideKey) {
	return sideKey === 'player' ? 'bot' : 'player'
}

export function buildDeck(themeWords, spells, chosenWords = []) {
	const playable = themeWords.filter(word => ARTICLES.includes(word.article))
	const chosen = playable.filter(word => chosenWords.includes(word.de))
	const rest = shuffle(playable.filter(word => !chosenWords.includes(word.de)))
	const picked = [...chosen, ...rest].slice(0, DECK_SIZE)
	const spellLists = Object.fromEntries(ARTICLES.map(article => [article, shuffle(spells[article] || [])]))
	const used = { der: 0, die: 0, das: 0 }
	return picked.map(word => {
		const list = spellLists[word.article]
		const spell = list[used[word.article]++ % list.length]
		return { ...word, spell }
	})
}

function makeCard(entry) {
	return {
		uid: nextUid++,
		de: entry.de,
		ru: entry.ru,
		article: entry.article,
		spell: entry.spell,
		attack: entry.spell.defaultAttack,
		health: entry.spell.defaultHealth,
		attacksLeft: 0,
		shield: 0,
		divine: false,
		guardian: false,
		thorns: false,
		reflect: false,
		absorb: false,
		mirror: false,
		stunned: false,
		frozen: false,
		effects: []
	}
}

function createSide(name, entries) {
	return {
		name,
		hp: HERO_HP,
		deck: shuffle(entries).map(makeCard),
		hand: [],
		field: [],
		hasPlayed: false,
		regen: 0,
		fatigue: 0
	}
}

function addLog(game, text) {
	game.log.unshift(text)
	if (game.log.length > 30) game.log.splice(30)
}

function draw(game, side) {
	const card = side.deck.shift()
	if (!card) {
		side.fatigue += 1
		side.hp -= side.fatigue
		addLog(game, `${side.name}: колода пуста, усталость ${side.fatigue}`)
		return
	}
	if (side.hand.length >= MAX_HAND) {
		addLog(game, `${side.name}: рука полна, карта «${card.de}» сгорела`)
		return
	}
	side.hand.push(card)
}

export function createGame(playerEntries, botEntries) {
	const game = {
		sides: { player: createSide('Ты', playerEntries), bot: createSide('Ёж-бот', botEntries) },
		turn: 'player',
		round: 1,
		log: [],
		winner: null
	}
	for (let count = 0; count < START_HAND; count++) {
		draw(game, game.sides.player)
		draw(game, game.sides.bot)
	}
	startTurn(game, 'player')
	return game
}

function checkWinner(game) {
	const { player, bot } = game.sides
	if (player.hp <= 0 && bot.hp <= 0) game.winner = 'draw'
	else if (player.hp <= 0) game.winner = 'bot'
	else if (bot.hp <= 0) game.winner = 'player'
}

function removeDead(game) {
	for (const side of Object.values(game.sides)) {
		for (const card of side.field.filter(card => card.health <= 0)) {
			addLog(game, `${card.article} ${card.de} погибает`)
		}
		side.field = side.field.filter(card => card.health > 0)
	}
	checkWinner(game)
}

function hitHero(game, sideKey, amount) {
	if (amount <= 0) return
	game.sides[sideKey].hp -= amount
}

function healHero(game, sideKey, amount) {
	const side = game.sides[sideKey]
	side.hp = Math.min(HERO_HP, side.hp + amount)
}

function hitCard(game, ownerKey, card, amount, attacker = null, pierce = false) {
	if (amount <= 0) return
	if (card.spell.id === 'drunkard' && Math.random() < 0.3) {
		addLog(game, `${card.article} ${card.de} увернулся`)
		return
	}
	if (card.divine && !pierce) {
		card.divine = false
		addLog(game, `Божественный щит ${card.de} поглотил удар`)
		return
	}
	if (card.absorb) {
		card.absorb = false
		healHero(game, ownerKey, amount)
		addLog(game, `${card.de} превратил удар в лечение (+${amount})`)
		return
	}
	let damage = amount
	if (card.shield > 0 && !pierce) {
		const blocked = Math.min(card.shield, damage)
		card.shield -= blocked
		damage -= blocked
		if (damage <= 0) return
	}
	if (card.reflect && attacker) {
		card.reflect = false
		addLog(game, `${card.de} отразил урон обратно`)
		hitCard(game, attacker.ownerKey, attacker.card, damage)
		return
	}
	card.health -= damage
	if (card.spell.id === 'rage') card.attack += 1
	if (card.thorns && attacker) attacker.card.health -= 1
}

function applyEffect(game, targetKey, target, sourceKey, source, effect) {
	if (target.mirror) {
		target.mirror = false
		addLog(game, `${target.de} отразил эффект`)
		effect(source, sourceKey)
		return
	}
	effect(target, targetKey)
}

function strongestCard(cards) {
	return cards.reduce((best, card) => (!best || card.attack > best.attack ? card : best), null)
}

function castOnPlay(game, sideKey, card) {
	const side = game.sides[sideKey]
	const enemyKey = opponentOf(sideKey)
	const enemy = game.sides[enemyKey]
	const allies = side.field.filter(ally => ally !== card)
	const target = strongestCard(enemy.field)
	const cast = (effect) => {
		if (target) applyEffect(game, enemyKey, target, sideKey, card, effect)
	}

	switch (card.spell.id) {
		case 'shield': card.shield = 2; break
		case 'divine_shield': card.divine = true; break
		case 'guardian': card.guardian = true; break
		case 'thorns': card.thorns = true; break
		case 'shield_reflect': card.reflect = true; break
		case 'absorb': card.absorb = true; break
		case 'mirror': card.mirror = true; break
		case 'regen': side.regen += 3; break
		case 'stun': cast(victim => { victim.stunned = true }); break
		case 'freeze': cast(victim => { victim.frozen = true }); break
		case 'weaken':
			cast(victim => {
				const reduced = Math.min(1, victim.attack)
				victim.attack -= reduced
				victim.effects.push({ type: 'weaken', turns: 2, value: reduced })
			})
			break
		case 'ignite': cast(victim => { victim.effects.push({ type: 'burn', turns: 2 }) }); break
		case 'poisoning': cast(victim => { victim.effects.push({ type: 'poison', turns: 2 }) }); break
		case 'weakDefence':
			cast(victim => {
				victim.shield = 0
				victim.divine = false
				victim.guardian = false
			})
			break
		case 'explosion':
			for (const victim of [...enemy.field]) hitCard(game, enemyKey, victim, 1)
			card.health = 0
			break
		case 'chain_lightning':
			if (!enemy.field.length) hitHero(game, enemyKey, 1)
			for (const victim of shuffle(enemy.field).slice(0, 3)) hitCard(game, enemyKey, victim, 1)
			break
		case 'fury_aura':
			for (const ally of allies.filter(ally => ally.article === 'der')) ally.attack += 1
			break
		case 'armor_up': {
			const ally = randomItem(allies) || card
			ally.health += 2
			break
		}
		case 'blessing': {
			const ally = allies[allies.length - 1]
			if (ally) {
				ally.attack += 1
				ally.health += 1
			}
			break
		}
	}
}

function tickEffects(card) {
	for (const effect of card.effects) {
		if (effect.type === 'burn' || effect.type === 'poison') card.health -= 1
		effect.turns -= 1
		if (effect.type === 'weaken' && effect.turns <= 0) card.attack += effect.value
	}
	card.effects = card.effects.filter(effect => effect.turns > 0)
}

export function startTurn(game, sideKey) {
	const side = game.sides[sideKey]
	side.hasPlayed = false
	draw(game, side)
	if (side.regen > 0) {
		side.regen -= 1
		healHero(game, sideKey, 1)
	}
	for (const card of side.field) {
		tickEffects(card)
		if (card.stunned || card.frozen) {
			addLog(game, `${card.article} ${card.de} пропускает ход`)
			card.stunned = false
			card.frozen = false
			card.attacksLeft = 0
		} else {
			card.attacksLeft = card.attack > 0 ? (card.spell.id === 'double_strike' ? 2 : 1) : 0
		}
	}
	removeDead(game)
}

export function endTurn(game) {
	if (game.winner) return
	game.turn = opponentOf(game.turn)
	if (game.turn === 'player') game.round += 1
	startTurn(game, game.turn)
}

export function canPlay(game, sideKey) {
	const side = game.sides[sideKey]
	return !game.winner && game.turn === sideKey && !side.hasPlayed && side.field.length < MAX_FIELD
}

export function playCard(game, sideKey, cardUid, article) {
	if (!canPlay(game, sideKey)) return null
	const side = game.sides[sideKey]
	const handIndex = side.hand.findIndex(card => card.uid === cardUid)
	if (handIndex === -1) return null
	const [card] = side.hand.splice(handIndex, 1)
	side.hasPlayed = true
	if (article !== card.article) {
		addLog(game, `${side.name}: ошибка! Правильно ${card.article} ${card.de}, карта сгорела`)
		return { correct: false, card }
	}
	side.field.push(card)
	addLog(game, `${side.name}: ${card.article} ${card.de} (${card.spell.name})`)
	castOnPlay(game, sideKey, card)
	removeDead(game)
	return { correct: true, card }
}

export function validTargets(game, sideKey) {
	const enemy = game.sides[opponentOf(sideKey)]
	const guardians = enemy.field.filter(card => card.guardian)
	if (guardians.length) return { cards: guardians.map(card => card.uid), hero: false }
	return { cards: enemy.field.map(card => card.uid), hero: true }
}

export function canAttack(card) {
	return card.attacksLeft > 0 && card.attack > 0
}

export function attack(game, sideKey, attackerUid, target) {
	if (game.winner || game.turn !== sideKey) return false
	const enemyKey = opponentOf(sideKey)
	const attacker = game.sides[sideKey].field.find(card => card.uid === attackerUid)
	if (!attacker || !canAttack(attacker)) return false
	const allowed = validTargets(game, sideKey)
	if (target.type === 'hero' ? !allowed.hero : !allowed.cards.includes(target.uid)) return false

	attacker.attacksLeft -= 1
	const strikes = attacker.spell.id === 'fury_strike' && Math.random() < 0.2 ? 2 : 1
	if (strikes > 1) addLog(game, `${attacker.de} бьёт дважды`)

	if (target.type === 'hero') {
		hitHero(game, enemyKey, attacker.attack * strikes)
		addLog(game, `${attacker.article} ${attacker.de} бьёт героя: ${attacker.attack * strikes}`)
	} else {
		const defender = game.sides[enemyKey].field.find(card => card.uid === target.uid)
		const counterDamage = defender.attack
		const pierce = attacker.spell.id === 'pierce'
		for (let strike = 0; strike < strikes && defender.health > 0; strike++) {
			hitCard(game, enemyKey, defender, attacker.attack, { card: attacker, ownerKey: sideKey }, pierce)
		}
		if (attacker.spell.id === 'overrun' && defender.health < 0) hitHero(game, enemyKey, -defender.health)
		const defenderDiedFirst = attacker.spell.id === 'first_strike' && defender.health <= 0
		if (!defenderDiedFirst) hitCard(game, sideKey, attacker, counterDamage, { card: defender, ownerKey: enemyKey })
		defender.guardian = false
		addLog(game, `${attacker.article} ${attacker.de} атакует ${defender.article} ${defender.de}`)
	}

	if (attacker.spell.id === 'berserk' && attacker.health > 0) attacker.attack += 1
	removeDead(game)
	return true
}

export function botChooseCard(game) {
	if (!canPlay(game, 'bot')) return null
	const card = randomItem(game.sides.bot.hand)
	if (!card) return null
	const article = Math.random() < BOT_ACCURACY ? card.article : randomItem(ARTICLES.filter(item => item !== card.article))
	return { uid: card.uid, article }
}

export function botChooseAttack(game) {
	const attacker = game.sides.bot.field.find(canAttack)
	if (!attacker) return null
	const allowed = validTargets(game, 'bot')
	const enemyCards = game.sides.player.field.filter(card => allowed.cards.includes(card.uid))
	if (!allowed.hero) {
		const weakest = enemyCards.reduce((best, card) => (!best || card.health < best.health ? card : best), null)
		return { attackerUid: attacker.uid, target: { type: 'card', uid: weakest.uid } }
	}
	const killable = enemyCards.filter(card => card.health <= attacker.attack)
	const prey = strongestCard(killable)
	if (prey && game.sides.player.hp > attacker.attack * 2) {
		return { attackerUid: attacker.uid, target: { type: 'card', uid: prey.uid } }
	}
	return { attackerUid: attacker.uid, target: { type: 'hero' } }
}
