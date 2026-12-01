import { describe, expect, it } from 'vitest'
import { parseEnv } from 'node:util'
import { spawnSync } from 'node:child_process'
import { updateEnvText } from '../scripts/backend/local-env'
import { createPostgresCredential } from '../scripts/backend/pg-scram'

describe('Безопасная подготовка локального окружения', () => {
  it('сохраняет неизвестные значения, комментарии и существующий секрет сессии', () => {
    const before = '# локальный комментарий\nNUXT_SESSION_PASSWORD=existing-synthetic-secret\nCUSTOM_VALUE=keep-me\nAPP_ENV=development\n'
    const after = updateEnvText(before, { TELEGRAM_NOTIFICATION_MODE: 'mock', DATA_HMAC_SECRET: 'new-synthetic-secret' })
    expect(after).toContain('# локальный комментарий')
    expect(parseEnv(after)).toMatchObject({ NUXT_SESSION_PASSWORD: 'existing-synthetic-secret', CUSTOM_VALUE: 'keep-me', TELEGRAM_NOTIFICATION_MODE: 'mock', DATA_HMAC_SECRET: 'new-synthetic-secret' })
  })
  it('отклоняет дублированные и многострочные управляемые значения', () => {
    expect(() => updateEnvText('APP_ENV=development\nAPP_ENV=production\n', { APP_ENV: 'development' })).toThrow()
    expect(() => updateEnvText('NUXT_SESSION_PASSWORD="one\ntwo"\n', { NUXT_SESSION_PASSWORD: 'replacement' })).toThrow()
  })
  it('не интерпретирует специальные символы как shell-код', () => {
    const value = 'postgresql://synthetic:literal$with`quotes@127.0.0.1/portfolio_test'
    expect(parseEnv(updateEnvText('', { TEST_DATABASE_URL: value })).TEST_DATABASE_URL).toBe(value)
  })
  it('создаёт разные случайные пароли без открытого пароля в SCRAM verifier', () => {
    const first = createPostgresCredential(); const second = createPostgresCredential()
    expect(first.password).not.toBe(second.password)
    expect(first.password.length).toBeGreaterThanOrEqual(32)
    expect(first.verifier).toMatch(/^SCRAM-SHA-256\$4096:[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/)
    expect(first.verifier).not.toContain(first.password)
  })
  it('одноразовый worker завершает работу с ошибкой при недоступной БД, без ложного успеха и утечки URL', () => {
    const unavailable = 'postgresql://synthetic@127.0.0.1:1/portfolio_unavailable_test'
    const result = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/notification-worker.ts', '--once'], { env: { ...process.env, APP_ENV: 'test', DATABASE_URL: unavailable, TELEGRAM_NOTIFICATION_MODE: 'mock' }, encoding: 'utf8', windowsHide: true, timeout: 30000 })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('временная ошибка базы данных')
    expect(result.stderr).not.toContain(unavailable)
    expect(result.stdout).not.toContain(unavailable)
  })
})
