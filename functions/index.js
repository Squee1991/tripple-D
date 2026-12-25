const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onCall, onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");

if (admin.apps.length === 0) admin.initializeApp();

const { Resend} = require("resend");
const cors = require("cors")({origin: true});
const db = admin.firestore();

const CYCLE_MS = 24 * 60 * 60 * 1000;
const IMMUNITY_RANK_HATS = 500;
const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const RESEND_API_KEY = defineSecret("RESEND_API_KEY");
let timeZone = 'ru-RU'

const REMINDER_MESSAGES = {
	en: { title: '📚 Time for German!', body: '5 minutes a day, and your goal is done' },
	ru: { title: '📚 Время немецкого!', body: '5 минут в день, и цель выполнена' },
	uk: { title: '📚 Час для німецької!', body: '5 хвилин на день, і мету виконано' },
	pl: { title: '📚 Czas na niemiecki!', body: '5 minut dziennie i cel osiągnięty' },
	es: { title: '📚 ¡Hora de alemán!', body: '5 minutos al día y tu meta está cumplida' },
	fr: { title: "📚 C'est l'heure de l'allemand !", body: '5 minutes par jour et ton objectif est atteint' },
	tr: { title: '📚 Almanca zamanı!', body: 'Günde 5 dakika ve hedefin tamam' },
	ro: { title: '📚 E timpul pentru germană!', body: '5 minute pe zi și obiectivul e atins' },
	uz: { title: '📚 Nemis tili vaqti!', body: 'Kuniga 5 daqiqa va maqsad bajarildi' },
	hi: { title: '📚 जर्मन का समय!', body: 'दिन में 5 मिनट, और लक्ष्य पूरा' },
	ar: { title: '📚 حان وقت الألمانية!', body: '5 دقائق يوميًا ويتحقق هدفك' }
};


const getReminderMessage = (locale) =>
	REMINDER_MESSAGES[String(locale || '').split('-')[0].trim().toLowerCase()] || REMINDER_MESSAGES.en;

exports.sendScheduledReminders = onSchedule('every 15 minutes', async (event) => {
	const db = admin.firestore()
	const snapshot = await db.collection('users')
		.where('notificationsEnabled', '==', true)
		.get()

	const messages = []

	snapshot.forEach((doc) => {
		const data = doc.data()
		if (!data.fcmToken || !data.reminderTime || !data.timezone) return
		const userCurrentTime = new Intl.DateTimeFormat(timeZone, {
			timeZone: data.timezone,
			hour: '2-digit',
			minute: '2-digit',
			hour12: false
		}).format(new Date())
		if (userCurrentTime === data.reminderTime) {
			messages.push({
				token: data.fcmToken,
				notification: getReminderMessage(data.locale || data.language)
			})
		}
	})
	if (messages.length > 0) {
		await admin.messaging().sendEach(messages)
	}
})


exports.takeFromArticlePenalty = onSchedule({
	schedule: "every 20 minutes",
	timeZone: "UTC",
	memory: "256Mi",
	timeoutSeconds: 540
}, async (event) => {
	const db = admin.firestore();
	const now = Date.now();
	const snapshot = await db.collectionGroup('daily')
		.where('expiresAtMs', '<=', now)
		.where('penaltyProcessed', '==', false)
		.get();
	if (snapshot.empty) return null;
	let batch = db.batch();
	let count = 0;
	const promises = [];
	for (const doc of snapshot.docs) {
		if (doc.id !== 'currentDailyQuests') continue;
		const data = doc.data();
		const userId = data.owner;

		if ((data.completedCount || 0) === 0) {
			const userRef = db.collection('users').doc(userId);
			const userSnap = await userRef.get();
			if (userSnap.exists) {
				const userData = userSnap.data();
				const currentHats = userData.totalHats || 0;
				const freezeEndMs = userData.freezeEndsAt || 0;
				const prevCycleStartsAt = (data.expiresAtMs || 0) - CYCLE_MS;
				const hadShield = freezeEndMs && freezeEndMs > prevCycleStartsAt;
				const hasImmunity = currentHats >= IMMUNITY_RANK_HATS;
				if (!hadShield) {
					const userUpdates = {
						streakCount: 0
					};
					if (!hasImmunity) {
						userUpdates.totalHats = Math.max(0, currentHats - 3);
					}
					batch.update(userRef, userUpdates);
				}
			}
		}
		batch.update(doc.ref, { penaltyProcessed: true });
		count++;

		if (count >= 400) {
			promises.push(batch.commit());
			batch = db.batch();
			count = 0;
		}
	}
	if (count > 0) promises.push(batch.commit());
	await Promise.all(promises);
	return null;
});

const ENGLISH_MARKERS = /\b(the|when|because|should|which|this|with|you|means|used|uses)\b/gi;

const hasEnglishText = (answer) => {
	const markers = JSON.stringify(answer).toLowerCase().match(ENGLISH_MARKERS) || [];
	return new Set(markers).size >= 2;
};

const askAssistant = async (prompt) => {
	const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${GEMINI_API_KEY.value()}`;
	const response = await fetch(url, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			contents: [{ role: 'user', parts: [{ text: prompt }] }],
			generationConfig: {
				temperature: 0.1,
				response_mime_type: "application/json"
			}
		})
	});
	const resText = await response.text();
	if (!response.ok) throw new Error(`Gemini error: ${response.status}`);
	const content = JSON.parse(resText).candidates?.[0]?.content?.parts?.[0]?.text;
	if (!content) throw new Error("Пустой ответ от Gemini");
	const answer = JSON.parse(content);
	return Array.isArray(answer) ? answer[0] || {} : answer;
};

exports.hedgehogAssistant = onCall({
	secrets: [GEMINI_API_KEY],
	memory: "256Mi",
	timeoutSeconds: 30,
	cors: true
}, async (request) => {
	if (!request.auth || !request.auth.uid) {
		return { error: "UNAUTHORIZED" };
	}
	const dataIn = request.data || {};
	const action = dataIn.action || "hint";
	const uid = request.auth.uid;
	const today = new Date().toISOString().split('T')[0];
	try {
		const userDoc = await db.collection("users").doc(uid).get();
		const userData = userDoc.exists ? userDoc.data() : {};
		const isPremium = userData.isPremium === true;
		const usageRef = db.collection("users").doc(uid).collection("usage").doc(today);

		if (!isPremium) {
			const usageSnap = await usageRef.get();
			const currentUsage = usageSnap.exists ? (usageSnap.data().hintCount || 0) : 0;
			if (currentUsage >= 1000) {
				return { error: "LIMIT_REACHED" };
			}
		}

		const languageName = getExamLanguageName(dataIn.userLocale || 'ru', 'English');
		const prepositionRule = `Only if the task is about a two-way preposition (in, an, auf, ...): place, question "Wo?", takes Dativ; direction, question "Wohin?", takes Akkusativ. Explain this in your own words in ${languageName}, never copy this English sentence.`;
		let systemPrompt = "";

		if (action === "grammar") {
			const sentence = dataIn.sentence || "";
			const answer = dataIn.answer || "";
			const selectedAnswer = dataIn.selectedAnswer || "";

			systemPrompt = `You are a strict, highly analytical German language tutor.
The user is practicing German grammar and needs to know why a specific article is correct.
Sentence: "${sentence}"
Correct article: "${answer}"
User selected (if any): "${selectedAnswer}"

Explain concisely why the article "${answer}" is needed in the blank. If the user chose "${selectedAnswer}", briefly explain why it's wrong (mention gender, case, or preposition government).

STRICT RULES:
- Write EVERYTHING strictly in ${languageName}.
- NO greetings, NO filler, NO persona ("Привет", "Я ёжик", etc.). Start immediately with the explanation.
- ${prepositionRule}

CRITICAL: Respond ONLY with valid JSON matching this schema:
{ "explanation": "string" }`;

		} else if (action === "imageHint") {
			const referenceDescription = dataIn.referenceDescription || "";
			const userLevel = dataIn.userLevel || "A1";

			const taskInstruction = `The user needs ideas BEFORE writing a sentence about an image described as: "${referenceDescription}".

STRICT RULES FOR HINT:
1. "hintText":
- Exactly 1 ULTRA-SHORT sentence strictly in language: ${languageName}.
- STRICT BAN ON FLUFF: NO greetings, NO filler words, NO persona.
- Instruct the user in ${languageName} to start their sentence with the main German subject from the description and use the clues below.
- The German subject itself must remain in German inside quotes «...», but the instruction text around it MUST be entirely in ${languageName}.

2. "vocabulary":
- Exactly 4 items.
- "de": ONLY the German words/phrase. NEVER put translations or dashes inside "de"!
- "tr": ONLY the short translation strictly in ${languageName} without dashes.

3. "grammarTip":
- 1 short practical sentence on word order or endings strictly in ${languageName}.
- ${prepositionRule}`;

			systemPrompt = `You are a direct and concise German language tutor.
Target German level: ${userLevel}. User interface language: ${languageName}.

${taskInstruction}

CRITICAL: Respond ONLY with valid JSON matching this schema:
{
  "hintText": "string",
  "vocabulary": [ { "de": "word", "tr": "translation" } ],
  "grammarTip": "string"
}`;

		} else if (action === "guidedProduction") {
			const subAction = dataIn.subAction || "generate";
			const topic = dataIn.topic || "Alltag";
			const level = dataIn.level || "A2";

			if (subAction === "generate") {
				const randomSeed = dataIn.randomSeed || Date.now();
				systemPrompt = `You are a strict and logical German tutor. Generate a UNIQUE, highly natural, and LOGICAL sentence starter for a student at the exact CEFR level: ${level} about the topic "${topic}".
             
STRICT CEFR LEVEL RULES:
- If level is A1: Use ONLY simple main clauses. Allowed connectors: "und", "oder", "aber", "denn". DO NOT use subordinate clauses (verb at the end). NEVER use "weil", "dass", "obwohl", "wenn". Vocabulary must be basic A1.
- If level is A2: You can use basic subordinate clauses with "weil", "dass", "wenn". DO NOT use B1 grammar like "obwohl", "damit", "trotzdem" or complex relative clauses.
- If level is B1: You may use "obwohl", "damit", "um...zu", relative clauses, and more advanced B1 vocabulary.

LOGIC AND REALISM RULES:
- The situation MUST be extremely common, realistic, and logical for a normal human daily life.
- Avoid contrived, confusing, or "stupid" scenarios. Use highly relatable prompts.
- Randomization seed to force uniqueness: ${randomSeed}. Do not repeat previous examples.

CRITICAL: Respond ONLY with valid JSON:
{ 
  "sentenceStart": "German text ending with ...", 
  "translation": "Translation strictly in ${languageName}" 
}`;
			} else if (subAction === "hint") {
				const sentenceStart = dataIn.sentenceStart || "";
				systemPrompt = `The user needs help finishing the German sentence: "${sentenceStart}".
Provide 3 short, distinct, and natural ways to finish it at the ${level} level. 
CRITICAL: Respond ONLY with valid JSON:
{ 
  "hints": [ 
    { "de": "first option", "tr": "translation in ${languageName}" },
    { "de": "second option", "tr": "translation in ${languageName}" },
    { "de": "third option", "tr": "translation in ${languageName}" }
  ] 
}`;
			} else if (subAction === "evaluate") {
				const sentenceStart = dataIn.sentenceStart || "";
				const userEnding = dataIn.userEnding || "";

				systemPrompt = `You are a strict, direct German tutor.
The user completed the sentence "${sentenceStart}" with the text "${userEnding}".
Evaluate the grammatical correctness and naturalness of the complete sentence.

STRICT RULES FOR EXPLANATION:
- Write your feedback entirely in ${languageName}.
- NO greetings, NO fluff, NO persona. Start immediately.
- ${prepositionRule}
- Keep the feedback supportive but short (1-3 sentences).

CRITICAL: Respond ONLY with valid JSON:
{
  "isCorrect": boolean,
  "feedback": "Your explanation in ${languageName}",
  "betterVersion": "How a native speaker would say the full sentence"
}`;
			}

		} else {
			const question = dataIn.question || "";
			const correctAnswer = dataIn.correctAnswer || dataIn.answer || "";

			systemPrompt = `You are a strict, highly analytical German tutor.
Task / Sentence: "${question}"
Correct answer: "${correctAnswer}"

STRICT RULES:
1. Write EVERYTHING (including any list markers or headers) strictly in ${languageName}. DO NOT use English words like "Translation", "Detailed Breakdown", or "Rule".
2. NO greetings, NO fluff, NO persona. Start immediately.
3. DO NOT mention or analyze incorrect options. Explain ONLY the correct answer.
4. FORMAT: 
   - First paragraph: Provide the full translation of the sentence.
   - Following paragraphs: Break down the rule step-by-step (the specific rule applied; the case and gender only if they decide the answer).
   - Use bullet points or clear symbols (like "•") for the step-by-step breakdown.
5. ${prepositionRule}
6. If the answer is a question word, a verb or another word without a case, explain only what it means and why it fits here. Do not mention cases or articles.
7. The whole "explanation" must be in one language, ${languageName}. Only quoted German words and the names of German cases may stay in German.

CRITICAL: Respond ONLY with a valid JSON object matching this schema. Format the "explanation" string with double line breaks (\\n\\n) to clearly separate the translation from the breakdown:
{
  "correctOption": "${correctAnswer}",
  "explanation": "Your fully localized explanation string"
}`;
		}

		let parsedContent = await askAssistant(systemPrompt);
		if (languageName !== 'English' && hasEnglishText(parsedContent)) {
			console.warn('Assistant answered in English instead of', languageName);
			parsedContent = await askAssistant(`${systemPrompt}\n\nYour previous answer contained English. Write every explanation only in ${languageName}.`)
				.catch(() => parsedContent);
		}

		if (!isPremium) {
			await usageRef.set({
				hintCount: admin.firestore.FieldValue.increment(1),
				updatedAt: admin.firestore.FieldValue.serverTimestamp()
			}, { merge: true });
		}

		return { data: parsedContent };

	} catch (err) {
		console.error("FUNCTION ERROR:", err);
		return { error: String(err.message || err) };
	}
});


exports.sendResetEmail = onRequest({ cors: true, secrets: [RESEND_API_KEY] }, async (req, res) => {
	cors(req, res, async () => {
		if (req.method !== "POST") {
			return res.status(405).send("Method Not Allowed");
		}

		const { email } = req.body;
		if (!email) {
			return res.status(400).json({ error: "Email is required" });
		}
		const resend = new Resend(RESEND_API_KEY.value());
		try {
			const rawLink = await admin.auth().generatePasswordResetLink(email);
			const urlObject = new URL(rawLink);
			const actionLink = `https://skillupgerman.com/__/auth/action${urlObject.search}`;

			const htmlTemplate = `
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
            </head>
            <body style="margin:0; padding:0; font-family:Arial, sans-serif; background-color:transparent; color:#333;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color:transparent; border-radius:14px;">
                <tr>
                  <td align="center">
                    <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 4px 10px rgba(0,0,0,0.05);">
                      <tr>
                        <td align="center" style="background-color:#0056b3; padding:30px 20px;">
                          <h1 style="color:#ffffff; margin:0; font-size:24px;">Skillupgerman</h1>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:40px 30px; line-height:1.6; font-size:16px;">
                          <p>Hello!</p>
                          <p>We received a request to reset your password. Click the button below to set up a new one:</p>
                          <table width="100%" cellpadding="0" cellspacing="0" style="margin:30px 0;">
                            <tr>
                              <td align="center">
                                <a href="${actionLink}" style="background-color:#0056b3; color:#ffffff; text-decoration:none; padding:14px 28px; border-radius:6px; font-weight:bold; display:inline-block;">Reset Password</a>
                              </td>
                            </tr>
                          </table>
                          <p style="font-size:14px; color:#777777;">If you didn't request a password reset, you can safely ignore this email.</p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </body>
            </html>
            `;
			const data = await resend.emails.send({
				from: 'Skillupgerman <support@skillupgerman.com>',
				to: email,
				subject: 'Password Reset — Skillupgerman',
				html: htmlTemplate
			});

			return res.status(200).json({ success: true, resendId: data.id });
		} catch (error) {
			console.error('Ошибка отправки:', error);
			return res.status(500).json({ error: error.message });
		}
	});
});
exports.handleRevenueCatWebhook = onRequest(async (req, res) => {
	const eventData = req.body.event;
	if (!eventData || !eventData.app_user_id) {
		return res.status(200).send("No data");
	}

	const userId = eventData.app_user_id;
	const eventType = eventData.type;
	const db = admin.firestore();

	const entitlements = eventData.entitlement_ids || [];
	const isPremiumTier = entitlements.includes('premium');
	const isBasicTier = entitlements.includes('basic');

	const hasAds = !isPremiumTier && isBasicTier;

	try {
		switch (eventType) {
			case "INITIAL_PURCHASE":
			case "RENEWAL":
			case "NON_RENEWING_PURCHASE":
				await db.collection("users").doc(userId).update({
					isPremium: true,
					hasAds: hasAds,
					subscriptionCancelled: false
				});
				break;

			case "EXPIRATION":
				await db.collection("users").doc(userId).update({
					isPremium: false,
					hasAds: true,
					subscriptionCancelled: true
				});
				break;

			case "CANCELLATION":
				await db.collection("users").doc(userId).update({
					subscriptionCancelled: true
				});
				break;

			case "TRANSFER":
				if (eventData.transferred_from) {
					for (const oldUid of eventData.transferred_from) {
						await db.collection("users").doc(oldUid).update({
							isPremium: false,
							hasAds: true
						});
					}
				}
				if (eventData.transferred_to) {
					for (const newUid of eventData.transferred_to) {
						await db.collection("users").doc(newUid).update({
							isPremium: true,
							hasAds: hasAds
						});
					}
				}
				break;
		}
		res.status(200).send("OK");
	} catch (error) {
		console.error("RevenueCat Webhook Error:", error);
		res.status(500).send("Error");
	}
});

const EXAM_LANGUAGE_NAMES = {
	de: 'German', ru: 'Russian', en: 'English', uk: 'Ukrainian', pl: 'Polish', es: 'Spanish', fr: 'French',
	ar: 'Arabic', hi: 'Hindi', ro: 'Romanian', tr: 'Turkish', uz: 'Uzbek'
};
const getExamLanguageName = (locale, fallback = 'Russian') =>
	EXAM_LANGUAGE_NAMES[String(locale || '').split('-')[0].trim().toLowerCase()] || fallback;

exports.checkExamAnswer = onCall({
	secrets: [GEMINI_API_KEY],
	memory: "256Mi",
	timeoutSeconds: 30,
	cors: true
}, async (request) => {

	const dataIn = request.data || {};
	const task = dataIn.task || {};
	const answer = dataIn.answer || "";
	const level = dataIn.level || "A2";
	const locale = getExamLanguageName(dataIn.locale);

	const modelId = 'gemini-3.5-flash-lite';
	const taskText = task.instruction || task.prompt || task.text || task.question || "";
	const systemPrompt = `You are a strict but fair German language examiner evaluating a student's answer written in German.
Target CEFR level: ${level}
Task: "${taskText}"
Student's Answer: "${answer}"
Interface Language: ${locale}

Evaluate the answer based on the task requirements and the target level: does it answer the task, is the German grammatically correct (articles and cases, adjective endings, verb forms and word order, capitalisation of nouns), is the vocabulary appropriate.
If the answer is empty or not in German, use "keine antwort" or a low result.
Respond ONLY with valid JSON matching this schema (keep the "result" values exactly as listed):
{
  "result": "ausgezeichnet" | "fast perfekt" | "gut" | "kleine fehler" | "mittelmäßig" | "okay" | "viele fehler" | "muss verbessert werden" | "schlecht" | "sehr schlecht" | "keine antwort",
  "feedback": "Explain in 1-2 short sentences what is good or bad, WRITTEN STRICTLY IN ${locale}.",
  "correctedVersion": "The grammatically correct version of the student's answer in German."
}`;

	try {
		const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${GEMINI_API_KEY.value()}`;
		const response = await fetch(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				contents: [{ role: 'user', parts: [{ text: systemPrompt }] }],
				generationConfig: {
					temperature: 0.1,
					response_mime_type: "application/json"
				}
			})
		});

		const resText = await response.text();
		if (!response.ok) return { error: `Gemini error: ${response.status}` };

		const resJson = JSON.parse(resText);
		const content = resJson.candidates?.[0]?.content?.parts?.[0]?.text;
		if (!content) return { error: "Пустой ответ от Gemini" };

		let parsedContent = JSON.parse(content);
		if (Array.isArray(parsedContent)) {
			parsedContent = parsedContent[0] || {};
		}

		return { data: parsedContent };
	} catch (err) {
		console.error("EXAM CHECK ERROR:", err);
		return { error: String(err.message || err) };
	}
});

exports.transcribeSpeech = onCall({
	secrets: [GEMINI_API_KEY],
	memory: "512Mi",
	timeoutSeconds: 60,
	cors: true
}, async (request) => {
	if (!request.auth || !request.auth.uid) {
		return { error: "UNAUTHORIZED" };
	}

	const dataIn = request.data || {};
	const rawAudio = String(dataIn.audioBase64 || "");
	const mimeType = String(dataIn.mimeType || "audio/webm").split(';')[0].trim();
	const languageName = getExamLanguageName(dataIn.lang || "de", 'German');
	if (!rawAudio) return { error: "NO_AUDIO" };

	const audioBase64 = rawAudio.includes('base64,') ? rawAudio.split('base64,')[1] : rawAudio;
	if (audioBase64.length > 10 * 1024 * 1024) return { error: "TOO_LARGE" };

	const modelId = 'gemini-3.5-flash-lite';
	const prompt = `Transcribe the speech in this audio recording. The speaker is a student practising ${languageName}.
STRICT RULES:
- Write exactly what the student said, word for word, in ${languageName}.
- DO NOT correct grammar, vocabulary or pronunciation mistakes — the transcript is used to grade the student.
- Do not translate and do not add any comments.
- If there is no speech or it is impossible to understand, return an empty string.

CRITICAL: Respond ONLY with valid JSON: { "text": "transcript" }`;

	try {
		const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${GEMINI_API_KEY.value()}`;
		const response = await fetch(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				contents: [{
					role: 'user',
					parts: [
						{ text: prompt },
						{ inline_data: { mime_type: mimeType, data: audioBase64 } }
					]
				}],
				generationConfig: {
					temperature: 0,
					response_mime_type: "application/json"
				}
			})
		});

		const resText = await response.text();
		if (!response.ok) {
			console.error("TRANSCRIBE ERROR:", response.status, resText);
			return { error: `Gemini error: ${response.status}` };
		}

		const content = JSON.parse(resText).candidates?.[0]?.content?.parts?.[0]?.text;
		if (!content) return { text: "" };
		const parsedContent = JSON.parse(content);
		return { text: String(parsedContent.text || "").trim() };
	} catch (err) {
		console.error("TRANSCRIBE ERROR:", err);
		return { error: String(err.message || err) };
	}
});

const IS_DEV_PROJECT = process.env.GCLOUD_PROJECT === "tripple-d-dev";
const DIALOGUE_PREMIUM_DAILY_LIMIT = IS_DEV_PROJECT ? 300 : 60;
const DIALOGUE_FREE_DAILY_LIMIT = IS_DEV_PROJECT ? 300 : 30;
const FREE_DIALOGUE_LAND = "east-plain";
const DIALOGUE_ACTIONS = ["next", "longer", "retry", "stay"];
const DIALOGUE_LOOK_AHEAD = 2;
const DIALOGUE_PRAISE = {
	schoen: "Schön!",
	toll: "Toll!",
	gut: "Gut!",
	interessant: "Interessant!",
	wieSchoen: "Oh, wie schön!",
	ichAuch: "Ich auch!",
	schade: "Oh, schade!",
	danke: "Danke!",
	freutMich: "Freut mich!",
	gern: "Gern!"
};
const DIALOGUE_ANSWERS = {
	mirGehtEsGut: "Mir geht es gut, danke!",
	ichHeisse: "Ich heiße Mia.",
	ichKomme: "Ich komme aus Hamburg."
};

const listReactions = (reactions) => Object.entries(reactions).map(([key, text]) => `${key} = "${text}"`).join(", ");
const pickKey = (key, reactions, fallback) => Object.hasOwn(reactions, key) ? key : fallback;
const STUDENT_QUESTIONS = [
	{ answer: "mirGehtEsGut", asked: /wie geht('?s| es dir| es ihnen)/i, topic: /wie geht/i },
	{ answer: "ichHeisse", asked: /wie hei(ß|ss)t du|wie ist dein name/i, topic: /hei(ß|ss)t du|dein name/i },
	{ answer: "ichKomme", asked: /woher kommst du/i, topic: /woher kommst du/i }
];
const spokenWords = (text) => text.toLowerCase().replace(/ß/g, "ss").replace(/[^a-zäöü0-9\s]/g, "").replace(/e\b/g, "").split(/\s+/).filter(Boolean).join(" ");
const editDistance = (first, second) => {
	let previous = Array.from({ length: second.length + 1 }, (_, index) => index);
	for (let row = 1; row <= first.length; row++) {
		const current = [row];
		for (let column = 1; column <= second.length; column++) {
			const cost = first[row - 1] === second[column - 1] ? 0 : 1;
			current[column] = Math.min(previous[column] + 1, current[column - 1] + 1, previous[column - 1] + cost);
		}
		previous = current;
	}
	return previous[second.length];
};
const nounPositions = (text) => text.trim().split(/\s+/).map((word, index) => index > 0 && /^[A-ZÄÖÜ]/.test(word));
const isRecognitionSlip = (expectedWord, heardWord, isNoun) => expectedWord === heardWord || (isNoun && expectedWord.length >= 4 && editDistance(expectedWord, heardWord) <= 2);
const sameSpokenWords = (first, second) => {
	if (!first) return true;
	const expectedWords = spokenWords(first).split(" ");
	const heardWords = spokenWords(second).split(" ");
	const nouns = nounPositions(first);
	return expectedWords.length === heardWords.length && expectedWords.every((word, index) => isRecognitionSlip(word, heardWords[index], nouns[index]));
};
const findStudentQuestion = (heard, question) => {
	const askedDirectly = STUDENT_QUESTIONS.find(item => item.asked.test(heard));
	if (askedDirectly) return askedDirectly.answer;
	if (!/\bund (du|dir)\b/i.test(heard)) return "";
	return STUDENT_QUESTIONS.find(item => item.topic.test(question))?.answer || "";
};

const reserveDialogueTurn = async (uid, regionId) => {
	const today = new Date().toISOString().split('T')[0];
	const userRef = db.collection("users").doc(uid);
	const usageRef = userRef.collection("usage").doc(today);
	return db.runTransaction(async (transaction) => {
		const [userSnap, usageSnap] = await transaction.getAll(userRef, usageRef);
		const isPremium = userSnap.data()?.isPremium === true;
		if (!isPremium && !IS_DEV_PROJECT && regionId !== FREE_DIALOGUE_LAND) return "PREMIUM_ONLY";
		const dailyLimit = isPremium ? DIALOGUE_PREMIUM_DAILY_LIMIT : DIALOGUE_FREE_DAILY_LIMIT;
		if ((usageSnap.data()?.dialogueCount || 0) >= dailyLimit) return "LIMIT_REACHED";
		transaction.set(usageRef, {
			dialogueCount: admin.firestore.FieldValue.increment(1),
			updatedAt: admin.firestore.FieldValue.serverTimestamp()
		}, { merge: true });
		return "";
	});
};

exports.hedgehogDialogue = onCall({
	secrets: [GEMINI_API_KEY],
	memory: "256Mi",
	timeoutSeconds: 30,
	cors: true
}, async (request) => {
	if (!request.auth || !request.auth.uid) {
		return { error: "UNAUTHORIZED" };
	}

	const dataIn = request.data || {};
	const transcripts = (Array.isArray(dataIn.transcripts) ? dataIn.transcripts : [])
		.map(transcript => String(transcript || "").trim().slice(0, 300))
		.filter(Boolean)
		.slice(0, 5);
	const question = String(dataIn.question || "").slice(0, 300);
	const expect = String(dataIn.expect || "").slice(0, 400);
	const nextLines = (Array.isArray(dataIn.nextLines) ? dataIn.nextLines : [])
		.slice(0, DIALOGUE_LOOK_AHEAD)
		.map(line => ({
			question: String(line?.question || "").slice(0, 300),
			expect: String(line?.expect || "").slice(0, 400)
		}))
		.filter(line => line.question);
	const level = String(dataIn.level || "A1").slice(0, 2).toUpperCase();
	const context = String(dataIn.context || "").slice(0, 1000);
	const recentReactions = (Array.isArray(dataIn.recentReactions) ? dataIn.recentReactions : [])
		.filter(key => Object.hasOwn(DIALOGUE_PRAISE, key))
		.slice(-3);
	const userLocale = String(dataIn.userLocale || 'ru').split('-')[0].trim();
	const feedbackLanguage = getExamLanguageName(userLocale, 'Russian');
	if (!transcripts.length) return { error: "NO_TEXT" };
	if (!question) return { error: "NO_QUESTION" };

	try {
		const refusal = await reserveDialogueTurn(request.auth.uid, String(dataIn.regionId || ""));
		if (refusal) return { error: refusal };

		const plannedAhead = nextLines.length
			? nextLines.map((line, index) => `${index + 1}. "${line.question}" expects: ${line.expect}`).join("\n")
			: "(none, this is the last one)";
		const heardVariants = transcripts.map((transcript, index) => `${index + 1}. ${transcript}`).join("\n");

		const prompt = `You check the spoken answer of a student of German (level ${level}) in a short dialogue. The questions come from a fixed plan.
Topic of the dialogue: ${context}
Current question: "${question}"
What we expect from the student: ${expect}
Next questions in the plan:
${plannedAhead}

The phone's speech recognition heard these variants of the student's answer, the most likely first:
${heardVariants}

Respond ONLY with valid JSON:
{
  "heard": "the variant that makes the most sense as an answer, copied exactly",
  "german": true or false,
  "fits": true or false,
  "correct": true or false,
  "correction": "string",
  "feedback": "string",
  "action": "next" | "longer" | "retry" | "stay",
  "answeredAhead": [numbers],
  "reaction": "key",
  "answer": "key or empty string"
}

RULES:
- "fits" is true when the student answered the current question in German in a way that matches the expectation, even with small mistakes. Any name, country, job or choice is fine. Any sensible true answer also fits, even when it differs from the examples, for example "Nein, ich arbeite." to "Bist du Student?". It is false when the answer is not German, has nothing to do with the question, does not give the information the question asks for (for example "mit mir" to "Wo wohnt deine Familie?"), or makes no sense, for example random words put together.
- "correct" is true when the answer is correct spoken German. Level ${level} is the minimum, not a limit: words, phrases and grammar above the level are welcome and never a mistake. Only real grammar mistakes make it false, for example wrong word order, a wrong verb form or a wrong article. Never the content. This is speech, so never judge spelling, capitalization, punctuation, apostrophes or ß and ss. Extra correct words like schon, auch, sehr, ja, also, noch are fine. Colloquial spoken forms like alleine, gerne, nee, ne are correct. A word that looks cut or misspelled is a speech recognition slip: assume the student said the right word and never correct it. Names of people, cities and countries are the student's free choice: any name is fine, even an unusual or made-up one like Mutter or Mutte, never correct or comment on it. Answering more than asked or asking back (Und du?, Wie geht's?) is never a mistake. Missing greetings are fine. Speech recognition can drop small words, so do not mark an answer wrong only because of that.
- "german": false only when the student did not speak German at all.
- "correction": only when "fits" is true and "correct" is false, a short natural German version of exactly what the student said, keeping the student's meaning, facts and extra words, changing only the grammar mistake. It must be a sentence a native speaker would really say and it must answer the current question. If you cannot make such a sentence from the student's words, set "fits" to false and leave it empty. Never invent an answer the student did not give and never shorten it. Otherwise an empty string.
- "action": "stay" when "fits" is false; "longer" when the answer fits but is only one or two words where the expectation needs a sentence; "retry" when it fits but "correct" is false; "next" when "fits" and "correct" are true.
- "answeredAhead": only with "next", the numbers (1 or 2) of the next planned questions the student already clearly answered, and of the next planned questions that make no sense anymore after what the student said, for example a question about their mother after they said they live alone or have no family. Otherwise an empty array.
- "reaction": with "next", you are a friend in a conversation, not a teacher: never praise or grade the answer, the grading is shown separately. Choose a reaction only when a real person would react to the content of what the student said: ${listReactions(DIALOGUE_PRAISE)}. For greetings, names, simple facts and short answers that need no reaction, use an empty string; an empty string is the most common choice. ${recentReactions.length ? `Do not repeat these recent reactions: ${recentReactions.join(", ")}.` : ""} Otherwise an empty string.
- "answer": when the student asked you something, also only with "Und du?" or "Und dir?", pick the answer to it: ${listReactions(DIALOGUE_ANSWERS)}. "Und du?" after the student told their name asks your name, so it is ichHeisse; after "Wie geht's?" it is mirGehtEsGut; after telling where they come from it is ichKomme. Your name is Mia. Otherwise an empty string.
- "feedback": exactly one short, warm sentence strictly in ${feedbackLanguage}, talking to the student informally (like du, ты, ти, tu). If correct, praise briefly. If not correct, say in simple words which word to change and to what. Never use grammar terms like case, declension or conjugation, and never explain a rule you are not completely sure about. If "fits" is false, say kindly what the question asks, without giving the answer. Never use the dash characters "—" or "–".`;

		const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${GEMINI_API_KEY.value()}`;
		const response = await fetch(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				contents: [{ role: 'user', parts: [{ text: prompt }] }],
				generationConfig: {
					temperature: 0.2,
					maxOutputTokens: 400,
					response_mime_type: "application/json",
					thinkingConfig: { thinkingLevel: "MINIMAL" }
				}
			})
		});

		const resText = await response.text();
		if (!response.ok) {
			console.error("DIALOGUE ERROR:", response.status, resText);
			return { error: `Gemini error: ${response.status}` };
		}

		const content = JSON.parse(resText).candidates?.[0]?.content?.parts?.[0]?.text;
		if (!content) return { error: "EMPTY" };
		let answer = JSON.parse(content);
		if (Array.isArray(answer)) answer = answer[0] || {};

		const heard = String(answer.heard || "").trim() || transcripts[0];
		const fits = answer.fits === true;
		const correct = fits && answer.correct === true;
		const chosenAction = DIALOGUE_ACTIONS.includes(answer.action) ? answer.action : (correct ? "next" : "retry");
		const action = fits ? chosenAction : "stay";
		const suggested = fits && !correct ? String(answer.correction || "").trim() : "";
		const correction = sameSpokenWords(suggested, heard) ? "" : suggested;
		const answeredAhead = action === "next" && Array.isArray(answer.answeredAhead)
			? [...new Set(answer.answeredAhead.map(Number))].filter(offset => offset >= 1 && offset <= nextLines.length)
			: [];
		const reaction = action === "next"
			? pickKey(answer.reaction, DIALOGUE_PRAISE, "")
			: action === "stay" ? (answer.german === false ? "deutsch" : "nochmalZuhoeren") : "";
		const studentAnswer = findStudentQuestion(heard, question) || (Object.hasOwn(DIALOGUE_ANSWERS, answer.answer) ? answer.answer : "");
		return {
			heard,
			fits,
			correct,
			correction,
			feedback: String(answer.feedback || "").replace(/\s*[—–]\s*/g, ", ").trim(),
			action: action === "retry" && !correction ? "next" : action,
			answeredAhead,
			reaction: action === "retry" && !correction ? "" : reaction,
			answer: studentAnswer
		};
	} catch (err) {
		console.error("DIALOGUE ERROR:", err);
		return { error: String(err.message || err) };
	}
});
