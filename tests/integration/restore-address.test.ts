import { expect, it } from 'vitest'
import pg from 'pg'
import { assertTestDatabase } from '../../scripts/backend/cli'

it.skipIf(!process.env.TEST_DATABASE_URL)('сверяет адрес restore через host(inet), без сетевой маски PostgreSQL', async () => {
  assertTestDatabase(process.env.TEST_DATABASE_URL!)
  const client = new pg.Client({connectionString:process.env.TEST_DATABASE_URL,connectionTimeoutMillis:5000})
  try {
    await client.connect()
    const {rows:[row]}=await client.query('SELECT host(inet_server_addr()) AS host,inet_server_addr()::text AS raw')
    expect(['127.0.0.1','::1']).toContain(row.host)
    expect(row.host).toBe(row.raw.split('/')[0])
  } finally {await client.end()}
})
