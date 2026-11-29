export default defineNitroPlugin(() => {
  const rawJson = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS && typeof rawJson === 'string' && rawJson.trim().startsWith('{')) {
    process.env.GOOGLE_APPLICATION_CREDENTIALS = rawJson.trim()
  }
})
