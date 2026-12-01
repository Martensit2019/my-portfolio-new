// Owned loopback production-build servers. No real analytics or Telegram delivery.
import { spawn, type ChildProcess } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createServer } from 'node:net'

const children: ChildProcess[] = []
async function run(script: string, env: NodeJS.ProcessEnv) {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, script.endsWith('.ts') ? ['--import', 'tsx', script] : [script], { windowsHide: true, stdio: 'inherit', env })
    child.once('error', reject)
    child.once('exit', code => code === 0 ? resolve() : reject(new Error('Проверка завершилась с ошибкой: ' + script)))
  })
}
try {
  for (const [port, enabled] of [[3001, false], [3011, true]] as const) {
    await new Promise<void>((resolve, reject) => {
      const probe = createServer()
      probe.once('error', () => reject(new Error('Порт QA уже занят; чужой процесс не изменён.')))
      probe.listen(port, '127.0.0.1', () => probe.close(() => resolve()))
    })
    children.push(spawn(process.execPath, ['.output/server/index.mjs'], { windowsHide: true, stdio: 'ignore', env: { ...process.env, DATABASE_URL: enabled ? process.env.DATABASE_URL : '', HOST: '127.0.0.1', PORT: String(port), NITRO_HOST: '127.0.0.1', NITRO_PORT: String(port), APP_ENV: 'test', APP_BASE_URL: `http://127.0.0.1:${port}`, LEAD_COLLECTION_ENABLED: 'false', ALLOW_LOCAL_TEST_LEADS: 'false', OPERATOR_READINESS_CONFIRMED: 'false', DATA_RESIDENCY_CONFIRMED: 'false', TELEGRAM_NOTIFICATION_MODE: 'mock', TELEGRAM_BOT_TOKEN: '', TELEGRAM_ADMIN_CHAT_ID: '', NUXT_PUBLIC_ANALYTICS_ENABLED: String(enabled), NUXT_PUBLIC_METRIKA_ID: enabled ? '123456' : '' } }))
    let ready = false
    for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1000) })).ok) { ready = true; break } } catch { /* Owned server startup. */ } await delay(1000) }
    assert(ready, 'Не запустился изолированный loopback preview')
  }
  await run('scripts/security-check.mjs', { ...process.env, TEST_BASE_URL: 'http://127.0.0.1:3001' })
  await run('scripts/legal-network-check.ts', { ...process.env, TEST_BASE_URL: 'http://127.0.0.1:3000', TEST_ANALYTICS_BASE_URL: 'http://127.0.0.1:3011' })
  await run('scripts/analytics-check.mjs', { ...process.env, TEST_BASE_URL: 'http://127.0.0.1:3011' })
  await run('scripts/cookie-check.mjs', { ...process.env, TEST_BASE_URL: 'http://127.0.0.1:3011', TEST_DISABLED_BASE_URL: 'http://127.0.0.1:3001' })
  await writeFile('.data/legal-pd-qa/preview-check.json', JSON.stringify({ security: true, network: true, analytics: true, cookie: true, delivery: 'intercepted stub only' }, null, 2))
} finally {
  for (const child of children) {
    if (child.exitCode !== null) continue
    const ended = new Promise<void>(resolve => child.once('exit', () => resolve()))
    child.kill('SIGTERM')
    await ended
  }
}
