import { describe,expect,it,vi } from 'vitest'
import { RecipientChallenge,type BindingUpdate } from '../scripts/backend/telegram-binding'
import { TelegramBotApi,validPrivateChatId } from '../server/services/telegram-api'
import { sendFixedTelegram,DIAGNOSTIC_TEXT,NOTIFICATION_TEXT,TelegramNotificationService } from '../server/services/telegram'
import { spawnSync } from 'node:child_process'
import { mkdtemp,mkdir,writeFile,readFile,unlink,rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join,resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const token='123456:synthetic_test_token_not_a_real_bot_000000'
const config={TELEGRAM_BOT_TOKEN:token,TELEGRAM_ADMIN_CHAT_ID:'4500000000001',ADMIN_BASE_URL:''}
const message=(code:string,date:number,id=4500000000001):BindingUpdate=>({update_id:1,message:{text:code,date,chat:{id,type:'private'},from:{id,is_bot:false}}})
describe('Безопасная привязка служебного Telegram',()=>{
  it('повторный live-run сохраняет существующее доказательство, не подключаясь к сети',async()=>{
    const root=await mkdtemp(join(tmpdir(),'portfolio-telegram-proof-')),data=join(root,'.data'),folder=join(data,'telegram')
    await mkdir(folder,{recursive:true});const path=join(folder,'live-proof.json'),receipt=join(data,'telegram-binding.json'),original=JSON.stringify({completed:true,realNotifications:2})
    try{
      await writeFile(path,original);await writeFile(receipt,JSON.stringify({botUsername:'SpichakLeadsBot'}))
      const result=spawnSync(process.execPath,['--import',pathToFileURL(resolve('node_modules/tsx/dist/loader.mjs')).href,resolve('scripts/telegram-live-check.ts'),'--send'],{cwd:root,env:{...process.env,NODE_ENV:'test',APP_ENV:'development',DATABASE_URL:'postgresql://synthetic@127.0.0.1:1/portfolio_dev',MIGRATION_DATABASE_URL:'postgresql://synthetic@127.0.0.1:1/portfolio_dev',TELEGRAM_NOTIFICATION_MODE:'mock',TELEGRAM_BOT_TOKEN:token,TELEGRAM_ADMIN_CHAT_ID:'123'},encoding:'utf8',windowsHide:true,timeout:30000})
      expect(result.status).toBe(1);expect(await readFile(path,'utf8')).toBe(original)
    }finally{await unlink(path);await unlink(receipt);await rmdir(folder);await rmdir(data);await rmdir(root)}
  })
  it.each([['--once','--task-id='],['--once','--task-id','bad'],['--once']])('CLI не запускает неограниченный локальный real-worker: %j',(...args)=>{
    const result=spawnSync(process.execPath,['--import','tsx','scripts/notification-worker.ts',...args],{env:{...process.env,APP_ENV:'development',DATABASE_URL:'postgresql://synthetic@127.0.0.1:1/portfolio_dev',TELEGRAM_NOTIFICATION_MODE:'real',TELEGRAM_BOT_TOKEN:'',TELEGRAM_ADMIN_CHAT_ID:''},encoding:'utf8',windowsHide:true,timeout:30000})
    expect(result.status).toBe(1);expect(result.stderr).toContain('--task-id');expect(result.stdout).not.toContain('Worker уведомлений запущен');expect(result.stderr).not.toContain('postgresql://')
  })
  it('принимает один private chat по одноразовому коду и запрещает повтор',()=>{
    const challenge=new RecipientChallenge(1000000),update=message(challenge.code,1000)
    expect(challenge.consume([update],1000001)).toBe('4500000000001')
    expect(()=>challenge.consume([update],1000002)).toThrow('BINDING_USED')
  })
  it('отвергает просроченный код и несколько подходящих сообщений',()=>{
    const challenge=new RecipientChallenge(1000000),update=message(challenge.code,1000)
    expect(()=>challenge.consume([update],1300000)).toThrow('BINDING_EXPIRED')
    expect(()=>challenge.consume([update,{...update,update_id:2}],1000001)).toThrow('BINDING_AMBIGUOUS')
  })
  it('не выбирает неизвестного пользователя, групповой чат, пересылку или старый код',()=>{
    const c=new RecipientChallenge(1000000),base=message(c.code,1000)
    const bad:BindingUpdate[]=[message('wrong-code',1000),message(c.code,999),{...base,message:{...base.message!,chat:{id:123,type:'group'}}},{...base,message:{...base.message!,from:{id:123,is_bot:false}}},{...base,message:{...base.message!,forward_origin:{type:'user'}}}]
    for(const item of bad)expect(c.consume([item],1000001)).toBeUndefined()
  })
  it('не ограничивает private chat ID 32 битами, но не принимает группы/потерю точности',()=>{
    expect(validPrivateChatId('4500000000001')).toBe(true)
    for(const value of ['','0','-100123','@someone','9007199254740992'])expect(validPrivateChatId(value)).toBe(false)
  })
  it('проверяет getMe и неизвестный webhook, не удаляя его',async()=>{
    const transport=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ok:true,result:{id:123456,is_bot:true,username:'SyntheticNotifyBot'}})).mockResolvedValueOnce(Response.json({ok:true,result:{url:'https://unknown.example/webhook'}}))
    const api=new TelegramBotApi(token,transport);expect((await api.identity()).username).toBe('SyntheticNotifyBot')
    await expect(api.noWebhook()).rejects.toMatchObject({code:'CONFLICT',retryable:false})
    expect(transport.mock.calls.every(([url])=>!String(url).includes('deleteWebhook'))).toBe(true)
  })
  it.each(['', 'bad-token'])('не делает запрос с некорректным токеном %s',async value=>{
    const transport=vi.fn<typeof fetch>();await expect(new TelegramBotApi(value,transport).identity()).rejects.toMatchObject({code:'CONFIGURATION'});expect(transport).not.toHaveBeenCalled()
  })
  it('запрещает настоящую сеть из автоматического теста',async()=>{
    await expect(new TelegramBotApi(token).identity()).rejects.toMatchObject({code:'CONFIGURATION'})
  })
  it.each([400,401,403,409,429,500,502])('безопасно классифицирует HTTP %s',async status=>{
    const transport=vi.fn<typeof fetch>().mockResolvedValue(Response.json({ok:false,parameters:{retry_after:120}},{status}))
    const error=await new TelegramBotApi(token,transport).identity().catch(e=>e)
    expect(error.retryable).toBe(status===429||status>=500);expect(String(error)).not.toContain(token)
    if(status===429)expect(error.retryAfter).toBe(120)
  })
  it('сохраняет постоянный AUTH при не-JSON 403 и отвергает некорректные ответы',async()=>{
    await expect(new TelegramBotApi(token,vi.fn<typeof fetch>().mockResolvedValue(new Response('non-json',{status:403}))).identity()).rejects.toMatchObject({code:'AUTH',retryable:false})
    for(const result of [null,{},[],{id:1,is_bot:false,username:'user'}])await expect(new TelegramBotApi(token,vi.fn<typeof fetch>().mockResolvedValue(Response.json({ok:true,result}))).identity()).rejects.toMatchObject({code:'UPSTREAM'})
  })
  it('обрабатывает ok=false и сетевые исключения без их текста',async()=>{
    await expect(new TelegramBotApi(token,vi.fn<typeof fetch>().mockResolvedValue(Response.json({ok:false,error_code:400}))).identity()).rejects.toMatchObject({code:'REQUEST',retryable:false})
    for(const name of ['TimeoutError','AbortError','Error']){
      const e=new Error('sensitive upstream '+token);e.name=name
      const error=await new TelegramBotApi(token,vi.fn<typeof fetch>().mockRejectedValue(e)).identity().catch(e=>e)
      expect(error.code).toBe(name==='Error'?'NETWORK':'TIMEOUT');expect(String(error)).not.toContain(token)
    }
  })
  it('отправляет только фиксированный диагностический текст, проверяет message_id и получателя',async()=>{
    const transport=vi.fn<typeof fetch>().mockResolvedValue(Response.json({ok:true,result:{message_id:1,chat:{id:4500000000001,type:'private'}}}))
    expect(await sendFixedTelegram(config,transport,true)).toEqual({accepted:true,messageIdPresent:true})
    expect(JSON.parse(String(transport.mock.calls[0]![1]?.body))).toEqual({chat_id:config.TELEGRAM_ADMIN_CHAT_ID,text:DIAGNOSTIC_TEXT,link_preview_options:{is_disabled:true}})
    for(const result of [{},{message_id:1,chat:{id:1,type:'private'}},{message_id:1,chat:{id:4500000000001,type:'group'}}])await expect(sendFixedTelegram(config,vi.fn<typeof fetch>().mockResolvedValue(Response.json({ok:true,result})),true)).rejects.toMatchObject({code:'UPSTREAM'})
  })
  it('не отправляет с пустым chat ID, а текст уведомления не зависит от заявки',async()=>{
    const transport=vi.fn<typeof fetch>();await expect(sendFixedTelegram({...config,TELEGRAM_ADMIN_CHAT_ID:''},transport)).rejects.toMatchObject({code:'CONFIGURATION'});expect(transport).not.toHaveBeenCalled()
    const good=vi.fn<typeof fetch>().mockResolvedValue(Response.json({ok:true,result:{message_id:1,chat:{id:4500000000001,type:'private'}}}))
    await new TelegramNotificationService({...config,TELEGRAM_NOTIFICATION_MODE:'real'},good).send()
    expect(JSON.parse(String(good.mock.calls[0]![1]?.body)).text).toBe(NOTIFICATION_TEXT)
  })
})
