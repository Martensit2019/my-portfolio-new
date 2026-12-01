import { spawn } from 'node:child_process'
import { assertTestDatabase } from './backend/cli'
try {
  if (!process.env.TEST_DATABASE_URL) throw new Error('Настройте TEST_DATABASE_URL и TEST_DATABASE_CONFIRM. Интеграционные тесты не запущены.')
  assertTestDatabase(process.env.TEST_DATABASE_URL)
  const child = spawn(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', 'tests/integration'], { stdio: 'inherit', env: { ...process.env, APP_ENV: 'test', TELEGRAM_NOTIFICATION_MODE: 'mock' }, windowsHide: true })
  child.on('exit', code => { process.exitCode = code || 0 })
} catch (error) { process.stderr.write((error as Error).message + '\n'); process.exitCode = 1 }
