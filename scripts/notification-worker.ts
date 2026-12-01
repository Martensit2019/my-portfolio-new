import { setTimeout } from 'node:timers/promises'
import { runCli } from './backend/cli'
import { processNotification } from '../server/services/notifications'
import { z } from 'zod'
import {sql}from'drizzle-orm'
import {localRealDaemon}from'./backend/notification-worker-policy'
let stopping = false
process.once('SIGINT', () => { stopping = true })
process.once('SIGTERM', () => { stopping = true })
await runCli(async ({ db }, config) => {
  const once = process.argv.includes('--once')
  const taskArgs=process.argv.filter(value=>value.startsWith('--task-id'))
  const taskId=taskArgs[0]?.startsWith('--task-id=')?taskArgs[0].slice(10):undefined
  if(taskArgs.length&&(!once||taskArgs.length!==1||!z.uuid().safeParse(taskId).success))throw new Error('--task-id требует UUID и --once.')
  if(localRealDaemon(config,once,taskId)){
    const identity=await db.execute(sql`select current_database() as database,current_user as role`)
    if(identity.rows[0]?.database!=='portfolio_dev'||identity.rows[0]?.role!=='portfolio_app')throw new Error('Локальный real-worker: неверная база или роль подключения.')
  }
  process.stdout.write(`Worker уведомлений запущен. Режим: ${config.TELEGRAM_NOTIFICATION_MODE}.\n`)
  do {
    try { const handled = await processNotification(db, config, undefined, taskId); if(taskId&&!handled){process.stderr.write('Указанная задача не захвачена; отправка не подтверждена.\n');process.exitCode=1} if (!handled && !once) await setTimeout(2000) }
    catch { process.stderr.write('Worker: временная ошибка базы данных.\n'); if (once) process.exitCode = 1; else await setTimeout(5000) }
  } while (!once && !stopping)
})
