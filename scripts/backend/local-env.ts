import { randomBytes } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdir, readFile, writeFile, rename, unlink } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'
import { parseEnv } from 'node:util'

export async function readLocalEnv() {
  let content = ''
  try { content = await readFile(resolve('.env'), 'utf8') } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
  return { content, values: parseEnv(content) }
}
export function updateEnvText(content: string, updates: Record<string, string>) {
  let next = content
  const originalValues = parseEnv(content)
  for (const [key, value] of Object.entries(updates)) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(key) || /[\r\n]/.test(value)) throw new Error('Некорректная переменная окружения.')
    if (/[\r\n]/.test(originalValues[key] || '')) throw new Error(`Многострочное значение ${key} требует ручной проверки. Файл не изменялся.`)
    const pattern = new RegExp('^\\s*(?:export\\s+)?' + key + '\\s*=.*$', 'gm')
    const matches = next.match(pattern)
    if (matches && matches.length > 1) throw new Error(`В .env повторяется ключ ${key}. Устраните неоднозначность вручную.`)
    const line = key + '=' + JSON.stringify(value)
    next = matches ? next.replace(pattern, () => line) : next.trimEnd() + '\n' + line + '\n'
  }
  return next
}
export async function writePrivateLocalFile(path: string, content: string) {
  const target = resolve(path)
  if (!target.startsWith(resolve('.') + sep)) throw new Error('Закрытый файл должен находиться внутри проекта.')
  await mkdir(dirname(target), { recursive: true, mode: 0o700 })
  const temporary = target + '.setup-' + randomBytes(12).toString('hex')
  try {
    await writeFile(temporary, '', { flag: 'wx', mode: 0o600 })
    if (process.platform === 'win32') {
      const identity = spawnSync('whoami.exe', ['/user', '/fo', 'csv', '/nh'], { encoding: 'utf8', windowsHide: true })
      const sid = identity.stdout?.match(/S-1-5-\d+(?:-\d+)+/)?.[0]
      if (!sid) throw new Error('Не удалось определить владельца .env для NTFS ACL.')
      const acl = spawnSync('icacls.exe', [temporary, '/inheritance:r', '/grant:r', `*${sid}:(F)`, '/grant:r', '*S-1-5-18:(F)'], { stdio: 'ignore', windowsHide: true })
      if (acl.status !== 0) throw new Error('Не удалось защитить .env правами NTFS. Секреты не записывались.')
    }
    await writeFile(temporary, content, { mode: 0o600 })
    await rename(temporary, target)
  } finally { await unlink(temporary).catch(() => {}) }
}
export async function writeLocalEnv(content: string) { await writePrivateLocalFile('.env', content) }
export async function prepareLocalEnv() {
  const { content, values } = await readLocalEnv()
  if (values.APP_ENV === 'production') throw new Error('Этот помощник не меняет production-окружение.')
  const updates: Record<string, string> = {
    APP_ENV: 'development', APP_BASE_URL: 'http://127.0.0.1:3000', TELEGRAM_NOTIFICATION_MODE: 'mock',
    LEAD_COLLECTION_ENABLED: 'false', ALLOW_LOCAL_TEST_LEADS: 'true', OPERATOR_READINESS_CONFIRMED: 'false', DATA_RESIDENCY_CONFIRMED: 'false',
    TEST_DATABASE_CONFIRM: 'portfolio_test', LEAD_RETENTION_DAYS: values.LEAD_RETENTION_DAYS || '30', AUDIT_RETENTION_DAYS: values.AUDIT_RETENTION_DAYS || '90',
    PG_DUMP_PATH: values.PG_DUMP_PATH || 'C:/Program Files/PostgreSQL/18/bin/pg_dump.exe',
    PG_RESTORE_PATH: values.PG_RESTORE_PATH || 'C:/Program Files/PostgreSQL/18/bin/pg_restore.exe',
  }
  for (const key of ['NUXT_SESSION_PASSWORD','DATA_HMAC_SECRET']) if (!values[key] || values[key].length < 32) updates[key] = randomBytes(32).toString('hex')
  await writeLocalEnv(updateEnvText(content, updates))
  return { ...values, ...updates }
}
