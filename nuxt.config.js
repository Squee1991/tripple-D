import {defineNuxtConfig} from 'nuxt/config'
import {loadEnv} from 'vite'

const mode = process.env.NODE_ENV === 'production' ? 'production' : 'development'
const env = loadEnv(mode, process.cwd(), '')
const isProd = mode === 'production'

const firebaseConfig = {
	apiKey: process.env.FIREBASE_API_KEY || env.FIREBASE_API_KEY,
	authDomain: process.env.FIREBASE_AUTH_DOMAIN || env.FIREBASE_AUTH_DOMAIN,
	projectId: process.env.FIREBASE_PROJECT_ID || env.FIREBASE_PROJECT_ID,
	storageBucket: process.env.FIREBASE_STORAGE_BUCKET || env.FIREBASE_STORAGE_BUCKET,
	messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || env.FIREBASE_MESSAGING_SENDER_ID,
	appId: process.env.FIREBASE_APP_ID || env.FIREBASE_APP_ID,
}

let adminConfig = undefined
const rawJson = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON || env.GOOGLE_APPLICATION_CREDENTIALS_JSON

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS && typeof rawJson === 'string' && rawJson.trim().startsWith('{')) {
	process.env.GOOGLE_APPLICATION_CREDENTIALS = rawJson.trim()
}

if (rawJson) {
	try {
		const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson
		if (parsed.private_key) {
			parsed.private_key = parsed.private_key.replace(/\\n/g, '\n')
		}
		adminConfig = {serviceAccount: parsed}
	} catch (error) {
		console.error('Ошибка инициализации Firebase Admin:', error)
	}
}

const siteUrl = process.env.NUXT_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')

export default defineNuxtConfig({
	ssr: true,
	experimental: {
		payloadExtraction: true,
		appManifest: false
	},
	defaults: {
		nuxtLink: {prefetch: true, noPrefetch: false}
	},
	compatibilityDate: '2024-11-01',
	devtools: {enabled: false},
	modules: [
		'@nuxt/image',
		'@pinia/nuxt',
		'nuxt-vuefire',
		'@nuxtjs/google-fonts',
		'@nuxtjs/i18n',
		'@nuxtjs/color-mode'
	],
	vuefire: {
		config: firebaseConfig,
		auth: true,
		firestore: {
			experimentalForceLongPolling: true,
		},
		...(adminConfig ? {admin: adminConfig} : {}),
	},
	runtimeConfig: {
		stripeSecret: process.env.STRIPE_SECRET_KEY || env.STRIPE_SECRET_KEY,
		stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || env.STRIPE_WEBHOOK_SECRET,
		groqApiKey: process.env.GROQ_API_KEY || env.GROQ_API_KEY,
		ADMIN_UID1: process.env.ADMIN_UID1 || env.ADMIN_UID1,
		ADMIN_UID2: process.env.ADMIN_UID2 || env.ADMIN_UID2,
		public: {
			stripePublishableKey: process.env.VITE_STRIPE_PUBLIC_KEY || env.VITE_STRIPE_PUBLIC_KEY,
			firebaseApiKey: firebaseConfig.apiKey,
			revenuecatGoogleApiKey: process.env.NUXT_PUBLIC_REVENUECAT_GOOGLE_API_KEY,
			firebaseAuthDomain: firebaseConfig.authDomain,
			firebaseProjectId: firebaseConfig.projectId,
			firebaseStorageBucket: firebaseConfig.storageBucket,
			firebaseMessagingSenderId: firebaseConfig.messagingSenderId,
			firebaseAppId: firebaseConfig.appId,
			siteUrl,
		},
	},
	app: {
		baseURL: '/',
		head: {
			meta: [
				{name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover'}
			]
		}
	},
	css: [
		'~/assets/styles/reset.css',
		'~/assets/styles/theme.css',
	],
	colorMode: {
		preference: 'dark',
		fallback: 'dark',
		globalName: '__NUXT_COLOR_MODE__',
		classSuffix: '',
		storage: 'localStorage',
		storageKey: 'nuxt-color-mode',
	},
	sourcemap: !isProd,
	i18n: {
		strategy: 'no_prefix',
		lazy: true,
		langDir: 'locales',
		defaultLocale: 'en',
		locales: [
			{code: 'en', iso: 'en-US', name: 'English', file: 'en-US.json'},
			{code: 'pl', iso: 'pl-PL', name: 'Polski', file: 'pl-PL.json'},
			{code: 'hi', iso: 'hi-IN', name: 'हिन्दी', file: 'hi-IN.json'},
			{code: 'tr', iso: 'tr-TR', name: 'Türkçe', file: 'tr-TR.json'},
			{code: 'ro', iso: 'ro-RO', name: 'Română', file: 'ro-RO.json'},
			{code: 'es', iso: 'es-ES', name: 'Español', file: 'es-ES.json'},
			{code: 'fr', iso: 'fr-FR', name: 'Français', file: 'fr-FR.json'},
			{code: 'ru', iso: 'ru-RU', name: 'Русский', file: 'ru-RU.json'},
			{code: 'uk', iso: 'uk-UA', name: 'Українська', file: 'uk-UA.json'},
			{code: 'uz', iso: 'uz-UZ', name: 'Oʻzbekcha', file: 'uz-UZ.json'},
			{code: 'ar', iso: 'ar-SA', name: 'العربية', file: 'ar-SA.json'},
		],
		detectBrowserLanguage: {
			useCookie: true,
			cookieKey: 'i18n_redirected',
			alwaysRedirect: false,
			redirectOn: 'root',
			fallbackLocale: 'en',
		},
		bundle: {optimizeTranslationDirective: false},
	},
	plugins: ['~/plugins/simplebar.client.js'],
	googleFonts: {
		families: {
			'Uncial Antiqua': true,
			Kurale: true,
			Fredoka: true,
			'Lilita One': true,
			Nunito: true,
			Kablammo: true,
			'Rubik Wet Paint': true

		},
	},
	vite: {
		build: {
			minify: 'esbuild'
		},
		esbuild: {
			drop: isProd ? ['console', 'debugger'] : [],
			legalComments: 'none',
		},
		rollupOptions: {
			external: ['@capacitor/local-notifications']
		}
	},
	nitro: {
		compressPublicAssets: true
	},
	routeRules: {
		'/**': { ssr: false },
		'/info-about': { ssr: false },
		'/': { ssr: true },
		'/privacy': { ssr: true },
		'/admin/**': {status: 404},
		'/wp-login.php': {status: 404},
		'/sounds/**': {headers: {'Cache-Control': 'no-cache, no-store, must-revalidate'}},
		'/images/**': {headers: {'Cache-Control': 'no-cache, no-store, must-revalidate'}},
		'/*.png': {headers: {'Cache-Control': 'no-cache, no-store, must-revalidate'}}
	},
})