export const ADMIN_TIME_ZONE='Europe/Moscow'
export function adminDate(value:string|Date|undefined|null,withTime=true){
  if(!value)return '—'
  const date=new Date(value);if(Number.isNaN(date.getTime()))return '—'
  return new Intl.DateTimeFormat('ru-RU',{timeZone:ADMIN_TIME_ZONE,day:'2-digit',month:'2-digit',year:'numeric',...(withTime?{hour:'2-digit',minute:'2-digit'}:{})}).format(date)
}
export const adminNumber=(value:number|undefined)=>value===undefined?'—':new Intl.NumberFormat('ru-RU').format(value)
export function calendarRange(days:7|30|90,now=new Date()){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:ADMIN_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now)
  const part=(type:string)=>parts.find(p=>p.type===type)!.value
  const end=`${part('year')}-${part('month')}-${part('day')}`,start=new Date(end+'T00:00:00Z')
  start.setUTCDate(start.getUTCDate()-days+1)
  return {start:start.toISOString().slice(0,10),end,days}
}
export function validDateRange(from:string,to:string){return !from||!to||from<=to}
export function safeContactHref(method:string,contact:string){
  if(method==='email'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact))return 'mailto:'+contact
  if(method==='phone'&&/^\+?[\d\s()-]{7,25}$/.test(contact))return 'tel:'+contact.replace(/[\s()-]/g,'')
  if(method==='telegram'&&/^@[a-z][a-z0-9_]{4,31}$/i.test(contact))return 'https://t.me/'+contact.slice(1)
  return ''
}
