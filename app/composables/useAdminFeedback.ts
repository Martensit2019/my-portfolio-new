type Confirmation={title:string;description:string;label?:string;danger?:boolean}
const resolvers=new WeakMap<object,(value:boolean)=>void>()
export function useAdminFeedback(){
  const app=useNuxtApp()
  const confirmation=useState<Confirmation|null>('admin-ui-confirm',()=>null)
  const toasts=useState<{id:number;text:string;kind:'success'|'error'}[]>('admin-ui-toasts',()=>[])
  const sequence=useState('admin-toast-sequence',()=>0)
  function resolveConfirmation(value:boolean){confirmation.value=null;resolvers.get(app)?.(value);resolvers.delete(app)}
  function confirm(options:Confirmation){resolveConfirmation(false);confirmation.value=options;return new Promise<boolean>(resolve=>resolvers.set(app,resolve))}
  function notify(text:string,kind:'success'|'error'='success'){toasts.value=[...(toasts.value||[]).slice(-2),{id:++sequence.value,text,kind}]}
  function dismiss(id:number){toasts.value=toasts.value.filter(item=>item.id!==id)}
  return{confirmation,toasts,confirm,resolveConfirmation,notify,dismiss}
}
