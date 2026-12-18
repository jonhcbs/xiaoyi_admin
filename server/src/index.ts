import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.ts'

const configFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'config.json')
const saved = existsSync(configFile) ? JSON.parse(readFileSync(configFile, 'utf8')) : {}
const port = Number(process.env.PORT || saved.port || 3780)
const app = await createApp()
createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS' })
    res.end()
    return
  }
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  const request = new Request(`http://${req.headers.host}${req.url}`, {
    method: req.method,
    headers: req.headers as HeadersInit,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
  })
  const response = await app.handle(request)
  const headers: Record<string, string> = { 'access-control-allow-origin': '*' }
  const type = response.headers.get('content-type')
  const location = response.headers.get('location')
  if (type) headers['content-type'] = type
  if (location) headers.location = location
  res.writeHead(response.status, headers)
  res.end(Buffer.from(await response.arrayBuffer()))
}).listen(port, '127.0.0.1', () => {
  console.log(`小易后台 http://127.0.0.1:${port}`)
  console.log(`管理后台 /admin/   接口 /api/   账号页 /h5/`)
})
