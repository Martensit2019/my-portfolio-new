import { input, password } from '@inquirer/prompts'
import { z } from 'zod'
import { users } from '../server/db/schema'
import { hashAdminPassword } from '../server/services/passwords'
import { runCli } from './backend/cli'

await runCli(async ({ db }) => {
  const login = (await input({ message: 'Логин администратора:' })).trim().toLowerCase()
  if (!z.string().min(3).max(120).regex(/^[a-z0-9_.@-]+$/).safeParse(login).success) throw new Error('Логин: 3–120 латинских символов, цифры, _, ., @ или -.')
  const secret = await password({ message: 'Пароль (14–256 символов):', mask: '*' })
  const repeated = await password({ message: 'Повторите пароль:', mask: '*' })
  if (secret !== repeated) throw new Error('Пароли не совпадают.')
  await db.insert(users).values({ login, passwordHash: await hashAdminPassword(secret) })
  process.stdout.write('Администратор создан. Пароль не сохранён в открытом виде.\n')
}, true)
