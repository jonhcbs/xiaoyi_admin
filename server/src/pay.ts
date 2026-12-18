import { createHash } from 'node:crypto'

export let payFetch: typeof fetch = globalThis.fetch

export function setPayFetch(next: typeof fetch) {
  payFetch = next
}

export function md5(text: string): string {
  return createHash('md5').update(text, 'utf8').digest('hex')
}

export function yuan(cent: number): string {
  return (cent / 100).toFixed(2)
}

export function toCent(price: string): number {
  return Math.round(Number(price) * 100)
}

export async function createXorpay(input: {
  aid: string
  appSecret: string
  title: string
  method: 'wechat' | 'alipay'
  amountCent: number
  orderId: string
  notifyUrl: string
  expireSeconds: number
}): Promise<{ channelOrderId: string, qrContent: string }> {
  const payType = input.method === 'wechat' ? 'native' : 'alipay'
  const price = yuan(input.amountCent)
  const sign = md5(input.title + payType + price + input.orderId + input.notifyUrl + input.appSecret)
  const body = new URLSearchParams({
    name: input.title,
    pay_type: payType,
    price,
    order_id: input.orderId,
    notify_url: input.notifyUrl,
    sign,
    expire: String(Math.max(60, input.expireSeconds)),
  })
  const res = await payFetch(`https://xorpay.com/api/pay/${input.aid}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
  })
  const raw = await res.json() as Record<string, any>
  if (raw.status !== 'ok' || !raw.info?.qr) {
    if (String(raw.status) === 'invalid_notify_url') throw new Error('支付回调地址无效，需要公网可访问的地址')
    throw new Error(String(raw.status || raw.info || 'XorPay 下单失败'))
  }
  return { channelOrderId: String(raw.aoid || ''), qrContent: String(raw.info.qr) }
}

export async function queryXorpay(input: { aid: string, appSecret: string, orderId: string, channelOrderId: string }): Promise<'paid' | 'pending' | 'expired' | 'unknown'> {
  const res = input.channelOrderId
    ? await payFetch(`https://xorpay.com/api/query/${encodeURIComponent(input.channelOrderId)}`)
    : await payFetch(`https://xorpay.com/api/query2/${encodeURIComponent(input.aid)}?order_id=${encodeURIComponent(input.orderId)}&sign=${md5(input.orderId + input.appSecret)}`)
  const raw = await res.json() as { status?: string }
  if (raw.status === 'success' || raw.status === 'payed') return 'paid'
  if (raw.status === 'expire') return 'expired'
  if (raw.status === 'new') return 'pending'
  return 'unknown'
}

export async function queryVmq(input: { apiBase: string, channelOrderId: string }): Promise<'paid' | 'pending' | 'expired' | 'unknown'> {
  if (!input.channelOrderId) return 'unknown'
  const res = await payFetch(`${input.apiBase.replace(/\/+$/, '')}/checkOrder?orderId=${encodeURIComponent(input.channelOrderId)}`)
  const raw = await res.json() as { code?: number, msg?: string }
  if (Number(raw.code) === 1) return 'paid'
  const msg = String(raw.msg || '')
  if (msg.includes('过期')) return 'expired'
  if (msg.includes('未支付')) return 'pending'
  return 'unknown'
}

export function verifyXorpay(secret: string, payload: Record<string, unknown>): { orderId: string, amountCent: number, channelOrderId: string } | null {
  const aoid = String(payload.aoid ?? '')
  const orderId = String(payload.order_id ?? '')
  const payPrice = String(payload.pay_price ?? '')
  const payTime = String(payload.pay_time ?? '')
  const sign = String(payload.sign ?? '')
  if (!orderId || !sign) return null
  if (md5(aoid + orderId + payPrice + payTime + secret) !== sign.toLowerCase()) return null
  return { orderId, amountCent: toCent(payPrice), channelOrderId: aoid }
}

export async function createVmq(input: {
  apiBase: string
  secret: string
  title: string
  method: 'wechat' | 'alipay'
  amountCent: number
  orderId: string
  notifyUrl: string
}): Promise<{ channelOrderId: string, qrContent: string }> {
  const type = input.method === 'wechat' ? '1' : '2'
  const price = yuan(input.amountCent)
  const param = input.title.slice(0, 64)
  const sign = md5(input.orderId + param + type + price + input.secret)
  const qs = new URLSearchParams({
    payId: input.orderId,
    type,
    price,
    param,
    sign,
    isHtml: '0',
    notifyUrl: input.notifyUrl,
  })
  const res = await payFetch(`${input.apiBase.replace(/\/+$/, '')}/createOrder?${qs}`)
  const raw = await res.json() as Record<string, any>
  if (Number(raw.code) !== 1 || !raw.data?.payUrl) throw new Error(String(raw.msg || 'V免签下单失败'))
  return { channelOrderId: String(raw.data.orderId || ''), qrContent: String(raw.data.payUrl) }
}

export function verifyVmq(secret: string, payload: Record<string, unknown>): { orderId: string, amountCent: number } | null {
  const payId = String(payload.payId ?? '')
  const param = String(payload.param ?? '')
  const type = String(payload.type ?? '')
  const price = String(payload.price ?? '')
  const reallyPrice = String(payload.reallyPrice ?? '')
  const sign = String(payload.sign ?? '')
  if (!payId || !sign) return null
  if (md5(payId + param + type + price + reallyPrice + secret) !== sign.toLowerCase()) return null
  return { orderId: payId, amountCent: toCent(reallyPrice || price) }
}
