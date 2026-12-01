import { describe, expect, it } from 'vitest'
import { sitePolicy } from '../shared/utils/site-policy'
import { isAllowedLeadOrigin } from '../server/utils/lead-origin'

const primary = 'https://www.andreyspichak.ru'
describe('Индексация и canonical', () => {
  it('preview закрыт от индексации даже при включённом публичном запуске', () => {
    expect(sitePolicy('https://my-portfolio-gp4e.vercel.app/for-agencies', primary, true)).toMatchObject({ indexable: false, robots: 'noindex, nofollow', redirect: undefined })
  })
  it('основной домен индексируется только при явном включении', () => {
    expect(sitePolicy(primary + '/', primary, false).indexable).toBe(false)
    expect(sitePolicy(primary + '/', primary, 'true').indexable).toBe(true)
  })
  it('алиас основного домена сохраняет путь и параметры, не меняя DNS', () => {
    expect(sitePolicy('https://andreyspichak.ru/portfolio/rpabot?x=1', primary, true).redirect).toBe(primary + '/portfolio/rpabot?x=1')
    expect(sitePolicy('https://andreyspichak.ru//outside.example', primary, true).redirect).toBe(primary + '//outside.example')
    expect(sitePolicy('https://andreyspichak.ru/', primary, false).redirect).toBeUndefined()
    expect(sitePolicy('http://www.andreyspichak.ru/', primary, true).redirect).toBe(primary + '/')
  })
})

describe('Разрешённые источники формы', () => {
  it('принимает canonical и явно разрешённую тестовую версию независимо от индексации', () => {
    expect(isAllowedLeadOrigin(primary, primary)).toBe(true)
    expect(isAllowedLeadOrigin('https://my-portfolio-gp4e.vercel.app', primary, 'https://my-portfolio-gp4e.vercel.app')).toBe(true)
  })
  it('не разрешает произвольные проекты Vercel и поддомены', () => {
    for (const origin of ['https://attacker.vercel.app', 'https://www.andreyspichak.ru.attacker.example', 'null', undefined, primary + '/path']) expect(isAllowedLeadOrigin(origin, primary)).toBe(false)
  })
  it('принимает только точные адреса деплоя из доверенной серверной конфигурации', () => {
    expect(isAllowedLeadOrigin('https://my-deploy.vercel.app', primary, '', ['my-deploy.vercel.app'])).toBe(true)
    expect(isAllowedLeadOrigin('https://attacker.example', primary, '', ['my-deploy.vercel.app'])).toBe(false)
    expect(isAllowedLeadOrigin('http://127.0.0.1:3000', primary, '', [], true)).toBe(true)
    expect(isAllowedLeadOrigin('http://127.0.0.1:3000', primary)).toBe(false)
  })
})
