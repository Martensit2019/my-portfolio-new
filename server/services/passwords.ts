import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(password, salt, 64, options, (error, key) => error ? reject(error) : resolve(key)))
}
export async function hashAdminPassword(password: string) {
  if (password.length < 14 || password.length > 256) throw new Error('Пароль должен содержать от 14 до 256 символов.')
  const salt = randomBytes(24).toString('hex')
  return `scrypt-v1:${salt}:${(await derive(password, salt)).toString('hex')}`
}
export async function verifyAdminPassword(hash: string, password: string) {
  const [version, salt, encoded] = hash.split(':')
  if (version !== 'scrypt-v1' || !salt || !encoded || encoded.length !== 128) return false
  const actual = await derive(password, salt)
  return timingSafeEqual(Buffer.from(encoded, 'hex'), actual)
}
// Для несуществующего логина выполняется та же дорогостоящая операция.
export const DUMMY_PASSWORD_HASH = 'scrypt-v1:' + 'a'.repeat(48) + ':' + '0'.repeat(128)
