import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { DatabaseSync } from 'node:sqlite'
import { hashPassword, readToken, signToken, verifyPassword } from './crypto.ts'
import { createVmq, createXorpay, queryVmq, queryXorpay, verifyVmq, verifyXorpay } from './pay.ts'
import { openDb, saveSetting, setting } from './db.ts'

const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public')
const adminDir = path.join(publicDir, 'admin')

function contentType(file: string): string {
  const types: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
    '.json': 'application/json; charset=utf-8',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.map': 'application/json; charset=utf-8',
  }
  return types[path.extname(file)] || 'application/octet-stream'
}

function safeFile(root: string, rel: string): string | null {
  if (!rel || rel.split('/').some((part) => part === '..' || part === '')) return null
  const file = path.resolve(root, rel)
  const base = root.endsWith(path.sep) ? root : root + path.sep
  if (file !== root && !file.startsWith(base)) return null
  return file
}

function fileResponse(file: string): Response {
  return new Response(readFileSync(file), { headers: { 'content-type': contentType(file) } })
}

function h5File(urlPath: string): Response | null {
  if (urlPath === '/h5') return new Response(null, { status: 302, headers: { location: '/h5/' } })
  if (!urlPath.startsWith('/h5/')) return null
  let rel = ''
  try { rel = decodeURIComponent(urlPath.slice('/h5/'.length)) } catch { return new Response('bad path', { status: 400 }) }
  if (!rel) return new Response('not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } })
  const root = path.join(publicDir, 'h5')
  const file = existingFile(root, rel) || existingFile(root, `${rel}.html`)
  if (!file) return new Response('not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } })
  return fileResponse(file)
}

function existingFile(root: string, rel: string): string | null {
  const file = safeFile(root, rel)
  if (!file || !existsSync(file) || !statSync(file).isFile()) return null
  return file
}

function adminFile(urlPath: string): Response | null {
  if (urlPath === '/' || urlPath === '/admin') return new Response(null, { status: 302, headers: { location: '/admin/' } })
  if (!urlPath.startsWith('/admin/')) return null
  const index = path.join(adminDir, 'index.html')
  if (!existsSync(index)) return new Response('管理后台还没有构建', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } })
  let rel = ''
  try { rel = decodeURIComponent(urlPath.slice('/admin/'.length)) } catch { return new Response('bad path', { status: 400 }) }
  if (!rel) rel = 'index.html'
  const file = safeFile(adminDir, rel)
  if (file && existsSync(file) && statSync(file).isFile()) return fileResponse(file)
  return fileResponse(index)
}

const USER_SECRET = 'xiaoyi-user'
const ADMIN_SECRET = 'xiaoyi-admin'
const DAY = 86400000

type Plan = {
  code: string
  name: string
  vip_level: number
  duration_days: number
  price_cent: number
  device_limit: number
  daily_tasks: number
  concurrency: number
  allow_playlist: number
  allow_top_quality: number
  is_lifetime: number
  status: string
  features_json?: string | null
}

type User = {
  id: string
  email: string
  password_hash: string
  status: string
  token_version: number
  created_at: string
}

export type MailMessage = { to: string, subject: string, text: string }

export async function createApp(options?: { database?: string, createDatabase?: boolean }) {
  const db = await openDb(options)
  const outbox: MailMessage[] = []

  async function audit(admin: string, action: string, target = '') {
    await db.prepare('INSERT INTO audit_logs (admin, action, target, created_at) VALUES (?, ?, ?, ?)').run(admin, action, target, new Date().toISOString())
  }

  async function planOf(code: string): Plan | undefined {
    return await db.prepare('SELECT * FROM plans WHERE code = ?').get(code) as Plan | undefined
  }

  async function membershipOf(userId: string) {
    const row = await db.prepare('SELECT * FROM memberships WHERE user_id = ?').get(userId) as {
      user_id: string
      plan_code: string
      expire_at: string | null
      source: string
      note: string | null
    } | undefined
    if (!row) return null
    if (row.expire_at && Date.parse(row.expire_at) <= Date.now()) {
      await db.prepare(`UPDATE memberships SET plan_code = 'free', expire_at = NULL, source = 'expired' WHERE user_id = ?`).run(userId)
      return await db.prepare('SELECT * FROM memberships WHERE user_id = ?').get(userId) as typeof row
    }
    return row
  }

  async function membershipPolicy() {
    const raw = await (setting<{ trialDays?: number, defaultDeviceLimit?: number, offlineGraceHours?: number }>(db, 'membership'))
    return {
      trialDays: Math.max(0, Number(raw.trialDays) || 0),
      defaultDeviceLimit: Math.max(0, Number(raw.defaultDeviceLimit) || 0),
      offlineGraceHours: Math.max(0, Number(raw.offlineGraceHours) || 0),
    }
  }

  async function ensureFree(userId: string) {
    if (!await db.prepare('SELECT user_id FROM memberships WHERE user_id = ?').get(userId)) {
      await db.prepare(`INSERT INTO memberships (user_id, plan_code, expire_at, source, note) VALUES (?, 'free', NULL, 'register', NULL)`).run(userId)
    }
    return await membershipOf(userId)!
  }

  async function grantTrial(userId: string) {
    const policy = await membershipPolicy()
    const plan = await planOf('day')
    if (!plan || policy.trialDays <= 0) return ensureFree(userId)
    const expire = new Date(Date.now() + policy.trialDays * DAY).toISOString()
    await db.prepare(`INSERT INTO memberships (user_id, plan_code, expire_at, source, note) VALUES (?, 'day', ?, 'trial', NULL)`).run(userId, expire)
    return await membershipOf(userId)!
  }

  async function clientDevices(userId: string) {
    const info = await summary(userId)
    const rows = await db.prepare('SELECT * FROM devices WHERE user_id = ? ORDER BY last_seen DESC').all(userId) as Array<{ id: string, name: string | null, platform: string | null, app_version: string | null, last_seen: string | null, created_at: string | null }>
    return {
      deviceLimit: info.plan.deviceLimit,
      used: rows.length,
      devices: rows.map((row) => ({
        id: row.id,
        deviceId: row.id,
        name: row.name || '',
        platform: row.platform || '',
        appVersion: row.app_version || '',
        lastSeenAt: row.last_seen,
        createdAt: row.created_at,
      })),
    }
  }

  async function deviceLimitOf(member: { source: string }, plan: Plan) {
    if (member.source === 'trial') {
      const policy = await membershipPolicy()
      if (policy.defaultDeviceLimit > 0) return policy.defaultDeviceLimit
    }
    return plan.device_limit
  }

  function today() {
    return new Date().toISOString().slice(0, 10)
  }

  async function usedToday(userId: string) {
    const row = await db.prepare('SELECT count FROM usage_daily WHERE user_id = ? AND day = ?').get(userId, today()) as { count: number } | undefined
    return row?.count || 0
  }

  async function summary(userId: string) {
    const member = await ensureFree(userId)
    const plan = await planOf(member.plan_code)!
    const used = await usedToday(userId)
    const devices = await db.prepare('SELECT COUNT(*) AS n FROM devices WHERE user_id = ?').get(userId) as { n: number }
    const user = await db.prepare('SELECT email FROM users WHERE id = ?').get(userId) as { email: string }
    return {
      id: userId,
      email: user.email,
      plan: {
        code: plan.code,
        name: plan.name,
        vipLevel: plan.vip_level,
        dailyTasks: -1,
        concurrency: 5,
        allowPlaylist: true,
        allowTopQuality: true,
        deviceLimit: await deviceLimitOf(member, plan),
        priceCent: plan.price_cent,
        durationDays: plan.is_lifetime ? 0 : plan.duration_days,
        features: planFeatures(plan),
      },
      expireAt: member.expire_at,
      todayUsed: used,
      todayRemaining: null,
      devices: devices.n,
    }
  }

  async function checkPassword(password: string) {
    const policy = await (setting<{ minLength: number, requireLetter: boolean, requireNumber: boolean }>(db, 'password_policy'))
    if (password.length < policy.minLength) return `密码至少 ${policy.minLength} 位`
    if (policy.requireLetter && !/[A-Za-z]/.test(password)) return '密码需包含字母'
    if (policy.requireNumber && !/\d/.test(password)) return '密码需包含数字'
    return null
  }

  function planFeatures(plan: Plan): string[] {
    try {
      const parsed = JSON.parse(plan.features_json || '[]')
      const list = Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : []
      return list.length ? list : ['全部功能']
    } catch {
      return ['全部功能']
    }
  }

  function publicPlan(plan: Plan) {
    return {
      code: plan.code,
      name: plan.name,
      vipLevel: plan.vip_level,
      durationDays: plan.is_lifetime ? 0 : plan.duration_days,
      priceCent: plan.price_cent,
      deviceLimit: plan.device_limit,
      features: planFeatures(plan),
      isLifetime: plan.is_lifetime === 1,
      status: plan.status === 'off' ? 'off' : 'active',
    }
  }

  function displayPlan(current: Plan, bought: Plan, fromScratch: boolean): Plan {
    if (fromScratch) return bought
    if (bought.vip_level !== current.vip_level) return bought.vip_level > current.vip_level ? bought : current
    if (bought.is_lifetime) return bought
    if (current.is_lifetime) return current
    return bought.duration_days > current.duration_days ? bought : current
  }

  async function quote(userId: string, target: Plan) {
    await ensureFree(userId)
    if (target.code === 'free' || target.price_cent <= 0) return { error: '这个套餐不能购买' }
    if (target.status === 'off') return { error: '套餐已下架' }
    return { amount: target.price_cent }
  }

  async function grant(userId: string, code: string, source: string, note: string) {
    const bought = await planOf(code)
    if (!bought) return '套餐不存在'
    const member = await ensureFree(userId)
    const current = await planOf(member.plan_code)!
    const shown = displayPlan(current, bought, current.code === 'free')
    let expire: string | null = null
    if (!(shown.is_lifetime || bought.is_lifetime || current.is_lifetime)) {
      const base = member.expire_at && Date.parse(member.expire_at) > Date.now() ? Date.parse(member.expire_at) : Date.now()
      expire = new Date(base + bought.duration_days * DAY).toISOString()
    }
    await db.prepare('UPDATE memberships SET plan_code = ?, expire_at = ?, source = ?, note = ? WHERE user_id = ?').run(shown.code, expire, source, note, userId)
    return null
  }

  function remainSeconds(expireAt: string | null | undefined): number {
    if (!expireAt) return 0
    const left = Date.parse(expireAt) - Date.now()
    if (Number.isNaN(left)) return 0
    return Math.max(0, Math.floor(left / 1000))
  }

  async function closeStale() {
    await db.prepare(`UPDATE orders SET status = 'expired' WHERE status = 'pending' AND expire_at IS NOT NULL AND expire_at <= ?`).run(new Date().toISOString())
  }

  async function syncOrder(order: { id: string, status: string, channel: string, provider_no: string | null }) {
    if (order.status !== 'pending') return
    const payment = await paymentConfig()
    const route = payment[order.channel as 'wechat' | 'alipay']
    if (!route?.enabled) return
    try {
      const result = route.provider === 'vmq'
        ? await queryVmq({ apiBase: payment.vmq.apiBase, channelOrderId: order.provider_no || '' })
        : await queryXorpay({ aid: payment.xorpay.aid, appSecret: payment.xorpay.appSecret, orderId: order.id, channelOrderId: order.provider_no || '' })
      if (result === 'paid') await applyPaid(order.id, order.provider_no || '')
      if (result === 'expired') await db.prepare(`UPDATE orders SET status = 'expired' WHERE id = ? AND status = 'pending'`).run(order.id)
    } catch {
      // 渠道暂时查不到时继续等下一次轮询
    }
  }

  async function presentOrder(order: { id: string, status: string, amount_cent: number, expire_at: string | null, qr: string | null, channel: string, provider_no: string | null, paid_at: string | null }) {
    if (order.status === 'pending' && order.expire_at && Date.parse(order.expire_at) <= Date.now()) {
      await db.prepare(`UPDATE orders SET status = 'expired' WHERE id = ? AND status = 'pending'`).run(order.id)
      order = { ...order, status: 'expired' }
    }
    if (order.status === 'pending') await syncOrder(order)
    const fresh = await db.prepare('SELECT id, status, amount_cent, expire_at, qr, channel, provider_no, paid_at FROM orders WHERE id = ?').get(order.id) as typeof order
    return {
      id: fresh.id,
      status: fresh.status,
      amountCent: fresh.amount_cent,
      channel: fresh.channel,
      code: fresh.qr || '',
      qrContent: fresh.qr || '',
      paidAt: fresh.paid_at,
      remainSeconds: remainSeconds(fresh.expire_at),
    }
  }

  async function applyPaid(orderId: string, providerNo: string) {
    const order = await db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as {
      id: string
      user_id: string
      plan_code: string
      amount_cent: number
      status: string
    } | undefined
    if (!order) return '订单不存在'
    if (order.status === 'paid') return null
    if (order.status !== 'pending') return '订单已关闭'
    const err = await grant(order.user_id, order.plan_code, 'pay', order.id)
    if (err) return err
    await db.prepare(`UPDATE orders SET status = 'paid', paid_at = ?, provider_no = ? WHERE id = ?`).run(new Date().toISOString(), providerNo, orderId)
    return null
  }

  async function sendMail(to: string, subject: string, text: string) {
    const mail = await (setting<{ enabled: boolean, host: string }>(db, 'mail'))
    if (!mail.enabled) return false
    outbox.push({ to, subject, text })
    return true
  }

  async function userFrom(header: string | undefined): User | null {
    if (!header?.startsWith('Bearer ')) return null
    const data = readToken(header.slice(7), USER_SECRET)
    if (!data || data.role !== 'user' || typeof data.sub !== 'string') return null
    const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(data.sub) as User | undefined
    if (!user || user.status !== 'active' || user.token_version !== data.tv) return null
    if (typeof data.did === 'string' && !await db.prepare('SELECT id FROM devices WHERE id = ? AND user_id = ?').get(data.did, user.id)) return null
    return user
  }

  async function adminFrom(header: string | undefined) {
    if (!header?.startsWith('Bearer ')) return null
    const data = readToken(header.slice(7), ADMIN_SECRET)
    if (!data || data.role !== 'admin' || typeof data.sub !== 'string') return null
    const admin = await db.prepare('SELECT * FROM admins WHERE id = ?').get(data.sub) as { id: string, username: string, token_version: number } | undefined
    if (!admin || admin.token_version !== data.tv) return null
    return admin
  }

  async function paymentConfig() {
    const raw = await (setting<Record<string, any>>(db, 'payment'))
    return {
      notifyBaseUrl: String(raw.notifyBaseUrl || 'http://127.0.0.1:3780'),
      orderExpireMinutes: Math.min(120, Math.max(1, Number(raw.orderExpireMinutes || 5))),
      xorpay: { enabled: false, aid: '', appSecret: '', ...raw.xorpay },
      vmq: { enabled: false, apiBase: '', secret: '', ...raw.vmq },
      wechat: { enabled: false, provider: 'xorpay', title: '微信支付', ...raw.wechat },
      alipay: { enabled: false, provider: 'xorpay', title: '支付宝', ...raw.alipay },
    }
  }

  async function payMethods() {
    const payment = await paymentConfig()
    const ready = (provider: string) => provider === 'vmq'
      ? Boolean(payment.vmq.enabled && payment.vmq.apiBase && payment.vmq.secret)
      : Boolean(payment.xorpay.enabled && payment.xorpay.aid && payment.xorpay.appSecret)
    return (['wechat', 'alipay'] as const).flatMap((channel) => {
      const item = payment[channel]
      if (!item?.enabled || !ready(item.provider)) return []
      return [{ channel, title: item.title || (channel === 'wechat' ? '微信支付' : '支付宝') }]
    })
  }

  function httpsUrl(value: string) {
    let url: URL
    try { url = new URL(value) } catch { return '地址必须是 https' }
    if (url.protocol !== 'https:') return '地址必须是 https'
    if (url.hostname === 'localhost' || url.hostname.endsWith('.local') || /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(url.hostname)) {
      return '不能使用内网地址'
    }
    return null
  }

  async function handle(req: Request): Promise<Response> {
    const url = new URL(req.url)
    const path = url.pathname
    if (req.method === 'GET') {
      const page = h5File(path) || adminFile(path)
      if (page) return page
    }
    const json = async () => req.json() as Promise<Record<string, unknown>>
    const ok = (body: unknown, status = 200) => Response.json(body, { status })
    const fail = (message: string, status = 400) => Response.json({ error: message }, { status })

    if (req.method === 'GET' && path === '/api/client/config') return ok(await setting(db, 'config'))
    if (req.method === 'GET' && path === '/api/client/site') {
      const site = await (setting<Record<string, unknown>>(db, 'site'))
      const mail = await (setting<{ enabled: boolean }>(db, 'mail'))
      const policy = await (setting<{ minLength: number, requireLetter: boolean, requireNumber: boolean }>(db, 'password_policy'))
      return ok({ ...site, mailEnabled: Boolean(mail.enabled), passwordPolicy: policy })
    }
    if (req.method === 'GET' && path === '/api/client/release') {
      const client = await (setting<Record<string, unknown>>(db, 'client'))
      const custom = String(client.downloadUrl || '').trim()
      const file = String(client.packageFile || '')
      delete client.manifestUrl
      return ok({
        ...client,
        downloadUrl: custom || (file ? `/static/versions/${file}` : ''),
      })
    }
    if (req.method === 'GET' && path === '/api/client/payments/methods') return ok({ methods: await payMethods() })
    if (req.method === 'GET' && path === '/api/client/plans') {
      const rows = await db.prepare(`SELECT * FROM plans WHERE status != 'off' AND code != 'free' ORDER BY vip_level, duration_days`).all() as Plan[]
      return ok(rows.map(publicPlan))
    }

    if (req.method === 'POST' && path === '/api/client/auth/send-code') {
      const body = await json()
      const email = String(body.email || '').trim().toLowerCase()
      const mail = await (setting<{ enabled: boolean }>(db, 'mail'))
      if (!mail.enabled) return fail('邮件未配置')
      const code = String(Math.floor(100000 + Math.random() * 900000))
      await db.prepare('INSERT INTO verify_codes (email, code, expire_at) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET code = excluded.code, expire_at = excluded.expire_at').run(email, code, new Date(Date.now() + 10 * 60 * 1000).toISOString())
      await sendMail(email, '验证码', code)
      return ok({ sent: true })
    }

    if (req.method === 'POST' && path === '/api/client/auth/register') {
      const body = await json()
      const email = String(body.email || '').trim().toLowerCase()
      const password = String(body.password || '')
      if (!email.includes('@')) return fail('请填写邮箱')
      const problem = await checkPassword(password)
      if (problem) return fail(problem)
      const site = await (setting<{ registerEnabled?: boolean, registerWithoutCode?: boolean }>(db, 'site'))
      if (site.registerEnabled === false) return fail('暂未开放注册')
      const mail = await (setting<{ enabled: boolean }>(db, 'mail'))
      if (mail.enabled && !site.registerWithoutCode) {
        const row = await db.prepare('SELECT code, expire_at FROM verify_codes WHERE email = ?').get(email) as { code: string, expire_at: string } | undefined
        if (!row || row.code !== String(body.code || '') || Date.parse(row.expire_at) < Date.now()) return fail('验证码不正确')
      }
      if (await db.prepare('SELECT id FROM users WHERE email = ?').get(email)) return fail('这个邮箱已经注册')
      const id = randomUUID()
      await db.prepare('INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)').run(id, email, hashPassword(password), new Date().toISOString())
      await grantTrial(id)
      return ok({ id, email })
    }

    if (req.method === 'POST' && path === '/api/client/auth/login') {
      const body = await json()
      const email = String(body.email || '').trim().toLowerCase()
      const user = await db.prepare('SELECT * FROM users WHERE email = ?').get(email) as User | undefined
      if (!user || !verifyPassword(String(body.password || ''), user.password_hash)) return fail('邮箱或密码不正确', 401)
      if (user.status !== 'active') return fail('账号已停用', 403)
      const deviceId = String(body.deviceId || '').slice(0, 80)
      if (!deviceId) return fail('缺少设备标识')
      const member = await ensureFree(user.id)
      const plan = await planOf(member.plan_code)!
      const known = await db.prepare('SELECT id FROM devices WHERE id = ? AND user_id = ?').get(deviceId, user.id)
      const count = await db.prepare('SELECT COUNT(*) AS n FROM devices WHERE user_id = ?').get(user.id) as { n: number }
      if (!known && count.n >= await deviceLimitOf(member, plan)) return fail('设备数量已达上限，请先在其他电脑退出', 403)
      const seen = new Date().toISOString()
      await db.prepare(`INSERT INTO devices (id, user_id, name, platform, app_version, last_seen, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET user_id = excluded.user_id, name = excluded.name, platform = excluded.platform, app_version = excluded.app_version, last_seen = excluded.last_seen`).run(
        deviceId, user.id, String(body.deviceName || ''), String(body.platform || ''), String(body.appVersion || ''), seen, seen,
      )
      const accessToken = signToken({ role: 'user', sub: user.id, tv: user.token_version, did: deviceId }, USER_SECRET, 30 * DAY)
      return ok({ accessToken, membership: await summary(user.id) })
    }

    if (req.method === 'POST' && path === '/api/client/auth/forgot') {
      const body = await json()
      const email = String(body.email || '').trim().toLowerCase()
      const mail = await (setting<{ enabled: boolean }>(db, 'mail'))
      if (!mail.enabled) return fail('邮件未配置')
      const user = await db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string } | undefined
      if (user) {
        const token = randomBytes(16).toString('hex')
        await db.prepare('INSERT INTO reset_tokens (token, user_id, expire_at) VALUES (?, ?, ?)').run(token, user.id, new Date(Date.now() + DAY).toISOString())
        await sendMail(email, '重置密码', token)
      }
      return ok({ sent: true })
    }

    if (req.method === 'POST' && path === '/api/client/auth/reset') {
      const body = await json()
      const row = await db.prepare('SELECT user_id, expire_at FROM reset_tokens WHERE token = ?').get(String(body.token || '')) as { user_id: string, expire_at: string } | undefined
      if (!row || Date.parse(row.expire_at) < Date.now()) return fail('重置链接已失效')
      const problem = await checkPassword(String(body.password || ''))
      if (problem) return fail(problem)
      await db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?').run(hashPassword(String(body.password)), row.user_id)
      await db.prepare('DELETE FROM reset_tokens WHERE token = ?').run(String(body.token))
      return ok({ ok: true })
    }

    if (path.startsWith('/api/client/') && path !== '/api/client/config' && path !== '/api/client/release' && path !== '/api/client/plans' && path !== '/api/client/site') {
      const user = await userFrom(req.headers.get('authorization') || undefined)
      if (!user && !path.startsWith('/api/client/auth/')) return fail('请先登录', 401)
      if (user && req.method === 'GET' && path === '/api/client/me') return ok(await summary(user.id))
      if (user && req.method === 'GET' && path === '/api/client/devices') return ok(await clientDevices(user.id))
      if (user && req.method === 'DELETE' && path.startsWith('/api/client/devices/')) {
        const id = decodeURIComponent(path.slice('/api/client/devices/'.length))
        const row = await db.prepare('SELECT id FROM devices WHERE id = ? AND user_id = ?').get(id, user.id)
        if (!row) return fail('设备不存在', 404)
        await db.prepare('DELETE FROM devices WHERE id = ? AND user_id = ?').run(id, user.id)
        return ok(await clientDevices(user.id))
      }
      if (user && req.method === 'POST' && path === '/api/client/usage') {
        await db.prepare(`INSERT INTO usage_daily (user_id, day, count) VALUES (?, ?, 1)
          ON CONFLICT(user_id, day) DO UPDATE SET count = count + 1`).run(user.id, today())
        return ok(await summary(user.id))
      }
      if (user && req.method === 'POST' && path === '/api/client/orders') {
        const body = await json()
        const target = await planOf(String(body.plan || ''))
        if (!target) return fail('套餐不存在')
        const channel = String(body.channel || '') as 'wechat' | 'alipay'
        const payment = await paymentConfig()
        const route = payment[channel]
        if (!route?.enabled) return fail('这个支付方式未开启')
        const priced = await quote(user.id, target)
        if (priced.error) return fail(priced.error)
        await closeStale()
        const minutes = payment.orderExpireMinutes
        const pending = await db.prepare(`SELECT id, amount_cent, qr, expire_at, status, channel, provider_no, paid_at FROM orders WHERE user_id = ? AND plan_code = ? AND channel = ? AND status = 'pending'`).get(user.id, target.code, channel) as { id: string, amount_cent: number, qr: string | null, expire_at: string | null, status: string, channel: string, provider_no: string | null, paid_at: string | null } | undefined
        const pendingLeft = pending?.expire_at ? Date.parse(pending.expire_at) - Date.now() : 0
        const existing = pending && pending.amount_cent === priced.amount && pendingLeft > 0 ? pending : undefined
        if (pending && !existing) await db.prepare(`UPDATE orders SET status = 'expired' WHERE id = ? AND status = 'pending'`).run(pending.id)
        const id = existing?.id || randomUUID()
        const amount = priced.amount!
        const expireAt = existing?.expire_at || new Date(Date.now() + minutes * 60 * 1000).toISOString()
        if (!existing) {
          await db.prepare('INSERT INTO orders (id, user_id, plan_code, amount_cent, channel, status, created_at, expire_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, user.id, target.code, amount, channel, 'pending', new Date().toISOString(), expireAt)
        }
        let qr = existing?.qr || ''
        if (!qr) {
          const notifyBase = payment.notifyBaseUrl.replace(/\/$/, '')
          try {
            const created = route.provider === 'vmq'
              ? await createVmq({
                apiBase: payment.vmq.apiBase,
                secret: payment.vmq.secret,
                title: target.name,
                method: channel,
                amountCent: amount,
                orderId: id,
                notifyUrl: `${notifyBase}/api/pay/notify/vmq`,
              })
              : await createXorpay({
                aid: payment.xorpay.aid,
                appSecret: payment.xorpay.appSecret,
                title: target.name,
                method: channel,
                amountCent: amount,
                orderId: id,
                notifyUrl: `${notifyBase}/api/pay/notify/xorpay`,
                expireSeconds: minutes * 60,
              })
            qr = created.qrContent
            await db.prepare('UPDATE orders SET qr = ?, provider_no = ? WHERE id = ?').run(qr, created.channelOrderId, id)
          } catch (error) {
            return fail(error instanceof Error ? error.message : '下单失败')
          }
        }
        const stored = await db.prepare('SELECT id, status, amount_cent, expire_at, qr, channel, provider_no, paid_at FROM orders WHERE id = ?').get(id) as { id: string, status: string, amount_cent: number, expire_at: string | null, qr: string | null, channel: string, provider_no: string | null, paid_at: string | null }
        return ok({ ...await presentOrder(stored), provider: route.provider, title: route.title })
      }
      if (user && req.method === 'GET' && path.startsWith('/api/client/orders/')) {
        const id = path.slice('/api/client/orders/'.length)
        const order = await db.prepare('SELECT id, status, amount_cent, expire_at, qr, channel, provider_no, paid_at FROM orders WHERE id = ? AND user_id = ?').get(id, user.id) as { id: string, status: string, amount_cent: number, expire_at: string | null, qr: string | null, channel: string, provider_no: string | null, paid_at: string | null } | undefined
        if (!order) return fail('订单不存在', 404)
        return ok(await presentOrder(order))
      }
    }

    if (path === '/api/pay/notify/xorpay' && req.method === 'POST') {
      const body = await json()
      const payment = await paymentConfig()
      const parsed = verifyXorpay(payment.xorpay.appSecret, body)
      if (!parsed) return new Response('fail', { status: 400, headers: { 'content-type': 'text/plain' } })
      const order = await db.prepare('SELECT amount_cent FROM orders WHERE id = ?').get(parsed.orderId) as { amount_cent: number } | undefined
      if (!order || order.amount_cent !== parsed.amountCent) return new Response('fail', { status: 400, headers: { 'content-type': 'text/plain' } })
      const err = await applyPaid(parsed.orderId, parsed.channelOrderId)
      if (err) return new Response('fail', { status: 400, headers: { 'content-type': 'text/plain' } })
      return new Response('ok', { headers: { 'content-type': 'text/plain' } })
    }
    if (path === '/api/pay/notify/vmq' && (req.method === 'GET' || req.method === 'POST')) {
      const body = req.method === 'GET' ? Object.fromEntries(url.searchParams.entries()) : await json()
      const payment = await paymentConfig()
      const parsed = verifyVmq(payment.vmq.secret, body)
      if (!parsed) return new Response('fail', { status: 400, headers: { 'content-type': 'text/plain' } })
      const err = await applyPaid(parsed.orderId, '')
      if (err) return new Response('fail', { status: 400, headers: { 'content-type': 'text/plain' } })
      return new Response('success', { headers: { 'content-type': 'text/plain' } })
    }

    if (path.startsWith('/api/admin')) {
      if (req.method === 'POST' && path === '/api/admin/auth/login') {
        const body = await json()
        const admin = await db.prepare('SELECT * FROM admins WHERE username = ?').get(String(body.username || '')) as { id: string, password_hash: string, token_version: number, username: string } | undefined
        if (!admin || !verifyPassword(String(body.password || ''), admin.password_hash)) return fail('用户名或密码不正确', 401)
        await audit(admin.username, 'login')
        return ok({ accessToken: signToken({ role: 'admin', sub: admin.id, tv: admin.token_version }, ADMIN_SECRET, 12 * 60 * 60 * 1000) })
      }
      const admin = await adminFrom(req.headers.get('authorization') || undefined)
      if (!admin) return fail('请先登录', 401)
      if (req.method === 'GET' && path === '/api/admin/dashboard') {
        const users = await db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }
        const day = today()
        const registered = await db.prepare(`SELECT COUNT(*) AS n FROM users WHERE created_at LIKE ?`).get(`${day}%`) as { n: number }
        const active = await db.prepare(`SELECT COUNT(*) AS n FROM memberships m JOIN plans p ON p.code = m.plan_code WHERE p.code != 'free' AND (m.expire_at IS NULL OR m.expire_at > ?)`).get(new Date().toISOString()) as { n: number }
        const soon = new Date(Date.now() + 7 * DAY).toISOString()
        const expiring = await db.prepare(`SELECT COUNT(*) AS n FROM memberships WHERE expire_at IS NOT NULL AND expire_at > ? AND expire_at < ?`).get(new Date().toISOString(), soon) as { n: number }
        const orders = await db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(amount_cent), 0) AS amount FROM orders WHERE status = 'paid' AND paid_at LIKE ?`).get(`${day}%`) as { n: number, amount: number }
        const client = await (setting<Record<string, string>>(db, 'client'))
        const config = await (setting<{ ffmpeg: { ffmpegUrl: string, ffprobeUrl: string } }>(db, 'config'))
        return ok({
          users: users.n,
          registeredToday: registered.n,
          activeMembers: active.n,
          expiring: expiring.n,
          paidToday: orders.n,
          amountToday: orders.amount,
          latestVersion: client.latestVersion,
          configReady: Boolean(config.ffmpeg.ffmpegUrl && config.ffmpeg.ffprobeUrl),
        })
      }
      if (req.method === 'GET' && path === '/api/admin/users') {
        const page = Number(url.searchParams.get('page') || 1)
        const pageSize = Number(url.searchParams.get('pageSize') || 20)
        const keyword = `%${url.searchParams.get('keyword') || ''}%`
        const total = await db.prepare('SELECT COUNT(*) AS n FROM users WHERE email LIKE ?').get(keyword) as { n: number }
        const items = await db.prepare('SELECT id, email, status, created_at FROM users WHERE email LIKE ? ORDER BY created_at DESC LIMIT ? OFFSET ?').all(keyword, pageSize, (page - 1) * pageSize) as Array<{ id: string, email: string, status: string, created_at: string }>
        return ok({
          total: total.n,
          items: await Promise.all(items.map(async (item) => ({ ...item, membership: await summary(item.id) }))),
        })
      }
      if (req.method === 'POST' && path.startsWith('/api/admin/users/') && path.endsWith('/reset-password')) {
        const id = path.split('/')[4]
        const body = await json()
        const problem = await checkPassword(String(body.password || ''))
        if (problem) return fail(problem)
        await db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?').run(hashPassword(String(body.password)), id)
        await audit(admin.username, 'reset-password', id)
        return ok({ ok: true })
      }
      if (req.method === 'POST' && path.startsWith('/api/admin/users/') && path.endsWith('/status')) {
        const id = path.split('/')[4]
        const body = await json()
        const status = body.status === 'disabled' ? 'disabled' : 'active'
        await db.prepare('UPDATE users SET status = ?, token_version = token_version + 1 WHERE id = ?').run(status, id)
        await audit(admin.username, 'user-status', `${id}:${status}`)
        return ok({ ok: true })
      }
      const deviceItem = path.match(/^\/api\/admin\/users\/([^/]+)\/devices\/(.+)$/)
      const deviceList = path.match(/^\/api\/admin\/users\/([^/]+)\/devices$/)
      if (deviceItem || deviceList) {
        const userId = decodeURIComponent((deviceItem || deviceList)![1])
        if (!await db.prepare('SELECT id FROM users WHERE id = ?').get(userId)) return fail('用户不存在', 404)
        const listDevices = async () => {
          const info = await summary(userId)
          const rows = await db.prepare('SELECT * FROM devices WHERE user_id = ? ORDER BY last_seen DESC').all(userId) as Array<{ id: string, name: string | null, platform: string | null, app_version: string | null, last_seen: string | null, created_at: string | null }>
          return {
            deviceLimit: info.plan.deviceLimit,
            used: rows.length,
            devices: rows.map((row) => ({
              id: row.id,
              deviceId: row.id,
              name: row.name || '',
              platform: row.platform || '',
              appVersion: row.app_version || '',
              lastSeenAt: row.last_seen,
              createdAt: row.created_at,
            })),
          }
        }
        if (deviceList && req.method === 'GET') return ok(await listDevices())
        if (deviceList && req.method === 'POST') {
          const body = await json()
          const deviceId = String(body.deviceId || '').trim().slice(0, 80)
          if (!deviceId) return fail('缺少 deviceId')
          if (await db.prepare('SELECT id FROM devices WHERE id = ?').get(deviceId)) return fail('该设备 ID 已存在')
          const current = await listDevices()
          if (!body.force && current.used >= current.deviceLimit) return fail(`设备数已达上限（${current.deviceLimit} 台），可勾选强制添加或先提高会员设备上限`)
          const now = new Date().toISOString()
          await db.prepare('INSERT INTO devices (id, user_id, name, platform, app_version, last_seen, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(deviceId, userId, String(body.name || '').trim(), '', '', now, now)
          await audit(admin.username, 'add-device', `${userId}:${deviceId}`)
          return ok(await listDevices())
        }
        if (deviceItem && (req.method === 'PATCH' || req.method === 'PUT')) {
          const id = decodeURIComponent(deviceItem[2])
          const row = await db.prepare('SELECT * FROM devices WHERE id = ? AND user_id = ?').get(id, userId) as { id: string, name: string | null } | undefined
          if (!row) return fail('设备不存在', 404)
          const body = await json()
          let nextId = id
          if (body.deviceId !== undefined) {
            nextId = String(body.deviceId).trim().slice(0, 80)
            if (!nextId) return fail('deviceId 不能为空')
            if (nextId !== id && await db.prepare('SELECT id FROM devices WHERE id = ?').get(nextId)) return fail('该设备 ID 已存在')
          }
          const name = body.name !== undefined ? String(body.name || '').trim() : (row.name || '')
          await db.prepare('UPDATE devices SET id = ?, name = ? WHERE id = ? AND user_id = ?').run(nextId, name, id, userId)
          await audit(admin.username, 'update-device', `${userId}:${nextId}`)
          return ok(await listDevices())
        }
        if (deviceItem && req.method === 'DELETE') {
          const id = decodeURIComponent(deviceItem[2])
          const row = await db.prepare('SELECT id FROM devices WHERE id = ? AND user_id = ?').get(id, userId)
          if (!row) return fail('设备不存在', 404)
          await db.prepare('DELETE FROM devices WHERE id = ? AND user_id = ?').run(id, userId)
          await audit(admin.username, 'unbind-device', `${userId}:${id}`)
          return ok({ ok: true })
        }
      }
      if (req.method === 'DELETE' && path.startsWith('/api/admin/devices/')) {
        const id = decodeURIComponent(path.slice('/api/admin/devices/'.length))
        await db.prepare('DELETE FROM devices WHERE id = ?').run(id)
        await audit(admin.username, 'unbind-device', id)
        return ok({ ok: true })
      }
      if (req.method === 'GET' && path === '/api/admin/plans') {
        return ok((await db.prepare(`SELECT * FROM plans WHERE code != 'free' ORDER BY vip_level, duration_days`).all() as Plan[]).map(publicPlan))
      }
      if (req.method === 'POST' && path === '/api/admin/plans') {
        const body = await json()
        const code = String(body.code || '').trim()
        const name = String(body.name || '').trim()
        if (!code || !name) return fail('请填写编码和名称')
        if (await db.prepare('SELECT code FROM plans WHERE code = ?').get(code)) return fail('编码已存在')
        const features = JSON.stringify(Array.isArray(body.features) && body.features.length ? body.features.map(String) : ['全部功能'])
        await db.prepare(`INSERT INTO plans (code, name, vip_level, duration_days, price_cent, device_limit, daily_tasks, concurrency, allow_playlist, allow_top_quality, is_lifetime, status, features_json)
          VALUES (?, ?, ?, ?, ?, ?, -1, 5, 1, 1, ?, ?, ?)`).run(
          code, name, Number(body.vipLevel) || 0, Number(body.durationDays) || 0, Number(body.priceCent) || 0,
          Math.max(1, Number(body.deviceLimit) || 1), body.isLifetime ? 1 : 0, body.status === 'off' ? 'off' : 'active', features,
        )
        await audit(admin.username, 'plan-create', code)
        return ok({ ok: true })
      }
      if (req.method === 'PUT' && path.startsWith('/api/admin/plans/')) {
        const code = decodeURIComponent(path.slice('/api/admin/plans/'.length))
        if (!await db.prepare('SELECT code FROM plans WHERE code = ?').get(code)) return fail('套餐不存在', 404)
        const body = await json()
        const name = String(body.name || '').trim()
        if (!name) return fail('请填写名称')
        const features = JSON.stringify(Array.isArray(body.features) && body.features.length ? body.features.map(String) : ['全部功能'])
        await db.prepare(`UPDATE plans SET name=?, vip_level=?, duration_days=?, price_cent=?, device_limit=?, daily_tasks=-1, concurrency=5, allow_playlist=1, allow_top_quality=1, is_lifetime=?, status=?, features_json=? WHERE code=?`).run(
          name, Number(body.vipLevel) || 0, Number(body.durationDays) || 0, Number(body.priceCent) || 0,
          Math.max(1, Number(body.deviceLimit) || 1), body.isLifetime ? 1 : 0, body.status === 'off' ? 'off' : 'active', features, code,
        )
        await audit(admin.username, 'plan-update', code)
        return ok({ ok: true })
      }
      if (req.method === 'DELETE' && path.startsWith('/api/admin/plans/')) {
        const code = decodeURIComponent(path.slice('/api/admin/plans/'.length))
        if (code === 'free') return fail('免费套餐不能删除')
        const used = await db.prepare('SELECT COUNT(*) AS n FROM memberships WHERE plan_code = ?').get(code) as { n: number }
        if (used.n > 0) return fail('已有用户在使用这个套餐')
        const result = await db.prepare('DELETE FROM plans WHERE code = ?').run(code)
        if (!result.changes) return fail('套餐不存在', 404)
        await audit(admin.username, 'plan-delete', code)
        return ok({ ok: true })
      }
      if (req.method === 'POST' && path === '/api/admin/memberships/grant') {
        const body = await json()
        const err = await grant(String(body.userId), String(body.plan), 'manual', String(body.note || ''))
        if (err) return fail(err)
        await audit(admin.username, 'membership-grant', `${body.userId}:${body.plan}`)
        return ok(await summary(String(body.userId)))
      }
      if (req.method === 'POST' && path === '/api/admin/memberships/cancel') {
        const body = await json()
        await db.prepare(`UPDATE memberships SET plan_code = 'free', expire_at = ?, source = 'cancel', note = ? WHERE user_id = ?`).run(new Date().toISOString(), String(body.note || ''), String(body.userId))
        await audit(admin.username, 'membership-cancel', String(body.userId))
        return ok(await summary(String(body.userId)))
      }
      if (req.method === 'GET' && path === '/api/admin/orders') {
        const keyword = url.searchParams.get('keyword') || ''
        const rows = await db.prepare(`SELECT o.*, u.email FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id LIKE ? OR u.email LIKE ? ORDER BY o.created_at DESC LIMIT 100`).all(`%${keyword}%`, `%${keyword}%`)
        return ok(rows)
      }
      if (req.method === 'GET' && path === '/api/admin/audit') {
        return ok(await db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 200').all())
      }
      if (req.method === 'GET' && path === '/api/admin/settings/mail/outbox') return ok(outbox)
      if (req.method === 'POST' && path === '/api/admin/settings/mail/test') {
        const body = await json()
        const to = String(body.to || '').trim()
        if (!to.includes('@')) return fail('请填写收件人')
        const mail = await (setting<{ enabled: boolean, host: string, from: string }>(db, 'mail'))
        if (!mail.enabled || !mail.host || !mail.from) return fail('邮件未配置')
        if (!await sendMail(to, String(body.title || '测试邮件'), String(body.content || '这是一封系统设置测试邮件。'))) return fail('发送失败')
        return ok({ sent: true })
      }
      const settingKey = path.startsWith('/api/admin/settings/') ? path.slice('/api/admin/settings/'.length) : ''
      const map: Record<string, string> = { site: 'site', mail: 'mail', password_policy: 'password_policy', membership: 'membership', client: 'client', config: 'config', payment: 'payment' }
      if (settingKey && map[settingKey]) {
        if (req.method === 'GET') {
          const value = await (setting<Record<string, unknown>>(db, map[settingKey]))
          if (settingKey === 'payment') {
            const payment = await paymentConfig()
            return ok({
              ...payment,
              xorpay: { ...payment.xorpay, appSecret: payment.xorpay.appSecret ? '******' : '' },
              vmq: { ...payment.vmq, secret: payment.vmq.secret ? '******' : '' },
            })
          }
          if (settingKey === 'mail') return ok({ ...value, pass: value.pass ? '***' : '' })
          return ok(value)
        }
        if (req.method === 'PUT') {
          const body = await json()
          if (settingKey === 'config') {
            const ffmpeg = (body.ffmpeg || {}) as Record<string, string>
            for (const key of ['ffmpegUrl', 'ffprobeUrl']) {
              if (ffmpeg[key]) {
                const problem = httpsUrl(ffmpeg[key])
                if (problem) return fail(problem)
              }
            }
          }
          if (settingKey === 'payment') {
            const prev = await paymentConfig()
            const next = { ...prev, ...body, xorpay: { ...prev.xorpay, ...(body.xorpay as object) }, vmq: { ...prev.vmq, ...(body.vmq as object) }, wechat: { ...prev.wechat, ...(body.wechat as object) }, alipay: { ...prev.alipay, ...(body.alipay as object) } }
            const xor = next.xorpay as { appSecret?: string }
            const vmq = next.vmq as { secret?: string }
            if (!xor.appSecret || xor.appSecret === '******') xor.appSecret = prev.xorpay.appSecret
            if (!vmq.secret || vmq.secret === '******') vmq.secret = prev.vmq.secret
            await saveSetting(db, 'payment', next)
            await audit(admin.username, 'settings-payment')
            return ok({ ok: true })
          }
          if (settingKey === 'mail' && (body.pass === '***' || body.pass === '')) {
            const prev = await (setting<{ pass: string }>(db, 'mail'))
            body.pass = prev.pass
          }
          await saveSetting(db, map[settingKey], body)
          await audit(admin.username, `settings-${settingKey}`)
          return ok({ ok: true })
        }
      }
    }

    return fail('没有这个接口', 404)
  }

  return { handle, db, outbox }
}
