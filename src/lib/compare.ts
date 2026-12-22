/** Order of two ISO dates, ids or keys: plain, and far cheaper than comparing them as words. */
export const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
