import tailwindcss from '@tailwindcss/vite'
import { randomBytes } from 'node:crypto'
import { archiveRouteRules } from './shared/utils/archive-policy'
import { stampDevelopmentPeer } from './server/utils/development-peer'

let removeDevelopmentPeerListener: (() => void) | undefined

export default defineNuxtConfig({
  // Isolate CLI QA/build output from the running primary development server.
  buildDir: process.env.PORTFOLIO_BUILD_DIR || '.nuxt',
  compatibilityDate: '2026-11-22',
  devtools: { enabled: false },
  hooks: {
    'build:manifest'(manifest) {
      // SSR was prefetching every dynamic layout, including the admin dependency graph,
      // on public visits. Keep required preloads and load optional chunks on demand.
      for (const resource of Object.values(manifest)) resource.prefetch = false
    },
    'nitro:config'(config) {
      if (config.dev && !process.env.PORTFOLIO_DEV_PROXY_SECRET) process.env.PORTFOLIO_DEV_PROXY_SECRET = randomBytes(32).toString('hex')
    },
    listen(server) {
      removeDevelopmentPeerListener?.()
      const secret = process.env.PORTFOLIO_DEV_PROXY_SECRET
      if (!secret) return
      const forwardPeer = (request: import('node:http').IncomingMessage) => stampDevelopmentPeer(request.headers, request.socket.remoteAddress, secret)
      server.prependListener('request', forwardPeer)
      removeDevelopmentPeerListener = () => server.removeListener('request', forwardPeer)
    },
    close() { removeDevelopmentPeerListener?.(); removeDevelopmentPeerListener = undefined },
  },
  modules: ['shadcn-nuxt', 'nuxt-auth-utils'],
  auth: { loadStrategy: 'none' },
  shadcn: { prefix: 'Ui', componentDir: './app/components/ui' },
  vite: { plugins: [tailwindcss()] },
  css: ['~/assets/css/tailwind.css', '~/assets/css/fonts.css', '~/assets/css/main.css', '~/assets/css/refinements.css', '~/assets/css/portfolio-dark.css', '~/assets/css/portfolio-light.css'],
  runtimeConfig: {
    session: { password: '', name: 'portfolio-admin', maxAge: 28800, cookie: { httpOnly: true, sameSite: 'strict', secure: process.env.APP_ENV === 'production', path: '/' } },
    public: {
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 'http://127.0.0.1:3000',
      siteIndexable: false,
      metrikaId: process.env.NUXT_PUBLIC_METRIKA_ID || '',
      analyticsEnabled: false,
      googleVerification: process.env.NUXT_PUBLIC_GOOGLE_VERIFICATION || '',
      yandexVerification: process.env.NUXT_PUBLIC_YANDEX_VERIFICATION || '',
    },
  },
  app: { head: { script: [{ key: 'admin-prepaint', innerHTML: "if(/^\\/admin(?:\\/|$)/.test(location.pathname)){try{var p=decodeURIComponent((document.cookie.match(/(?:^|; )admin-theme=([^;]*)/)||[])[1]||'dark');var t=p==='light'?'light':'dark';document.documentElement.dataset.adminTheme=t;document.documentElement.className=t}catch(e){}}" }], htmlAttrs: { lang: 'ru' }, title: 'Андрей Спичак — сайты для бизнеса', link: [{ rel: 'icon', type: 'image/x-icon', href: '/favicon.ico?v=3' }, { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png?v=3' }, { rel: 'icon', type: 'image/svg+xml', sizes: 'any', href: '/favicon.svg?v=3' }, { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png?v=3' }, { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/manrope-cyrillic-wght-normal.woff2', crossorigin: 'anonymous' }, { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/manrope-latin-wght-normal.woff2', crossorigin: 'anonymous' }], meta: [{ name: 'theme-color', content: '#080c17' }] } },
  nitro: { compressPublicAssets: true },
  routeRules: {
    ...archiveRouteRules,
    '/admin': { ssr: false, prerender: false, headers: { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow' } },
    '/admin/**': { ssr: false, prerender: false, headers: { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow' } },
    '/api/**': { headers: { 'Cache-Control': 'no-store' } },
    '/projects/**': { headers: { 'Cache-Control': 'public, max-age=86400' } },
    '/fonts/**': { headers: { 'Cache-Control': 'public, max-age=86400' } },
    '/_nuxt/**': { headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } },
    '/index.html': { redirect: { to: '/', statusCode: 301 } },
  },
})
