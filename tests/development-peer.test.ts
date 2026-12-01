import { describe, expect, it } from 'vitest'
import { createEvent } from 'h3'
import { stampDevelopmentPeer, verifiedDevelopmentPeer } from '../server/utils/development-peer'
import { localRequest, peerAddress } from '../server/utils/http'

const secret = 'synthetic-development-peer-secret-'.repeat(2)
describe('Authenticated client address across the Nuxt development pipe', () => {
  it('replaces browser-supplied proof with the actual TCP peer', () => {
    const headers = { 'x-portfolio-dev-peer': '127.0.0.1', 'x-portfolio-dev-peer-signature': 'forged' }
    stampDevelopmentPeer(headers, '203.0.113.40', secret)
    expect(verifiedDevelopmentPeer(headers, secret)).toBe('203.0.113.40')
  })
  it('rejects a changed address or a proof from another process', () => {
    const headers: Record<string, string> = {}
    stampDevelopmentPeer(headers, '127.0.0.1', secret)
    expect(verifiedDevelopmentPeer(headers, secret)).toBe('127.0.0.1')
    expect(verifiedDevelopmentPeer(headers, 'different-development-secret-'.repeat(2))).toBeUndefined()
    headers['x-portfolio-dev-peer'] = '203.0.113.40'
    expect(verifiedDevelopmentPeer(headers, secret)).toBeUndefined()
  })
  it('fails closed without an actual IP or a sufficiently long secret', () => {
    const headers = { 'x-portfolio-dev-peer': '127.0.0.1', 'x-portfolio-dev-peer-signature': '0'.repeat(64) }
    stampDevelopmentPeer(headers, undefined, secret)
    expect(headers).toEqual({})
    stampDevelopmentPeer(headers, '127.0.0.1', 'short')
    expect(verifiedDevelopmentPeer(headers, secret)).toBeUndefined()
  })
  it('always keeps the direct TCP peer ahead of forwarded headers', () => {
    const headers: Record<string, string> = { host: 'localhost:3000' }
    stampDevelopmentPeer(headers, '127.0.0.1', secret)
    const event = createEvent({ headers, socket: { remoteAddress: '203.0.113.40' } } as Parameters<typeof createEvent>[0])
    expect(peerAddress(event)).toBe('203.0.113.40')
    expect(localRequest(event)).toBe(false)
  })
})
