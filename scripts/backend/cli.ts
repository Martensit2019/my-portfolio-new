import { createDatabase } from '../../server/db'
import { backendConfig } from '../../server/config'

export function databaseIdentity(value: string) {
  const url = new URL(value)
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('Требуется PostgreSQL URL.')
  return { name: decodeURIComponent(url.pathname.slice(1)), host: url.hostname, port: url.port || '5432' }
}
export function assertTestDatabase(url: string, primary = process.env.DATABASE_URL, confirmation = process.env.TEST_DATABASE_CONFIRM) {
  const test = databaseIdentity(url)
  if (!test.name.endsWith('_test') || test.name !== confirmation) throw new Error('Тесты разрешены только для явно подтверждённой базы *_test. Задайте TEST_DATABASE_CONFIRM равным имени базы.')
  if (primary) {
    const dev = databaseIdentity(primary)
    // Даже разные host-алиасы могут вести к одному серверу. Одинаковое имя запрещено.
    if (test.name === dev.name) throw new Error('Имя тестовой базы совпадает с основной. Проверка остановлена.')
  }
}
export async function runCli(task: (connection: ReturnType<typeof createDatabase>, config: ReturnType<typeof backendConfig>) => Promise<void>, migration = false) {
  let connection: ReturnType<typeof createDatabase> | undefined
  try {
    const config = backendConfig()
    const url = migration ? process.env.MIGRATION_DATABASE_URL || config.DATABASE_URL : config.DATABASE_URL
    if (!url) throw new Error('Настройте строку подключения в .env. См. docs/local-development.md.')
    connection = createDatabase(url)
    await task(connection, config)
  } catch (error) {
    // Ошибки SQL и драйвера намеренно не печатаются: они могут содержать значения данных.
    if (error instanceof Error && !('severity' in error) && !('code' in error)) process.stderr.write(error.message.startsWith('connect') ? 'Не удалось подключиться к PostgreSQL.\n' : error.message + '\n')
    else process.stderr.write('Операция не выполнена. Проверьте подключение, миграции и права роли.\n')
    process.exitCode = 1
  } finally { await connection?.pool.end() }
}
