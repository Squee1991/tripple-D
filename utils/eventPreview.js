export const PREVIEW_EVENT_ID = 'winter'

export function isPreviewEvent(id) {
  return id === PREVIEW_EVENT_ID && useRuntimeConfig().public.eventPreview === true
}
