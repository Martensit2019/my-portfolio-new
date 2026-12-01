export class TelegramError extends Error {
  constructor(public code: 'TIMEOUT'|'NETWORK'|'AUTH'|'RATE_LIMIT'|'UPSTREAM'|'CONFIGURATION'|'REQUEST'|'CONFLICT',public retryable=true,public retryAfter=0){super(code)}
}
export const validBotToken=(value:string)=>/^\d{5,20}:[A-Za-z0-9_-]{30,100}$/.test(value)
export const validPrivateChatId=(value:string)=>/^[1-9]\d{0,15}$/.test(value)&&BigInt(value)<=BigInt(Number.MAX_SAFE_INTEGER)
type Method='getMe'|'getWebhookInfo'|'getUpdates'|'sendMessage'
export class TelegramBotApi {
  constructor(private token:string,private transport:typeof fetch=fetch){}
  async request<T>(method:Method,payload:Record<string,unknown>={},timeout=10000):Promise<T>{
    if(!validBotToken(this.token)||(this.transport===fetch&&(process.env.APP_ENV==='test'||process.env.NODE_ENV==='test')))throw new TelegramError('CONFIGURATION',false)
    let response:Response
    try{response=await this.transport(`https://api.telegram.org/bot${this.token}/${method}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(timeout),redirect:'error'})}
    catch(error){throw new TelegramError(error instanceof Error&&['TimeoutError','AbortError'].includes(error.name)?'TIMEOUT':'NETWORK')}
    let data:{ok?:boolean;result?:T;error_code?:number;parameters?:{retry_after?:number}}|undefined
    try{const parsed=await response.json();if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))data=parsed}catch{ /* Не выводим upstream body. */ }
    const code=response.ok&&data?.ok===false?data.error_code:response.status
    if(code===401||code===403)throw new TelegramError('AUTH',false)
    if(code===400)throw new TelegramError('REQUEST',false)
    if(code===409)throw new TelegramError('CONFLICT',false)
    if(code===429)throw new TelegramError('RATE_LIMIT',true,Math.min(86400,Math.max(1,Number(data?.parameters?.retry_after)||60)))
    if(!response.ok||data?.ok!==true||data.result===undefined)throw new TelegramError('UPSTREAM',!response.ok?response.status>=500:true)
    return data.result
  }
  async identity(){
    const bot=await this.request<{id:number;is_bot:boolean;username:string;can_join_groups?:boolean;supports_inline_queries?:boolean;can_connect_to_business?:boolean}>('getMe')
    if(!bot||!Number.isSafeInteger(bot.id)||bot.id<=0||bot.is_bot!==true||typeof bot.username!=='string'||!bot.username)throw new TelegramError('UPSTREAM')
    return bot
  }
  async noWebhook(){
    const info=await this.request<{url:string}>('getWebhookInfo')
    if(!info||typeof info.url!=='string')throw new TelegramError('UPSTREAM')
    if(info.url)throw new TelegramError('CONFLICT',false)
  }
}
