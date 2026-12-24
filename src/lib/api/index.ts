/**
 * What a page needs to call our own routes. Browser code imports from here, so nothing of the
 * server may be added: routes take errorHandler.ts, middleware/ and zodValidation/ directly.
 */
export { apiFetch, type ApiFetchOptions } from './ApiClient'
export type { ChatMessage } from './validator'
