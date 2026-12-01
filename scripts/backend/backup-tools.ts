import { spawn, spawnSync } from 'node:child_process'
import { mkdir, readFile, stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'

export async function privateDirectory(path: string) {
  const target = resolve(path)
  await mkdir(target, { recursive: true, mode: 0o700 })
  if (process.platform === 'win32') {
    const code = `$ErrorActionPreference='Stop'; $sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User; $acl=New-Object System.Security.AccessControl.DirectorySecurity; $acl.SetAccessRuleProtection($true,$false); foreach($id in @($sid,(New-Object System.Security.Principal.SecurityIdentifier('S-1-5-18')))){ $rule=New-Object System.Security.AccessControl.FileSystemAccessRule($id,'FullControl','ContainerInherit,ObjectInherit','None','Allow'); $acl.AddAccessRule($rule) }; [System.IO.Directory]::SetAccessControl($env:PORTFOLIO_PRIVATE_DIRECTORY,$acl)`
    const result = spawnSync('powershell.exe', ['-NoProfile','-NonInteractive','-Command',code], { env: { ...process.env, PORTFOLIO_PRIVATE_DIRECTORY: target }, stdio: 'ignore', windowsHide: true })
    if (result.status !== 0) throw new Error('Не удалось установить закрытые NTFS ACL каталога.')
  }
  return target
}
export function pgTool(kind: 'pg_dump' | 'pg_restore') {
  return process.env[kind === 'pg_dump' ? 'PG_DUMP_PATH' : 'PG_RESTORE_PATH'] || (process.platform === 'win32' ? `C:/Program Files/PostgreSQL/18/bin/${kind}.exe` : kind)
}
export function pgEnvironment(url: string) {
  const value = new URL(url)
  return { ...process.env, PGHOST: value.hostname, PGPORT: value.port || '5432', PGDATABASE: decodeURIComponent(value.pathname.slice(1)), PGUSER: decodeURIComponent(value.username), PGPASSWORD: decodeURIComponent(value.password), PGSSLMODE: value.searchParams.get('sslmode') || 'prefer', PGCONNECT_TIMEOUT: '5' }
}
export async function runPg(tool: string, args: string[], env = process.env) {
  return new Promise<string>((ok, fail) => {
    const child = spawn(tool, args, { env, windowsHide: true, stdio: ['ignore','pipe','pipe'] })
    let output = ''
    child.stdout.on('data', chunk => { if (output.length < 2_000_000) output += chunk.toString() })
    child.stderr.resume()
    child.on('error', () => fail(new Error('Не удалось запустить инструмент PostgreSQL. Проверьте путь.')))
    child.on('exit', code => code === 0 ? ok(output) : fail(new Error('Инструмент PostgreSQL завершился с ошибкой; параметры и вывод скрыты.')))
  })
}
export async function fileHash(path: string) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}
export async function verifyArchive(path: string) {
  if ((await stat(path)).size === 0) throw new Error('Пустой архив.')
  const expected = (await readFile(path + '.sha256','utf8')).trim()
  if (!/^[a-f0-9]{64}$/.test(expected) || await fileHash(path) !== expected) throw new Error('Контрольная сумма архива не совпадает.')
  const list = await runPg(pgTool('pg_restore'), ['--list', path])
  const tables = ['users','sessions','leads','lead_events','lead_notes','consent_versions','consents','privacy_requests','audit_logs','idempotency_keys','notification_outbox','notification_settings','rate_limits']
  if (tables.some(name => !list.includes(` TABLE public ${name} `)) || !list.includes('SEQUENCE public lead_number_seq') || !list.includes('__drizzle_migrations') || !list.includes('FK CONSTRAINT') || !list.includes('INDEX')) throw new Error('Архив не содержит ожидаемую структуру проекта.')
  return { bytes: (await stat(path)).size, sha256: expected, tables: tables.length, archiveListVerified: true }
}
export function assertRestoreIdentity(url: string, expected: string, role: string) {
  const value = new URL(url)
  if (!['postgres:','postgresql:'].includes(value.protocol) || value.hostname !== '127.0.0.1' || (value.port || '5432') !== '5432' || !/^portfolio_restore_test_[a-z0-9_]+$/.test(expected) || decodeURIComponent(value.pathname.slice(1)) !== expected || decodeURIComponent(value.username) !== role) throw new Error('Недопустимая цель восстановления. Разрешена только подготовленная отдельная localhost-база.')
}
export function assertEmptyRestoreTarget(objects: number, connections: number) {
  if (objects !== 0 || connections !== 1) throw new Error('Цель не пуста или используется другим подключением. Восстановление запрещено.')
}
