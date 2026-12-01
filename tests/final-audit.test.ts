import { describe, expect, it } from 'vitest'
import { assertPublicOrigin, canonicalOrigin, serializeJsonLd, sitePolicy } from '../shared/utils/site-policy'
import { privacyOverviewSchema } from '../shared/schemas/admin'

describe('Stage 7: origin and structured data boundary', () => {
  it.each(['http://127.0.0.1:3000', 'http://localhost:3000', 'https://example.com', 'https://preview.invalid', 'https://10.0.0.1', 'https://192.168.1.1', 'https://172.16.0.1'])('does not enable indexing for %s', origin => {
    expect(() => assertPublicOrigin(origin)).toThrow()
    expect(() => sitePolicy(origin, origin, true)).toThrow()
    expect(sitePolicy(origin, origin, false).indexable).toBe(false)
  })
  it.each(['https://user:password@portfolio.test', 'https://portfolio.test/path', 'https://portfolio.test/?x=1', 'https://portfolio.test/#fragment', 'javascript:alert(1)'])('rejects a non-origin site URL: %s', value => {
    expect(() => canonicalOrigin(value)).toThrow()
  })
  it('preserves JSON values while preventing script breakout', () => {
    const value = { name: '</script><script>alert(1)</script>&\u2028' }
    const encoded = serializeJsonLd(value)
    expect(encoded).not.toContain('<')
    expect(encoded).not.toContain('&')
    expect(JSON.parse(encoded)).toEqual(value)
  })
  it('bounds independent privacy page parameters', () => {
    expect(privacyOverviewSchema.parse({})).toEqual({ openPage: 1, historyPage: 1, retentionPage: 1 })
    expect(privacyOverviewSchema.parse({ openPage: '5' }).openPage).toBe(5)
    for (const value of [{ openPage: 0 }, { historyPage: -1 }, { retentionPage: 'abc' }, { search: 'private contact' }, { openPage: 100001 }]) expect(privacyOverviewSchema.safeParse(value).success).toBe(false)
  })
})
