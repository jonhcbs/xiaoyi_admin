const { spawn } = require('node:child_process')
const path = require('node:path')

const child = spawn(process.execPath, ['--import', 'tsx', path.join(__dirname, 'src', 'index.ts')], {
  cwd: __dirname,
  env: process.env,
  stdio: 'inherit',
})

const stop = (signal) => {
  if (!child.killed) child.kill(signal)
}
process.on('SIGTERM', () => stop('SIGTERM'))
process.on('SIGINT', () => stop('SIGINT'))
child.on('exit', (code) => process.exit(code == null ? 1 : code))
