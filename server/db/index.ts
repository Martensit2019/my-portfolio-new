import pg from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import * as schema from './schema'
import { unavailable } from '../utils/errors'

export function createDatabase(url: string) {
  const pool = new pg.Pool({ connectionString: url, max: 8, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000, statement_timeout: 15000, application_name: 'portfolio' })
  pool.on('error', () => { /* Не логируем сведения подключения или SQL с данными. */ })
  return { db: drizzle(pool, { schema }), pool }
}
export type Database = ReturnType<typeof createDatabase>['db']
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]
export type Executor = Database | Transaction
let connection: ReturnType<typeof createDatabase> | undefined
export function database() {
  if (!process.env.DATABASE_URL) throw unavailable()
  connection ||= createDatabase(process.env.DATABASE_URL)
  return connection.db
}
export async function closeDatabase() { if (connection) { await connection.pool.end(); connection = undefined } }
