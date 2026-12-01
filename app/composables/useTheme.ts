export type PortfolioTheme = 'dark' | 'light'

export function useTheme() {
  const preference = useCookie<PortfolioTheme>('portfolio-theme', {
    default: () => 'dark',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    path: '/',
  })
  const theme = useState<PortfolioTheme>('portfolio-theme', () => preference.value === 'light' ? 'light' : 'dark')

  function toggleTheme() {
    theme.value = theme.value === 'dark' ? 'light' : 'dark'
    preference.value = theme.value
  }

  return { theme: readonly(theme), toggleTheme }
}
