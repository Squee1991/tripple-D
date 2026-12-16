const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onCall, onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");

if (admin.apps.length === 0) admin.initializeApp();

const { Resend} = require("resend");
const cors = require("cors")({origin: true});
const crypto = require("crypto");
const db = admin.firestore();

const CYCLE_MS = 24 * 60 * 60 * 1000;
const IMMUNITY_RANK_HATS = 500;
const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const RESEND_API_KEY = defineSecret("RESEND_API_KEY");
let timeZone = 'ru-RU'

// Тексты пуш-напоминаний на языке приложения (поле users/{uid}.locale пишет клиент, utils/saveUserLocale.js).
// Совпадают с локальными напоминаниями reminders.n1Title / n1Body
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

// 'ru-RU' → 'ru'; язык не сохранён или неизвестен → английский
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

		const userLocale = String(dataIn.userLocale || 'ru').split('-')[0].trim();
		const modelId = 'gemini-3.5-flash-lite';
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
- Write EVERYTHING strictly in ${userLocale}. Do NOT default to Russian unless userLocale is 'ru'.
- NO greetings, NO filler, NO persona ("Привет", "Я ёжик", etc.). Start immediately with the explanation.
- When explaining location prepositions, explicitly state: "When the question is 'Where?' (Wo?), I should use Dativ and put the noun's article in Dativ. For Akkusativ, I should apply the same rule."

CRITICAL: Respond ONLY with valid JSON matching this schema:
{ "explanation": "string" }`;

		} else if (action === "imageHint") {
			const referenceDescription = dataIn.referenceDescription || "";
			const userLevel = dataIn.userLevel || "A1";

			const taskInstruction = `The user needs ideas BEFORE writing a sentence about an image described as: "${referenceDescription}".

STRICT RULES FOR HINT:
1. "hintText":
- Exactly 1 ULTRA-SHORT sentence strictly in language: ${userLocale}.
- STRICT BAN ON FLUFF: NO greetings, NO filler words, NO persona.
- Instruct the user in ${userLocale} to start their sentence with the main German subject from the description and use the clues below.
- The German subject itself must remain in German inside quotes «...», but the instruction text around it MUST be entirely in ${userLocale}.

2. "vocabulary":
- Exactly 4 items.
- "de": ONLY the German words/phrase. NEVER put translations or dashes inside "de"!
- "tr": ONLY the short translation strictly in ${userLocale} without dashes.

3. "grammarTip":
- 1 short practical sentence on word order or endings strictly in ${userLocale}.
- If explaining location prepositions, explicitly state: "When the question is 'Where?' (Wo?), I should use Dativ and put the noun's article in Dativ. For Akkusativ, I should apply the same rule."`;

			systemPrompt = `You are a direct and concise German language tutor.
Target German level: ${userLevel}. User interface language: ${userLocale}.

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
  "translation": "Translation strictly in ${userLocale}" 
}`;
			} else if (subAction === "hint") {
				const sentenceStart = dataIn.sentenceStart || "";
				systemPrompt = `The user needs help finishing the German sentence: "${sentenceStart}".
Provide 3 short, distinct, and natural ways to finish it at the ${level} level. 
CRITICAL: Respond ONLY with valid JSON:
{ 
  "hints": [ 
    { "de": "first option", "tr": "translation in ${userLocale}" },
    { "de": "second option", "tr": "translation in ${userLocale}" },
    { "de": "third option", "tr": "translation in ${userLocale}" }
  ] 
}`;
			} else if (subAction === "evaluate") {
				const sentenceStart = dataIn.sentenceStart || "";
				const userEnding = dataIn.userEnding || "";

				systemPrompt = `You are a strict, direct German tutor.
The user completed the sentence "${sentenceStart}" with the text "${userEnding}".
Evaluate the grammatical correctness and naturalness of the complete sentence.

STRICT RULES FOR EXPLANATION:
- Write your feedback entirely in ${userLocale}. Do NOT default to Russian unless userLocale is 'ru'.
- NO greetings, NO fluff, NO persona. Start immediately.
- If the user made a mistake with prepositions of location, explicitly state: "When the question is 'Where?' (Wo?), I should use Dativ and put the noun's article in Dativ. For Akkusativ, I should apply the same rule."
- Keep the feedback supportive but short (1-3 sentences).

CRITICAL: Respond ONLY with valid JSON:
{
  "isCorrect": boolean,
  "feedback": "Your explanation in ${userLocale}",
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
1. Write EVERYTHING (including any list markers or headers) strictly in ${userLocale}. DO NOT use English words like "Translation", "Detailed Breakdown", or "Rule".
2. NO greetings, NO fluff, NO persona. Start immediately.
3. DO NOT mention or analyze incorrect options. Explain ONLY the correct answer.
4. FORMAT: 
   - First paragraph: Provide the full translation of the sentence.
   - Following paragraphs: Break down the rule step-by-step (analyze the grammatical case, gender, and the specific rule applied).
   - Use bullet points or clear symbols (like "•") for the step-by-step breakdown.
5. If explaining prepositions of location, explicitly state: "When the question is 'Where?' (Wo?), I should use Dativ and put the noun's article in Dativ. For Akkusativ, I should apply the same rule."

CRITICAL: Respond ONLY with a valid JSON object matching this schema. Format the "explanation" string with double line breaks (\\n\\n) to clearly separate the translation from the breakdown:
{
  "correctOption": "${correctAnswer}",
  "explanation": "Your fully localized explanation string"
}`;
		}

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

const DIALOGUE_DAILY_LIMIT = 300;
const DIALOGUE_ACTIONS = ["next", "retry", "longer", "stay"];
const DIALOGUE_LOOK_AHEAD = 2;

const normalizeSentence = (text) => text.toLowerCase().replace(/[^a-zäöüß ]/g, "").replace(/\s+/g, " ").trim();

const removeRepeatedQuestion = (say, nextQuestion) => {
	const plannedText = normalizeSentence(nextQuestion);
	const sentences = say.match(/[^.!?]+[.!?]*/g) || [];
	return sentences
		.map(sentence => sentence.trim())
		.filter(sentence => sentence && !sentence.endsWith("?"))
		.filter(sentence => !plannedText.includes(normalizeSentence(sentence)))
		.join(" ");
};
const DIALOGUE_LEVEL_RULES = {
	A1: "only very simple, frequent words, present tense, short main clauses, no subordinate clauses.",
	A2: "simple everyday words, present and Perfekt, short sentences, simple connectors like und, aber, weil.",
	B1: "everyday words, all common tenses, natural sentences with subordinate clauses, still clear and not too long."
};
const VOICE_DAILY_LIMIT = 400;
const HEDGEHOG_VOICE = "Leda";
const HEDGEHOG_VOICE_MODEL = "gemini-3.8-flash-lite-tts";
const HEDGEHOG_VOICE_STYLE = "young woman, native speaker from Germany, standard German pronunciation, never an English accent, friendly, speaking slowly and clearly for a beginner";

const findAudioData = (node) => {
	if (!node || typeof node !== 'object') return null;
	if (node.type === 'audio' && typeof node.data === 'string') return node.data;
	const children = Array.isArray(node) ? node : Object.values(node);
	let found = null;
	for (const child of children) {
		const data = findAudioData(child);
		if (data) found = data;
	}
	return found;
};

exports.hedgehogVoice = onCall({
	secrets: [GEMINI_API_KEY],
	memory: "256Mi",
	timeoutSeconds: 60,
	cors: true
}, async (request) => {
	if (!request.auth || !request.auth.uid) {
		return { error: "UNAUTHORIZED" };
	}

	const text = String((request.data || {}).text || "").trim().slice(0, 200);
	if (!text) return { error: "NO_TEXT" };

	const cacheKey = crypto
		.createHash("sha1")
		.update(`${HEDGEHOG_VOICE_MODEL}|${HEDGEHOG_VOICE}|${HEDGEHOG_VOICE_STYLE}|${text}`)
		.digest("hex");
	const cacheRef = db.collection("voiceCache").doc(cacheKey);

	try {
		const cached = await cacheRef.get();
		if (cached.exists) return { audio: cached.data().audio, mimeType: "audio/wav" };

		const today = new Date().toISOString().split('T')[0];
		const usageRef = db.collection("users").doc(request.auth.uid).collection("usage").doc(today);
		const usageSnap = await usageRef.get();
		const voicesToday = usageSnap.exists ? (usageSnap.data().voiceCount || 0) : 0;
		if (voicesToday >= VOICE_DAILY_LIMIT) return { error: "LIMIT_REACHED" };

		const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'x-goog-api-key': GEMINI_API_KEY.value()
			},
			body: JSON.stringify({
				model: HEDGEHOG_VOICE_MODEL,
				input: [{
					type: "user_input",
					content: [{
						type: "text",
						text,
						annotations: [{ type: "speech_metadata", style: HEDGEHOG_VOICE_STYLE }]
					}]
				}],
				response_format: { type: "audio", mime_type: "audio/wav" },
				generation_config: { speech_config: [{ voice: HEDGEHOG_VOICE }] }
			})
		});

		const resText = await response.text();
		if (!response.ok) {
			console.error("VOICE ERROR:", response.status, resText);
			return { error: `Gemini error: ${response.status}` };
		}

		const audio = findAudioData(JSON.parse(resText));
		if (!audio) {
			console.error("VOICE EMPTY:", resText.slice(0, 500));
			return { error: "EMPTY" };
		}

		await Promise.all([
			cacheRef.set({ audio, text, createdAt: admin.firestore.FieldValue.serverTimestamp() }),
			usageRef.set({
				voiceCount: admin.firestore.FieldValue.increment(1),
				updatedAt: admin.firestore.FieldValue.serverTimestamp()
			}, { merge: true })
		]);

		return { audio, mimeType: "audio/wav" };
	} catch (err) {
		console.error("VOICE ERROR:", err);
		return { error: String(err.message || err) };
	}
});

exports.hedgehogDialogue = onCall({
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
	const question = String(dataIn.question || "").slice(0, 300);
	const expect = String(dataIn.expect || "").slice(0, 400);
	const nextLines = (Array.isArray(dataIn.nextLines) ? dataIn.nextLines : [])
		.slice(0, DIALOGUE_LOOK_AHEAD)
		.map(line => ({
			question: String(line?.question || "").slice(0, 300),
			expect: String(line?.expect || "").slice(0, 400)
		}))
		.filter(line => line.question);
	const repeatTarget = String(dataIn.repeatTarget || "").slice(0, 300);
	const level = String(dataIn.level || "A1").slice(0, 2).toUpperCase();
	const context = String(dataIn.context || "").slice(0, 1000);
	const userLocale = String(dataIn.userLocale || 'ru').split('-')[0].trim();
	const feedbackLanguage = getExamLanguageName(userLocale, 'Russian');
	if (!rawAudio) return { error: "NO_AUDIO" };
	if (!question) return { error: "NO_QUESTION" };

	const audioBase64 = rawAudio.includes('base64,') ? rawAudio.split('base64,')[1] : rawAudio;
	if (audioBase64.length > 5 * 1024 * 1024) return { error: "TOO_LARGE" };

	const today = new Date().toISOString().split('T')[0];
	const usageRef = db.collection("users").doc(request.auth.uid).collection("usage").doc(today);

	try {
		const usageSnap = await usageRef.get();
		const turnsToday = usageSnap.exists ? (usageSnap.data().dialogueCount || 0) : 0;
		if (turnsToday >= DIALOGUE_DAILY_LIMIT) return { error: "LIMIT_REACHED" };

		const levelRules = DIALOGUE_LEVEL_RULES[level] || DIALOGUE_LEVEL_RULES.A1;
		const plannedAhead = nextLines.length
			? nextLines.map((line, index) => `${index + 1}. "${line.question}" expects: ${line.expect}`).join("\n")
			: "(none, this is the last one)";
		const answerFormat = `Respond ONLY with valid JSON:
{
  "heard": "exact transcript of everything the student said, word for word, including greetings and questions, without correcting or shortening anything, or an empty string",
  "studentQuestion": "the question the student asked you in this answer (for example \"Wie geht's?\" or \"Und du?\"), or an empty string",
  "fits": true or false,
  "correct": true or false,
  "correction": "string",
  "feedback": "string",
  "action": "next" | "retry" | "longer" | "stay",
  "answeredAhead": [numbers of the next planned questions the student already answered],
  "say": "string",
  "sayTranslation": "string"
}`;
		const commonRules = `- "heard" contains only words that are really audible in the recording. If the recording is silent, too short, only noise or unclear, "heard" is an empty string and "fits" is false. Never invent an answer, never take words or names from these instructions.
- "say" is spoken German. Language level ${level}: ${levelRules} Stay strictly inside the topic of the dialogue. Never use words that are also English, like "Super", "OK", "Cool" or "Nice". At most 12 words.
- "sayTranslation": the translation of "say" into ${feedbackLanguage}, empty when "say" is empty.
- "feedback": exactly one short, warm sentence strictly in ${feedbackLanguage}.
- Never use the dash characters "—" or "–" anywhere.`;

		const prompt = repeatTarget
			? `You check a student of German (level ${level}) who repeats a corrected sentence.
The student must say: "${repeatTarget}"

Listen to the audio. ${answerFormat}

RULES:
- "fits" is true when the student said the target sentence, small pronunciation differences are fine. Otherwise false.
- "correct" equals "fits". "correction" is "${repeatTarget}" when "fits" is false, otherwise empty.
- "action" is "next" when "fits" is true, otherwise "stay".
- "say": when "fits" is true, 1 to 3 words of praise (for example "Genau!", "Sehr gut!", "Richtig!"). When false, a very short kind request to say the sentence once more.
- "feedback": praise when correct, otherwise name what is still different.
${commonRules}`
			: `You lead a short spoken dialogue with a student of German (level ${level}). The questions come from a fixed plan, your job is to react to what the student really said.
You are the person described in the topic and have your own name from there. The student's name is never your name. When the student asks your name or says "und du?" after telling their name, answer with your own name, for example "Ich heiße Mia.".
Topic of the dialogue: ${context}
Your current question: "${question}"
What we expect from the student: ${expect}
Next questions in the plan:
${plannedAhead}

Listen to the audio with the student's answer. ${answerFormat}

RULES:
- "fits" is true when the student answered the current question in German in a way that matches the expectation, even with small mistakes. Any name, country, job or choice is fine. It is false when there is no speech, the speech is not German, or the answer has nothing to do with the question.
- "correct" is true when the answer is correct German for level ${level}. Do not be pedantic: missing greetings and punctuation are fine. Ignore capitalization.
- "correction": when "correct" is false, a short natural German version of what the student wanted to say. Otherwise an empty string.
- Choose "action":
  - "stay": "fits" is false. "say" asks the current question again in other, simpler words, or kindly brings the student back to the question.
  - "longer": "fits" is true, but the student only said one or two words where the expectation needs a sentence. "say" asks for a whole sentence and gives its start, for example "Sag bitte einen ganzen Satz: Ich wohne in ...".
  - "retry": "fits" is true but "correct" is false. "say" is a very short kind request to say the corrected sentence once more, for example "Fast! Sag es noch einmal.". Do not repeat the correction in "say".
  - "next": "fits" and "correct" are true.
- "answeredAhead": only when "action" is "next", the numbers of the next planned questions (1 or 2) that the student already clearly answered in this answer, for example [1] or [2] or [1, 2]. Only count a question when its expectation is really fulfilled. Otherwise an empty array.
- For "next", "say" is a short natural reaction to what the student actually said (for example "Schön!", "Aus Polen, toll!", using the name or detail the student really said). If "studentQuestion" is not empty, "say" must start with a short answer to it in German (for example "Mir geht es gut, danke!"), then the reaction. It must not contain a question, because the next open question from the plan follows right after it. If that question already starts with a reaction like "Freut mich!" or "Danke, gut!", do not repeat a similar reaction.
- "feedback": if correct, praise briefly. If not correct, name the fix in simple words. If "fits" is false, say kindly what kind of answer is expected.
${commonRules}`;

		const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${GEMINI_API_KEY.value()}`;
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
					temperature: 0.2,
					response_mime_type: "application/json"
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

		await usageRef.set({
			dialogueCount: admin.firestore.FieldValue.increment(1),
			updatedAt: admin.firestore.FieldValue.serverTimestamp()
		}, { merge: true });

		const heard = String(answer.heard || "").trim();
		const fits = answer.fits === true && heard.length > 0;
		const correct = fits && answer.correct === true;
		const chosenAction = DIALOGUE_ACTIONS.includes(answer.action) ? answer.action : (fits ? "next" : "stay");
		const action = fits ? chosenAction : "stay";
		const rawSay = String(answer.say || "").trim();
		const isMovingOn = !repeatTarget && action === "next";
		const answeredAhead = isMovingOn && correct && Array.isArray(answer.answeredAhead)
			? [...new Set(answer.answeredAhead.map(Number))].filter(offset => offset >= 1 && offset <= nextLines.length)
			: [];
		const say = isMovingOn ? removeRepeatedQuestion(rawSay, nextLines.map(line => line.question).join(" ")) : rawSay;
		const sayTranslation = say && say === rawSay ? String(answer.sayTranslation || "").trim() : "";
		return {
			heard,
			fits,
			correct,
			correction: correct ? "" : String(answer.correction || "").trim(),
			feedback: String(answer.feedback || "").trim(),
			action,
			answeredAhead,
			say: say || (fits ? "" : "Wie bitte?"),
			sayTranslation
		};
	} catch (err) {
		console.error("DIALOGUE ERROR:", err);
		return { error: String(err.message || err) };
	}
});
