// Portal redesign: the light/dark theme, remembered per browser in a cookie so
// the server renders the right one first (no flash). Dark is the default, as in
// the redesign.

export const THEME_COOKIE = 'hmm-theme'
export const DARK_CLASS = 'hmm-dark'

export type Theme = 'dark' | 'light'

export function themeFromCookie(value: string | undefined): Theme {
  return value === 'light' ? 'light' : 'dark'
}

const ONE_YEAR = 60 * 60 * 24 * 365

/** Browser only: remember a choice for a year. */
export function rememberCookie(name: string, value: string): void {
  document.cookie = `${name}=${value}; path=/; max-age=${ONE_YEAR}; samesite=lax`
}
