import { spawn } from 'node:child_process'
import { rename, stat, unlink } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
export async function encryptBackupFile(path: string, production: boolean) {
  const recipient = process.env.BACKUP_AGE_RECIPIENT
  if (production && !recipient) throw new Error('Production backup требует BACKUP_AGE_RECIPIENT и локальный age. Закрытый ключ храните отдельно.')
  if (!recipient) return path
  const target = path + '.age'
  const temporary = target + '.tmp-' + randomUUID()
  try {
    await new Promise<void>((ok, fail) => {
      const child = spawn(process.env.AGE_PATH || 'age', ['--recipient', recipient, '--output', temporary, path], { stdio: 'ignore', windowsHide: true })
      child.on('error', () => fail(new Error('Не удалось запустить age.')))
      child.on('exit', code => code === 0 ? ok() : fail(new Error('Шифрование age завершилось с ошибкой.')))
    })
    if ((await stat(temporary)).size === 0) throw new Error('Пустой зашифрованный файл.')
    await rename(temporary, target)
    await unlink(path)
    return target
  } finally {
    // При ошибке шифрования исходная копия сохраняется в закрытом каталоге.
    await unlink(temporary).catch(() => {})
  }
}
