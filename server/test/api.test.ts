import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import { createApp } from '../src/app.ts'
import { dropDatabase } from '../src/db.ts'
import { md5, setPayFetch } from '../src/pay.ts'

async function boot() {
  const database = `xytest_${randomBytes(4).toString('hex')}`
  const app = await createApp({ database, createDatabase: true })
  const call = async (method: string, pathname: string, body?: unknown, token?: string) => {
    const response = await app.handle(new Request(`http://localhost${pathname}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }))
    const type = response.headers.get('content-type') || ''
    const data = type.includes('text/plain')
      ? { text: await response.text() }
      : await response.json() as Record<string, any>
    return { status: response.status, data }
  }
  return {
    call,
    async close() {
      await app.db.close()
      await dropDatabase(database)
    },
  }
}

test('register, login, and stop at the free daily limit', async () => {
  const { call, close } = await boot()
  try {
  const email = 'a@example.com'
  assert.equal((await call('POST', '/api/client/auth/register', { email, password: 'secret12' })).status, 200)
  const login = await call('POST', '/api/client/auth/login', { email, password: 'secret12', deviceId: 'pc-1', deviceName: 'home' })
  assert.equal(login.status, 200)
  assert.equal(login.data.membership.plan.code, 'day')
  assert.equal(login.data.membership.plan.name, '体验会员')
  assert.equal(login.data.membership.plan.deviceLimit, 2)
  const trialLeft = Date.parse(login.data.membership.expireAt) - Date.now()
  assert.ok(trialLeft > 6 * 86400000 && trialLeft < 8 * 86400000)
  const token = login.data.accessToken as string
  for (let i = 0; i < 6; i += 1) assert.equal((await call('POST', '/api/client/usage', {}, token)).status, 200)
  const me = await call('GET', '/api/client/me', undefined, token)
  assert.equal(me.data.todayRemaining, null)
  assert.deepEqual(me.data.plan.features, ['全部功能'])
  } finally { await close() }
})

async function enableXorpay(call: Awaited<ReturnType<typeof boot>>['call']) {
  const admin = await call('POST', '/api/admin/auth/login', { username: 'admin', password: 'Admin@123456' })
  await call('PUT', '/api/admin/settings/payment', {
    xorpay: { enabled: true, aid: 'aid-1', appSecret: 'xor-secret' },
    wechat: { enabled: true, provider: 'xorpay', title: '微信支付' },
    alipay: { enabled: true, provider: 'xorpay', title: '支付宝' },
  }, admin.data.accessToken)
  setPayFetch(async () => new Response(JSON.stringify({ status: 'ok', aoid: 'AO1', info: { qr: 'weixin://pay/test' } })))
}

test('wechat pay activates the plan and a bad signature is rejected', async () => {
  const { call, close } = await boot()
  try {
  assert.deepEqual((await call('GET', '/api/client/payments/methods')).data.methods, [])
  await enableXorpay(call)
  const opened = await call('GET', '/api/client/payments/methods')
  assert.equal(opened.data.methods.some((item: { channel: string }) => item.channel === 'wechat'), true)
  await call('POST', '/api/client/auth/register', { email: 'b@example.com', password: 'secret12' })
  const login = await call('POST', '/api/client/auth/login', { email: 'b@example.com', password: 'secret12', deviceId: 'pc-1' })
  const token = login.data.accessToken as string
  const order = await call('POST', '/api/client/orders', { plan: 'month', channel: 'wechat' }, token)
  assert.equal(order.data.amountCent, 900)
  assert.equal(order.data.qrContent, 'weixin://pay/test')
  const again = await call('POST', '/api/client/orders', { plan: 'month', channel: 'wechat' }, token)
  assert.equal(again.data.id, order.data.id)
  const bad = await call('POST', '/api/pay/notify/xorpay', { aoid: 'AO1', order_id: order.data.id, pay_price: '9.00', pay_time: '2026-12-17 10:00:00', sign: 'nope' })
  assert.equal(bad.status, 400)
  const sign = md5(`AO1${order.data.id}9.002026-12-17 10:00:00xor-secret`)
  const paid = await call('POST', '/api/pay/notify/xorpay', { aoid: 'AO1', order_id: order.data.id, pay_price: '9.00', pay_time: '2026-12-17 10:00:00', sign })
  assert.equal(paid.data.text, 'ok')
  const me = await call('GET', '/api/client/me', undefined, token)
  assert.equal(me.data.plan.code, 'month')
  const seen = await call('GET', `/api/client/orders/${order.data.id}`, undefined, token)
  assert.equal(seen.data.status, 'paid')
  } finally { await close() }
})

test('vmq callback marks the order paid', async () => {
  const { call, close } = await boot()
  try {
  const admin = await call('POST', '/api/admin/auth/login', { username: 'admin', password: 'Admin@123456' })
  await call('PUT', '/api/admin/settings/payment', {
    vmq: { enabled: true, apiBase: 'https://pay.example.com', secret: 'vmq-secret' },
    alipay: { enabled: true, provider: 'vmq', title: '支付宝' },
  }, admin.data.accessToken)
  setPayFetch(async () => new Response(JSON.stringify({ code: 1, data: { payUrl: 'https://qr.example/1', orderId: 'V1' } })))
  await call('POST', '/api/client/auth/register', { email: 'v@example.com', password: 'secret12' })
  const login = await call('POST', '/api/client/auth/login', { email: 'v@example.com', password: 'secret12', deviceId: 'pc-v' })
  const token = login.data.accessToken as string
  const order = await call('POST', '/api/client/orders', { plan: 'month', channel: 'alipay' }, token)
  assert.equal(order.data.qrContent, 'https://qr.example/1')
  const price = '9.00'
  const sign = md5(`${order.data.id}月度会员2${price}${price}vmq-secret`)
  const paid = await call('GET', `/api/pay/notify/vmq?payId=${order.data.id}&param=${encodeURIComponent('月度会员')}&type=2&price=${price}&reallyPrice=${price}&sign=${sign}`)
  assert.equal(paid.data.text, 'success')
  assert.equal((await call('GET', '/api/client/me', undefined, token)).data.plan.code, 'month')
  } finally { await close() }
})

test('buying any plan stacks its days and keeps the higher plan name', async () => {
  const { call, close } = await boot()
  try {
  await enableXorpay(call)
  await call('POST', '/api/client/auth/register', { email: 'c@example.com', password: 'secret12' })
  const login = await call('POST', '/api/client/auth/login', { email: 'c@example.com', password: 'secret12', deviceId: 'pc-1' })
  const token = login.data.accessToken as string
  const admin = await call('POST', '/api/admin/auth/login', { username: 'admin', password: 'Admin@123456' })
  const users = await call('GET', '/api/admin/users?keyword=c@example.com', undefined, admin.data.accessToken)
  const userId = users.data.items[0].id as string
  await call('POST', '/api/admin/memberships/grant', { userId, plan: 'month', note: 'gift' }, admin.data.accessToken)
  const upgrade = await call('POST', '/api/client/orders', { plan: 'year', channel: 'alipay' }, token)
  assert.equal(upgrade.data.amountCent, 9900)
  await call('POST', '/api/admin/plans', {
    code: 'mini', name: '迷你', vipLevel: 0, durationDays: 30, priceCent: 900,
    deviceLimit: 1, dailyTasks: 10, concurrency: 1, allowPlaylist: false, allowTopQuality: false,
  }, admin.data.accessToken)
  const down = await call('POST', '/api/client/orders', { plan: 'mini', channel: 'wechat' }, token)
  assert.equal(down.status, 200)
  assert.equal(down.data.amountCent, 900)
  await call('POST', '/api/admin/memberships/grant', { userId, plan: 'mini', note: 'stack' }, admin.data.accessToken)
  const stacked = await call('GET', '/api/client/me', undefined, token)
  assert.equal(stacked.data.plan.code, 'month')
  const stackedLeft = Date.parse(stacked.data.expireAt) - Date.now()
  assert.ok(stackedLeft > 50 * 86400000 && stackedLeft < 70 * 86400000)
  const created = await call('POST', '/api/admin/plans', {
    code: 'plus', name: '年卡', vipLevel: 2, durationDays: 365, priceCent: 19900, deviceLimit: 3, features: ['全部功能'], isLifetime: false, status: 'active',
  }, admin.data.accessToken)
  assert.equal(created.status, 200)
  assert.equal((await call('PUT', '/api/admin/plans/plus', { name: '年卡 Plus', vipLevel: 2, durationDays: 365, priceCent: 18900, deviceLimit: 3, features: ['全部功能'], status: 'active' }, admin.data.accessToken)).status, 200)
  assert.equal((await call('DELETE', '/api/admin/plans/plus', undefined, admin.data.accessToken)).status, 200)
  assert.equal((await call('DELETE', '/api/admin/plans/free', undefined, admin.data.accessToken)).status, 400)
  } finally { await close() }
})

test('disabled user cannot log in and device limit is enforced', async () => {
  const { call, close } = await boot()
  try {
  await call('POST', '/api/client/auth/register', { email: 'd@example.com', password: 'secret12' })
  const admin = await call('POST', '/api/admin/auth/login', { username: 'admin', password: 'Admin@123456' })
  const users = await call('GET', '/api/admin/users?keyword=d@example.com', undefined, admin.data.accessToken)
  const userId = users.data.items[0].id as string
  await call('POST', `/api/admin/users/${userId}/status`, { status: 'disabled' }, admin.data.accessToken)
  assert.equal((await call('POST', '/api/client/auth/login', { email: 'd@example.com', password: 'secret12', deviceId: 'pc-1' })).status, 403)
  await call('POST', `/api/admin/users/${userId}/status`, { status: 'active' }, admin.data.accessToken)
  assert.equal((await call('POST', '/api/client/auth/login', { email: 'd@example.com', password: 'secret12', deviceId: 'pc-1' })).status, 200)
  assert.equal((await call('POST', '/api/client/auth/login', { email: 'd@example.com', password: 'secret12', deviceId: 'pc-2' })).status, 200)
  const third = await call('POST', '/api/client/auth/login', { email: 'd@example.com', password: 'secret12', deviceId: 'pc-3' })
  assert.equal(third.status, 403)
  } finally { await close() }
})

test('admin manages a user devices like the membership console', async () => {
  const { call, close } = await boot()
  try {
  await call('POST', '/api/client/auth/register', { email: 'dev@example.com', password: 'secret12' })
  await call('POST', '/api/client/auth/login', { email: 'dev@example.com', password: 'secret12', deviceId: 'pc-1', deviceName: 'home' })
  const admin = await call('POST', '/api/admin/auth/login', { username: 'admin', password: 'Admin@123456' })
  const token = admin.data.accessToken as string
  const users = await call('GET', '/api/admin/users?keyword=dev@example.com', undefined, token)
  const userId = users.data.items[0].id as string
  const listed = await call('GET', `/api/admin/users/${userId}/devices`, undefined, token)
  assert.equal(listed.data.used, 1)
  assert.equal(listed.data.deviceLimit, 2)
  assert.equal((await call('POST', `/api/admin/users/${userId}/devices`, { deviceId: 'pc-2', name: 'office' }, token)).status, 200)
  assert.equal((await call('POST', `/api/admin/users/${userId}/devices`, { deviceId: 'pc-3', name: 'spare' }, token)).status, 400)
  const added = await call('POST', `/api/admin/users/${userId}/devices`, { deviceId: 'pc-3', name: 'spare', force: true }, token)
  assert.equal(added.status, 200)
  assert.equal(added.data.used, 3)
  const renamed = await call('PATCH', `/api/admin/users/${userId}/devices/pc-2`, { name: '办公室' }, token)
  assert.equal(renamed.data.devices.find((item: { deviceId: string }) => item.deviceId === 'pc-2').name, '办公室')
  assert.equal((await call('DELETE', `/api/admin/users/${userId}/devices/pc-2`, undefined, token)).status, 200)
  assert.equal((await call('GET', `/api/admin/users/${userId}/devices`, undefined, token)).data.used, 2)
  const session = await call('POST', '/api/client/auth/login', { email: 'dev@example.com', password: 'secret12', deviceId: 'pc-1' })
  assert.equal((await call('GET', '/api/client/me', undefined, session.data.accessToken)).status, 200)
  await call('DELETE', `/api/admin/users/${userId}/devices/pc-1`, undefined, token)
  assert.equal((await call('GET', '/api/client/me', undefined, session.data.accessToken)).status, 401)
  } finally { await close() }
})

test('public config, release, password mail, and unsafe ffmpeg url', async () => {
  const { call, close } = await boot()
  try {
  const config = await call('GET', '/api/client/config')
  assert.equal(config.data.ffmpeg.version, '6.1.1')
  assert.match(config.data.ffmpeg.ffmpegUrl, /^https:\/\//)
  const release = await call('GET', '/api/client/release')
  assert.equal(release.data.latestVersion, '0.1.0')
  const admin = await call('POST', '/api/admin/auth/login', { username: 'admin', password: 'Admin@123456' })
  const token = admin.data.accessToken as string
  const bad = await call('PUT', '/api/admin/settings/config', { ffmpeg: { ffmpegUrl: 'http://example.com/a.gz', ffprobeUrl: 'https://cdn.npmmirror.com/a.gz' } }, token)
  assert.equal(bad.status, 400)
  await call('PUT', '/api/admin/settings/mail', { enabled: true, host: 'memory', port: 465, from: 'a@b.c', user: '', pass: '', auth: false, sslEnable: false }, token)
  await call('POST', '/api/client/auth/send-code', { email: 'e@example.com' })
  const box = await call('GET', '/api/admin/settings/mail/outbox', undefined, token)
  const code = box.data[0].text as string
  assert.equal((await call('POST', '/api/client/auth/register', { email: 'e@example.com', password: 'secret12', code })).status, 200)
  await call('POST', '/api/client/auth/forgot', { email: 'e@example.com' })
  const reset = (await call('GET', '/api/admin/settings/mail/outbox', undefined, token)).data.at(-1).text as string
  assert.equal((await call('POST', '/api/client/auth/reset', { token: reset, password: 'newpass12' })).status, 200)
  const dash = await call('GET', '/api/admin/dashboard', undefined, token)
  assert.ok(dash.data.users >= 1)
  const logs = await call('GET', '/api/admin/audit', undefined, token)
  assert.ok(logs.data.length > 0)
  } finally { await close() }
})

test('serves account h5 pages and public site flags', async () => {
  const database = `xytest_${randomBytes(4).toString('hex')}`
  const app = await createApp({ database, createDatabase: true })
  const close = async () => {
    await app.db.close()
    await dropDatabase(database)
  }
  try {
  const page = await app.handle(new Request('http://localhost/h5/login.html'))
  assert.equal(page.status, 200)
  assert.match(page.headers.get('content-type') || '', /text\/html/)
  assert.match(await page.text(), /登录/)
  const short = await app.handle(new Request('http://localhost/h5/login'))
  assert.equal(short.status, 200)
  const root = await app.handle(new Request('http://localhost/'))
  assert.equal(root.status, 302)
  assert.equal(root.headers.get('location'), '/admin/')
  const account = await app.handle(new Request('http://localhost/h5/account.html'))
  assert.match(await account.text(), /购买/)
  const css = await app.handle(new Request('http://localhost/h5/css/app.css'))
  assert.equal(css.status, 200)
  const blocked = await app.handle(new Request('http://localhost/h5/../src/app.ts'))
  assert.equal(blocked.status, 404)
  const site = await app.handle(new Request('http://localhost/api/client/site'))
  const data = await site.json() as { mailEnabled: boolean, passwordPolicy: { minLength: number }, siteName: string }
  assert.equal(data.mailEnabled, false)
  assert.equal(data.siteName, '小易全能视频下载器')
  assert.equal(typeof data.passwordPolicy.minLength, 'number')
  } finally { await close() }
})
