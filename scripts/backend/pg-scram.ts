import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto'
// Только для новых project-specific ролей: случайные ASCII-пароли не требуют SASLprep.
// Сервер получает SCRAM verifier; открытый пароль не включается в DDL или журнал SQL.
export function createPostgresCredential() {
  const password = randomBytes(32).toString('base64url')
  return { password, verifier: postgresScramVerifier(password) }
}
export function postgresScramVerifier(password: string) {
  if (!/^[\x21-\x7e]{14,256}$/.test(password)) throw new Error('Локальный SCRAM-helper поддерживает только стойкие печатные ASCII-пароли.')
  const salt = randomBytes(16)
  const iterations = 4096
  const salted = pbkdf2Sync(password, salt, iterations, 32, 'sha256')
  const clientKey = createHmac('sha256', salted).update('Client Key').digest()
  const storedKey = createHash('sha256').update(clientKey).digest('base64')
  const serverKey = createHmac('sha256', salted).update('Server Key').digest('base64')
  return `SCRAM-SHA-256$${iterations}:${salt.toString('base64')}$${storedKey}:${serverKey}`
}
