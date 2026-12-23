import { DEFAULT_LOCALE, KO_ENABLED, enabledLocale, type AppLocale } from './localeSwitch'

/** The visitor's language where no I18nProvider is left to ask: global-error and the root ErrorBoundary. */
export function cookieLocale(): AppLocale {
  if (!KO_ENABLED || typeof document === 'undefined') return DEFAULT_LOCALE
  const cookie = document.cookie.match(/(?:^|;\s*)locale=([^;]+)/)?.[1]
  return enabledLocale(cookie, DEFAULT_LOCALE)
}
