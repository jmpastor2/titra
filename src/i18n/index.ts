import i18n, { type BackendModule } from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import es from './es.json'

export const SUPPORTED_LOCALES = ['es', 'en'] as const
export type AppLocale = (typeof SUPPORTED_LOCALES)[number]

/** Spanish comes with the app, and is what shows if anything fails; English, only when chosen. */
const onDemand: BackendModule = {
  type: 'backend',
  init: () => undefined,
  read: (language, _namespace, done) => {
    if (language !== 'en') return done(null, {})
    void import('./en.json').then(
      (m) => done(null, m.default),
      (e: Error) => done(e, null),
    )
  },
}

/** Settles when the texts of the language in use are here. In Spanish, at once. */
export const i18nReady: Promise<unknown> = i18n
  .use(onDemand)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { es: { translation: es } },
    partialBundledLanguages: true,
    react: { useSuspense: false },
    fallbackLng: 'es',
    supportedLngs: SUPPORTED_LOCALES,
    nonExplicitSupportedLngs: true,
    load: 'languageOnly',
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'titra.locale',
      caches: ['localStorage'],
    },
    returnNull: false,
  })

export function currentLocale(): AppLocale {
  const lng = i18n.resolvedLanguage ?? i18n.language ?? 'es'
  return lng.startsWith('en') ? 'en' : 'es'
}

export function setLocale(locale: AppLocale): void {
  void i18n.changeLanguage(locale)
  document.documentElement.lang = locale
}

export default i18n
