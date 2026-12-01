import { createHmac, timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'
import type { IncomingHttpHeaders } from 'node:http'

const addressHeader = 'x-portfolio-dev-peer'
const signatureHeader = 'x-portfolio-dev-peer-signature'
const signature = (address: string, secret: string) => createHmac('sha256', secret).update(address).digest()

// Nuxt's TCP listener replaces browser-supplied values before the named-pipe proxy.
// The random secret lives only in the dev process and its Nitro worker.
export function stampDevelopmentPeer(headers: IncomingHttpHeaders, address: string | undefined, secret: string) {
  delete headers[addressHeader]
  delete headers[signatureHeader]
  if (!address || !isIP(address) || secret.length < 32) return
  headers[addressHeader] = address
  headers[signatureHeader] = signature(address, secret).toString('hex')
}

export function verifiedDevelopmentPeer(headers: IncomingHttpHeaders, secret: string) {
  const address = headers[addressHeader]
  const proof = headers[signatureHeader]
  if (secret.length < 32 || typeof address !== 'string' || !isIP(address) || typeof proof !== 'string' || !/^[a-f0-9]{64}$/.test(proof)) return
  if (timingSafeEqual(signature(address, secret), Buffer.from(proof, 'hex'))) return address
}
