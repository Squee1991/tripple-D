const LOCALES = ['ru', 'uk', 'en', 'pl', 'es', 'fr', 'tr', 'ro', 'uz', 'hi', 'ar']

const reaction = (german, translations, coveredBy = null) => ({
	german,
	coveredBy,
	translation: Object.fromEntries(LOCALES.map((locale, index) => [locale, translations[index]]))
})

export const DIALOGUE_REACTIONS = {
	schoen: reaction('Schön!', ['Здорово!', 'Чудово!', 'Nice!', 'Świetnie!', '¡Qué bien!', 'Chouette !', 'Güzel!', 'Frumos!', 'Ajoyib!', 'बढ़िया!', 'جميل!']),
	toll: reaction('Toll!', ['Класс!', 'Клас!', 'Great!', 'Super!', '¡Genial!', 'Génial !', 'Harika!', 'Grozav!', 'Zo‘r!', 'शानदार!', 'رائع!']),
	gut: reaction('Gut!', ['Хорошо!', 'Добре!', 'Good!', 'Dobrze!', '¡Bien!', 'Bien !', 'İyi!', 'Bine!', 'Yaxshi!', 'अच्छा!', 'جيد!']),
	interessant: reaction('Interessant!', ['Интересно!', 'Цікаво!', 'Interesting!', 'Ciekawe!', '¡Interesante!', 'Intéressant !', 'İlginç!', 'Interesant!', 'Qiziq!', 'दिलचस्प!', 'مثير للاهتمام!']),
	wieSchoen: reaction('Oh, wie schön!', ['О, как здорово!', 'О, як чудово!', 'Oh, how nice!', 'Och, jak miło!', '¡Oh, qué bonito!', 'Oh, comme c’est bien !', 'Ah, ne güzel!', 'O, ce frumos!', 'Voy, qanday yaxshi!', 'अरे, कितना अच्छा!', 'آه، ما أجمل ذلك!']),
	ichAuch: reaction('Ich auch!', ['Я тоже!', 'Я теж!', 'Me too!', 'Ja też!', '¡Yo también!', 'Moi aussi !', 'Ben de!', 'Și eu!', 'Men ham!', 'मैं भी!', 'وأنا أيضًا!']),
	schade: reaction('Oh, schade!', ['Ой, жаль!', 'Ой, шкода!', 'Oh, what a pity!', 'Och, szkoda!', '¡Oh, qué pena!', 'Oh, dommage !', 'Ah, ne yazık!', 'O, păcat!', 'Voy, attang!', 'अरे, अफ़सोस!', 'آه، يا للأسف!']),
	danke: reaction('Danke!', ['Спасибо!', 'Дякую!', 'Thanks!', 'Dzięki!', '¡Gracias!', 'Merci !', 'Teşekkürler!', 'Mulțumesc!', 'Rahmat!', 'धन्यवाद!', 'شكرًا!']),
	freutMich: reaction('Freut mich!', ['Очень приятно!', 'Дуже приємно!', 'Nice to meet you!', 'Miło mi!', '¡Encantada!', 'Enchantée !', 'Memnun oldum!', 'Încântată!', 'Tanishganimdan xursandman!', 'आपसे मिलकर ख़ुशी हुई!', 'تشرفت بمعرفتك!']),
	gern: reaction('Gern!', ['С удовольствием!', 'Залюбки!', 'Gladly!', 'Chętnie!', '¡Con gusto!', 'Avec plaisir !', 'Memnuniyetle!', 'Cu plăcere!', 'Bajonidil!', 'ज़रूर!', 'بكل سرور!']),
	mirGehtEsGut: reaction('Mir geht es gut, danke!', ['У меня всё хорошо, спасибо!', 'У мене все добре, дякую!', 'I am fine, thanks!', 'U mnie wszystko dobrze, dzięki!', '¡Estoy bien, gracias!', 'Je vais bien, merci !', 'İyiyim, teşekkürler!', 'Sunt bine, mulțumesc!', 'Yaxshiman, rahmat!', 'मैं ठीक हूँ, धन्यवाद!', 'أنا بخير، شكرًا!'], /mir geht es/i),
	ichHeisse: reaction('Ich heiße Mia.', ['Меня зовут Миа.', 'Мене звати Міа.', 'My name is Mia.', 'Mam na imię Mia.', 'Me llamo Mia.', 'Je m’appelle Mia.', 'Benim adım Mia.', 'Mă numesc Mia.', 'Mening ismim Mia.', 'मेरा नाम मिया है।', 'اسمي ميا.'], /ich hei(ß|ss)e/i),
	ichKomme: reaction('Ich komme aus Hamburg.', ['Я из Гамбурга.', 'Я з Гамбурга.', 'I am from Hamburg.', 'Jestem z Hamburga.', 'Soy de Hamburgo.', 'Je viens de Hambourg.', 'Hamburg’luyum.', 'Sunt din Hamburg.', 'Men Gamburgdanman.', 'मैं हैम्बर्ग से हूँ।', 'أنا من هامبورغ.'], /ich komme aus/i),
	richtig: reaction('Richtig!', ['Правильно!', 'Правильно!', 'Correct!', 'Dobrze!', '¡Correcto!', 'C’est juste !', 'Doğru!', 'Corect!', 'To‘g‘ri!', 'सही!', 'صحيح!']),
	fast: reaction('Fast! Sag es noch einmal.', ['Почти! Скажи ещё раз.', 'Майже! Скажи ще раз.', 'Almost! Say it once more.', 'Prawie! Powiedz to jeszcze raz.', '¡Casi! Dilo otra vez.', 'Presque ! Redis-le encore une fois.', 'Neredeyse! Bir kez daha söyle.', 'Aproape! Mai spune o dată.', 'Deyarli! Yana bir marta ayt.', 'लगभग! एक बार फिर बोलो।', 'تقريبًا! قلها مرة أخرى.']),
	nochEinmal: reaction('Sag es bitte noch einmal.', ['Скажи, пожалуйста, ещё раз.', 'Скажи, будь ласка, ще раз.', 'Please say it once more.', 'Powiedz to, proszę, jeszcze raz.', 'Dilo otra vez, por favor.', 'Redis-le encore une fois, s’il te plaît.', 'Lütfen bir kez daha söyle.', 'Te rog, mai spune o dată.', 'Iltimos, yana bir marta ayt.', 'कृपया एक बार फिर बोलो।', 'قلها مرة أخرى من فضلك.']),
	ganzerSatz: reaction('Sag bitte einen ganzen Satz.', ['Скажи, пожалуйста, целое предложение.', 'Скажи, будь ласка, ціле речення.', 'Please say a whole sentence.', 'Powiedz, proszę, całe zdanie.', 'Di una frase completa, por favor.', 'Dis une phrase entière, s’il te plaît.', 'Lütfen tam bir cümle söyle.', 'Te rog, spune o propoziție întreagă.', 'Iltimos, to‘liq gap ayt.', 'कृपया पूरा वाक्य बोलो।', 'قل جملة كاملة من فضلك.']),
	nochmalZuhoeren: reaction('Hör bitte noch einmal zu.', ['Послушай, пожалуйста, ещё раз.', 'Послухай, будь ласка, ще раз.', 'Please listen once more.', 'Posłuchaj, proszę, jeszcze raz.', 'Escucha otra vez, por favor.', 'Écoute encore une fois, s’il te plaît.', 'Lütfen bir kez daha dinle.', 'Te rog, mai ascultă o dată.', 'Iltimos, yana bir marta tingla.', 'कृपया एक बार फिर सुनो।', 'استمع مرة أخرى من فضلك.']),
	deutsch: reaction('Sprich bitte Deutsch.', ['Говори, пожалуйста, по-немецки.', 'Говори, будь ласка, німецькою.', 'Please speak German.', 'Mów, proszę, po niemiecku.', 'Habla en alemán, por favor.', 'Parle allemand, s’il te plaît.', 'Lütfen Almanca konuş.', 'Te rog, vorbește germana.', 'Iltimos, nemischa gapir.', 'कृपया जर्मन में बोलो।', 'تكلم بالألمانية من فضلك.'])
}
