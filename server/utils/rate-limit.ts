import { createHmac, randomBytes } from 'node:crypto'
const fallbackSecret = randomBytes(32).toString('hex')
interface Bucket { count: number; reset: number }
export class LeadRateLimiter {
  private buckets = new Map<string, Bucket>()
  constructor(private limit = 5, private windowMs = 15 * 60 * 1000, private secret = fallbackSecret) {}
  check(address: string, now = Date.now()) {
    // The key contains no raw IP. Entries expire and the table is bounded.
    if (this.buckets.size > 5000) for (const [key, value] of this.buckets) if (value.reset <= now) this.buckets.delete(key)
    const key = createHmac('sha256', this.secret).update(address).digest('hex')
    const bucket = this.buckets.get(key)
    if (bucket && bucket.reset > now) {
      if (bucket.count >= this.limit) return { allowed: false, retryAfter: Math.ceil((bucket.reset - now) / 1000) }
      bucket.count++
      return { allowed: true, retryAfter: 0 }
    }
    if (this.buckets.size >= 10000) return { allowed: false, retryAfter: 60 }
    this.buckets.set(key, { count: 1, reset: now + this.windowMs })
    return { allowed: true, retryAfter: 0 }
  }
}
let limiter: LeadRateLimiter | undefined
export function getLeadLimiter(secret?: string) {
  return limiter ||= new LeadRateLimiter(5, 15 * 60 * 1000, secret || fallbackSecret)
}
