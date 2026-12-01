export function clearMetrikaStorage() {
  for (const type of ['localStorage', 'sessionStorage'] as const) {
    try {
      const storage = window[type]
      for (const key of Object.keys(storage)) if (/^_ym/.test(key)) storage.removeItem(key)
    } catch { /* Storage may be disabled. */ }
  }
  const labels = location.hostname.split('.')
  const domains = ['', ...labels.map((_, index) => labels.slice(index).join('.'))]
  const parts = location.pathname.split('/')
  const paths = new Set(['/', ...parts.map((_, index) => parts.slice(0, index + 1).join('/') || '/')])
  for (const cookie of document.cookie.split(';')) {
    const name = cookie.split('=')[0]?.trim() || ''
    if (!/^_ym/.test(name)) continue
    for (const domain of domains) for (const path of paths) {
      document.cookie = `${name}=; Max-Age=0; Path=${path};${domain ? ` Domain=${domain};` : ''}`
    }
  }
}
