import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 32).toString('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const next = scryptSync(password, salt, 32)
  const prev = Buffer.from(hash, 'hex')
  if (prev.length !== next.length) return false
  return timingSafeEqual(prev, next)
}

export function signToken(payload: Record<string, unknown>, secret: string, ttlMs: number): string {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + ttlMs })).toString('base64url')
  const sig = createHmac('sha256', secret).update(body).digest('base64url')
  return `${body}.${sig}`
}

export function readToken(token: string, secret: string): Record<string, unknown> | null {
  const [body, sig] = token.split('.')
  if (!body || !sig) return null
  const expect = createHmac('sha256', secret).update(body).digest('base64url')
  const a = Buffer.from(sig)
  const b = Buffer.from(expect)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  const data = JSON.parse(Buffer.from(body, 'base64url').toString()) as Record<string, unknown>
  if (typeof data.exp !== 'number' || data.exp < Date.now()) return null
  return data
}

export function paySign(secret: string, orderId: string, amount: number, status: string): string {
  return createHmac('sha256', secret).update(`${orderId}|${amount}|${status}`).digest('hex')
}
