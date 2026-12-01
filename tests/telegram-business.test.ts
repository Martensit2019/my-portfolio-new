import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { parse, compileScript } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as contacts from '../app/data/site'

const approved = {
  general: 'https://t.me/m/4R-ClDAvZGEy', hero: 'https://t.me/m/8ZxsPZIGYjJi',
  contacts: 'https://t.me/m/5F7XEv2mZmEy', footer: 'https://t.me/m/yeiZpxb3YjQy',
  quiz: 'https://t.me/m/YvSp5Y6eNTIy', development: 'https://t.me/m/PluJCaAEYzI6',
  bots: 'https://t.me/m/0__JxB63Mzcy', studios: 'https://t.me/m/cIt5hN2jM2Uy',
  portfolio: 'https://t.me/m/eOrtdjIVMzVi', blog: 'https://t.me/m/0S1eH2WHMDAy',
} as const

function component() {
  const { descriptor } = parse(readFileSync('app/components/TelegramLink.vue', 'utf8'))
  const script = compileScript(descriptor, { id: 'telegram-test', inlineTemplate: true })
  const code = ts.transpileModule(script.content, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports: { default?: vue.Component } = {}
  const track = vi.fn()
  // Nuxt's auto-imports are injected here; the actual SFC template is compiled and rendered.
  new Function('require', 'exports', 'useAttrs', 'computed', 'useAnalytics', code)(
    (id: string) => id === 'vue' ? vue : id === '~/data/site' ? contacts : undefined,
    exports, vue.useAttrs, vue.computed, () => ({ trackTelegram: track }),
  )
  return exports.default!
}

describe('Telegram Business configuration', () => {
  it('contains exactly the ten approved, unique URLs', () => {
    expect(contacts.TELEGRAM_BUSINESS_LINKS).toEqual(approved)
    expect(new Set(Object.values(approved)).size).toBe(10)
    expect(contacts.getTelegramBusinessLink()).toBe(approved.general)
    expect(contacts.site.telegram.businessLinks).toBe(contacts.TELEGRAM_BUSINESS_LINKS)
  })
  it.each(Object.entries(approved))('%s resolves to the exact safe URL', (source, href) => {
    expect(contacts.getTelegramBusinessLink(source as contacts.TelegramSource)).toBe(href)
    const url = new URL(href)
    expect([url.protocol, url.hostname, url.username, url.password, url.port, url.search, url.hash]).toEqual(['https:', 't.me', '', '', '', '', ''])
    expect(url.pathname).toMatch(/^\/m\/[A-Za-z0-9_-]+$/)
  })
  it('separates the identity profile from business CTA URLs', () => {
    expect(contacts.TELEGRAM_PROFILE).toEqual({ username: 'Spichak_dev', displayUsername: '@Spichak_dev', profileUrl: 'https://t.me/Spichak_dev' })
    expect(Object.values(approved)).not.toContain(contacts.TELEGRAM_PROFILE.profileUrl)
    expect(JSON.stringify(contacts.site)).not.toMatch(/SpichakAndrey/i)
  })
})

describe('TelegramLink SSR integration', () => {
  it.each(Object.entries(approved))('renders %s with secure native navigation and slot', async (source, href) => {
    const html = await renderToString(vue.createSSRApp({ render: () => vue.h(component(), { source, class: 'button button-outline', 'aria-label': 'Обсудить проект', id: 'telegram' }, () => 'Текст ссылки') }))
    expect(html).toContain(`href="${href}"`)
    for (const attr of ['target="_blank"', 'rel="noopener noreferrer"', 'referrerpolicy="no-referrer"', 'aria-label="Обсудить проект"', 'class="button button-outline"', 'id="telegram"']) expect(html).toContain(attr)
    expect(html).toContain('Текст ссылки')
  })
  it('defaults to general and rejects navigation attribute overrides', async () => {
    const html = await renderToString(vue.createSSRApp({ render: () => vue.h(component(), {
      href: 'https://evil.test/?secret=DATA', target: '_self', rel: 'opener', referrerpolicy: 'unsafe-url', ping: 'https://evil.test', download: 'secret', 'data-event': 'lead_submit_success', 'data-telegram-source': 'evil',
    }) }))
    expect(html).toContain(`href="${approved.general}"`)
    expect(html).toContain('Написать в Telegram')
    expect(html).not.toMatch(/evil|unsafe-url|opener"|download|ping=|data-event=/)
  })
})
