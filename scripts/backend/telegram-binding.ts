import { randomBytes } from 'node:crypto'
import { validPrivateChatId } from '../../server/services/telegram-api'
export type BindingUpdate={update_id:number;message?:{text?:string;date?:number;chat?:{id:number;type:string};from?:{id:number;is_bot:boolean};forward_origin?:unknown;sender_chat?:unknown}}
export class RecipientChallenge {
  readonly code='portfolio-bind-'+randomBytes(24).toString('hex')
  readonly createdAt:number
  readonly expiresAt:number
  private used=false
  constructor(now=Date.now()){this.createdAt=now;this.expiresAt=now+300000}
  consume(updates:BindingUpdate[],now=Date.now()){
    if(this.used)throw new Error('BINDING_USED')
    if(now>=this.expiresAt)throw new Error('BINDING_EXPIRED')
    const matching=updates.filter(({message:m})=>m?.text===this.code&&typeof m.date==='number'&&m.date>=Math.floor(this.createdAt/1000)&&m.date<=Math.floor(this.expiresAt/1000)&&m.chat?.type==='private'&&Number.isSafeInteger(m.chat.id)&&validPrivateChatId(String(m.chat.id))&&m.from?.is_bot===false&&m.from.id===m.chat.id&&!m.forward_origin&&!m.sender_chat)
    if(matching.length>1)throw new Error('BINDING_AMBIGUOUS')
    if(!matching.length)return
    this.used=true
    return String(matching[0]!.message!.chat!.id)
  }
}
