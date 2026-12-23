import '@testing-library/jest-dom/vitest'
import i18n from '@/i18n'
import en from '@/i18n/en.json'

// The app fetches English when it is chosen; the tests switch language in the middle of a line.
i18n.addResourceBundle('en', 'translation', en)
