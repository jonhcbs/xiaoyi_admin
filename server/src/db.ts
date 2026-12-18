import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql, { type Pool, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise'
import { hashPassword } from './crypto.ts'

const FFMPEG_URL = 'https://cdn.npmmirror.com/binaries/ffmpeg-static/b6.1.1/ffmpeg-win32-x64.gz'
const FFPROBE_URL = 'https://cdn.npmmirror.com/binaries/ffmpeg-static/b6.1.1/ffprobe-win32-x64.gz'

export type DbOptions = {
  host?: string
  port?: number
  user?: string
  password?: string
  database?: string
  createDatabase?: boolean
}

export type Db = {
  prepare(sql: string): {
    get(...params: unknown[]): Promise<any>
    all(...params: unknown[]): Promise<any[]>
    run(...params: unknown[]): Promise<{ changes: number }>
  }
  exec(sql: string): Promise<void>
  close(): Promise<void>
}

type MysqlConfig = Required<Pick<DbOptions, 'host' | 'port' | 'user' | 'password' | 'database'>>

export function mysqlConfig(options: DbOptions = {}): MysqlConfig {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'config.json')
  const saved = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).mysql || {} : {}
  return {
    host: options.host || process.env.MYSQL_HOST || saved.host || '127.0.0.1',
    port: Number(options.port || process.env.MYSQL_PORT || saved.port || 3306),
    user: options.user || process.env.MYSQL_USER || saved.user || 'root',
    password: options.password ?? process.env.MYSQL_PASSWORD ?? saved.password ?? '',
    database: options.database || process.env.MYSQL_DATABASE || saved.database || 'xiaoyi',
  }
}

function assertName(name: string): string {
  if (!/^[A-Za-z0-9_.-]+$/.test(name)) throw new Error('数据库名无效')
  return name
}

function mysqlSql(sql: string): string {
  return sql
    .replaceAll('INSERT INTO settings (key, value)', 'INSERT INTO settings (setting_key, value)')
    .replaceAll('SELECT value FROM settings WHERE key = ?', 'SELECT value FROM settings WHERE setting_key = ?')
    .replaceAll('ON CONFLICT(key) DO NOTHING', 'ON DUPLICATE KEY UPDATE setting_key = setting_key')
    .replaceAll('ON CONFLICT(key) DO UPDATE SET value = excluded.value', 'ON DUPLICATE KEY UPDATE value = VALUES(value)')
    .replaceAll('ON CONFLICT(email) DO UPDATE SET code = excluded.code, expire_at = excluded.expire_at', 'ON DUPLICATE KEY UPDATE code = VALUES(code), expire_at = VALUES(expire_at)')
    .replaceAll('ON CONFLICT(id) DO UPDATE SET user_id = excluded.user_id, name = excluded.name, platform = excluded.platform, app_version = excluded.app_version, last_seen = excluded.last_seen', 'ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), name = VALUES(name), platform = VALUES(platform), app_version = VALUES(app_version), last_seen = VALUES(last_seen)')
    .replaceAll('ON CONFLICT(user_id, day) DO UPDATE SET count = count + 1', 'ON DUPLICATE KEY UPDATE used = used + 1')
    .replaceAll('(user_id, day, count)', '(user_id, day, used)')
    .replaceAll('SELECT count FROM usage_daily', 'SELECT used AS count FROM usage_daily')
    .replaceAll('COALESCE(SUM(amount_cent), 0)', 'CAST(COALESCE(SUM(amount_cent), 0) AS SIGNED)')
}

function rowsOf(result: unknown): RowDataPacket[] {
  return Array.isArray(result) ? result as RowDataPacket[] : []
}

export async function openDb(options: DbOptions = {}): Promise<Db> {
  const config = mysqlConfig(options)
  const database = assertName(config.database)
  if (options.createDatabase) {
    const server = await mysql.createConnection({ host: config.host, port: config.port, user: config.user, password: config.password })
    await server.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`)
    await server.end()
  }
  const pool = mysql.createPool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database,
    waitForConnections: true,
    connectionLimit: 10,
    charset: 'utf8mb4',
  })
  const db = bind(pool)
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(64) PRIMARY KEY,
      email VARCHAR(191) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      token_version INT NOT NULL DEFAULT 1,
      created_at VARCHAR(40) NOT NULL,
      UNIQUE KEY users_email (email)
    );
    CREATE TABLE IF NOT EXISTS admins (
      id VARCHAR(64) PRIMARY KEY,
      username VARCHAR(64) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      token_version INT NOT NULL DEFAULT 1,
      UNIQUE KEY admins_username (username)
    );
    CREATE TABLE IF NOT EXISTS devices (
      id VARCHAR(80) PRIMARY KEY,
      user_id VARCHAR(64) NOT NULL,
      name VARCHAR(255) NULL,
      platform VARCHAR(64) NULL,
      app_version VARCHAR(64) NULL,
      last_seen VARCHAR(40) NULL,
      created_at VARCHAR(40) NULL
    );
    CREATE TABLE IF NOT EXISTS plans (
      code VARCHAR(64) PRIMARY KEY,
      name VARCHAR(128) NOT NULL,
      vip_level INT NOT NULL,
      duration_days INT NOT NULL,
      price_cent INT NOT NULL,
      device_limit INT NOT NULL,
      daily_tasks INT NOT NULL,
      concurrency INT NOT NULL,
      allow_playlist INT NOT NULL,
      allow_top_quality INT NOT NULL,
      is_lifetime INT NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'on',
      features_json TEXT NULL
    );
    CREATE TABLE IF NOT EXISTS memberships (
      user_id VARCHAR(64) PRIMARY KEY,
      plan_code VARCHAR(64) NOT NULL,
      expire_at VARCHAR(40) NULL,
      source VARCHAR(32) NOT NULL,
      note TEXT NULL
    );
    CREATE TABLE IF NOT EXISTS orders (
      id VARCHAR(64) PRIMARY KEY,
      user_id VARCHAR(64) NOT NULL,
      plan_code VARCHAR(64) NOT NULL,
      amount_cent INT NOT NULL,
      channel VARCHAR(32) NOT NULL,
      status VARCHAR(32) NOT NULL,
      provider_no VARCHAR(128) NULL,
      qr TEXT NULL,
      created_at VARCHAR(40) NOT NULL,
      expire_at VARCHAR(40) NULL,
      paid_at VARCHAR(40) NULL
    );
    CREATE TABLE IF NOT EXISTS usage_daily (
      user_id VARCHAR(64) NOT NULL,
      day VARCHAR(10) NOT NULL,
      used INT NOT NULL,
      PRIMARY KEY (user_id, day)
    );
    CREATE TABLE IF NOT EXISTS settings (
      setting_key VARCHAR(64) PRIMARY KEY,
      value MEDIUMTEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id BIGINT PRIMARY KEY AUTO_INCREMENT,
      admin VARCHAR(64) NOT NULL,
      action VARCHAR(64) NOT NULL,
      target VARCHAR(255) NULL,
      created_at VARCHAR(40) NOT NULL
    );
    CREATE TABLE IF NOT EXISTS reset_tokens (
      token VARCHAR(64) PRIMARY KEY,
      user_id VARCHAR(64) NOT NULL,
      expire_at VARCHAR(40) NOT NULL
    );
    CREATE TABLE IF NOT EXISTS verify_codes (
      email VARCHAR(191) PRIMARY KEY,
      code VARCHAR(16) NOT NULL,
      expire_at VARCHAR(40) NOT NULL
    );
  `)
  const expireColumn = await db.prepare(`SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'expire_at'`).all()
  if (!expireColumn.length) await db.exec('ALTER TABLE orders ADD COLUMN expire_at VARCHAR(40) NULL')
  await seed(db)
  return db
}

function bind(pool: Pool): Db {
  const query = async (sql: string, params: unknown[]) => {
    const [result] = await pool.query(mysqlSql(sql), params)
    return result
  }
  return {
    prepare(sql: string) {
      return {
        async get(...params: unknown[]) {
          return rowsOf(await query(sql, params))[0]
        },
        async all(...params: unknown[]) {
          return rowsOf(await query(sql, params))
        },
        async run(...params: unknown[]) {
          const result = await query(sql, params) as ResultSetHeader
          return { changes: result.affectedRows || 0 }
        },
      }
    },
    async exec(sql: string) {
      for (const part of sql.split(';')) {
        const statement = part.trim()
        if (statement) await pool.query(statement)
      }
    },
    async close() {
      await pool.end()
    },
  }
}

async function seed(db: Db): Promise<void> {
  const admin = await db.prepare('SELECT id FROM admins LIMIT 1').get()
  if (!admin) {
    await db.prepare('INSERT INTO admins (id, username, password_hash) VALUES (?, ?, ?)').run(
      'admin',
      'admin',
      hashPassword('Admin@123456'),
    )
  }
  const features = JSON.stringify(['全部功能'])
  const ensure = async (code: string, name: string, vip: number, days: number, price: number, devices: number, lifetime: number) => {
    if (await db.prepare('SELECT code FROM plans WHERE code = ?').get(code)) return
    await db.prepare(`INSERT INTO plans (
      code, name, vip_level, duration_days, price_cent, device_limit, daily_tasks, concurrency,
      allow_playlist, allow_top_quality, is_lifetime, status, features_json
    ) VALUES (?, ?, ?, ?, ?, ?, -1, 5, 1, 1, ?, 'active', ?)`).run(code, name, vip, days, price, devices, lifetime, features)
  }
  await ensure('free', '免费', 0, 36500, 0, 1, 1)
  await ensure('day', '体验会员', 1, 1, 100, 2, 0)
  await ensure('month', '月度会员', 1, 30, 900, 2, 0)
  await ensure('year', '年度会员', 2, 365, 9900, 3, 0)
  await ensure('lifetime', '终身会员', 3, 0, 59900, 5, 1)
  await db.exec(`DELETE FROM plans WHERE code IN ('standard', 'pro') AND code NOT IN (SELECT plan_code FROM (SELECT plan_code FROM memberships) AS used_plans)`)
  await db.prepare(`UPDATE plans SET features_json = ? WHERE features_json IS NULL OR features_json = ''`).run(features)
  const put = (key: string, value: unknown) => db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING').run(key, JSON.stringify(value))
  await put('site', { siteName: '小易全能视频下载器' })
  const siteRow = await db.prepare('SELECT value FROM settings WHERE key = ?').get('site') as { value: string } | undefined
  if (siteRow) {
    const site = JSON.parse(siteRow.value) as { siteName?: string }
    if (site.siteName === '小易视频下载器') {
      site.siteName = '小易全能视频下载器'
      await db.prepare('UPDATE settings SET value = ? WHERE setting_key = ?').run(JSON.stringify(site), 'site')
    }
  }
  await put('mail', { enabled: false, host: '', port: 465, from: '', user: '', pass: '', auth: true, sslEnable: true })
  await put('password_policy', { minLength: 8, requireLetter: true, requireNumber: true })
  await put('membership', { trialDays: 7, defaultDeviceLimit: 2, offlineGraceHours: 48, remindDays: 7 })
  await put('client', {
    latestVersion: '0.1.0',
    minVersion: '0.1.0',
    forceUpdate: false,
    forceAutoInstall: false,
    packageFile: 'xiaoyi-setup.exe',
    downloadUrl: '',
    sha256: '',
    manifestUrl: '',
    publishedAt: new Date().toISOString(),
  })
  await put('config', {
    ffmpeg: {
      enabled: true,
      version: '6.1.1',
      ffmpegUrl: FFMPEG_URL,
      ffprobeUrl: FFPROBE_URL,
      ffmpegSha256: '',
      ffprobeSha256: '',
    },
  })
  await db.exec('UPDATE plans SET concurrency = 5, allow_playlist = 1')
  await put('payment', {
    notifyBaseUrl: 'http://127.0.0.1:3780',
    orderExpireMinutes: 5,
    xorpay: { enabled: false, aid: '', appSecret: '' },
    vmq: { enabled: false, apiBase: '', secret: '' },
    wechat: { enabled: true, provider: 'xorpay', title: '微信支付' },
    alipay: { enabled: true, provider: 'xorpay', title: '支付宝' },
  })
}

export async function setting<T>(db: Db, key: string): Promise<T> {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string }
  return JSON.parse(row.value) as T
}

export async function saveSetting(db: Db, key: string, value: unknown): Promise<void> {
  await db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value))
}

export async function dropDatabase(name: string): Promise<void> {
  if (!/^xytest_[a-z0-9]+$/.test(name)) return
  const config = mysqlConfig()
  const server = await mysql.createConnection({ host: config.host, port: config.port, user: config.user, password: config.password })
  await server.query(`DROP DATABASE IF EXISTS \`${name}\``)
  await server.end()
}
