import {describe,it,expect}from'vitest'
import {backendConfig}from'../server/config'
import {localRealDaemon}from'../scripts/backend/notification-worker-policy'
const base=()=>backendConfig({APP_ENV:'development',TELEGRAM_NOTIFICATION_MODE:'real',ALLOW_LOCAL_REAL_TELEGRAM:'true',APP_BASE_URL:'http://localhost:3000',DATABASE_URL:'postgresql://portfolio_app:synthetic@127.0.0.1/portfolio_dev',TELEGRAM_BOT_TOKEN:'123456:synthetic_test_token_not_a_real_bot_000000',TELEGRAM_ADMIN_CHAT_ID:'123'})
describe('Явное разрешение локального real-worker',()=>{
 it('допускает постоянный worker только для подтверждённого локального профиля',()=>{expect(localRealDaemon(base(),false)).toBe(true)})
 it('сохраняет scoped --once без разрешения постоянной отправки',()=>{expect(localRealDaemon({...base(),ALLOW_LOCAL_REAL_TELEGRAM:false},true,'synthetic-task')).toBe(false)})
 it('по умолчанию отказывает постоянному real-worker',()=>{expect(()=>localRealDaemon({...base(),ALLOW_LOCAL_REAL_TELEGRAM:false},false)).toThrow('--task-id')})
 it.each([
  {APP_ENV:'test' as const},
  {DATABASE_URL:'postgresql://portfolio_app:synthetic@127.0.0.1/portfolio_test'},
  {DATABASE_URL:'postgresql://portfolio_app:synthetic@127.0.0.1/portfolio_restore_test_b058408797'},
  {DATABASE_URL:'postgresql://postgres:synthetic@127.0.0.1/portfolio_dev'},
  {DATABASE_URL:'postgresql://portfolio_app:synthetic@database.example/portfolio_dev'},
  {APP_BASE_URL:'https://public.example'},
  {TELEGRAM_BOT_TOKEN:''},
  {TELEGRAM_ADMIN_CHAT_ID:'-100123'},
 ])('не запускается с неподходящим окружением %#',extra=>{expect(()=>localRealDaemon({...base(),...extra},false)).toThrow()})
 it.each(['mock','disabled']as const)('не меняет поведение %s',mode=>{expect(localRealDaemon({...base(),TELEGRAM_NOTIFICATION_MODE:mode},false)).toBe(false)})
})
