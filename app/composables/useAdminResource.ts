export function useAdminResource<T>(key:string,loader:()=>Promise<T>){
  const data=useState<T|null>('admin-sensitive:'+key,()=>null),pending=useState('admin-resource-pending:'+key,()=>false)
  const error=useState<string|null>('admin-resource-error:'+key,()=>null)
  const generation=useState('admin-auth-generation',()=>0),{session,message}=useAdminApi()
  async function refresh(){
    if(pending.value||!session.value)return
    const epoch=generation.value;pending.value=true
    try{const next=await loader();if(epoch===generation.value&&session.value){data.value=next;error.value=null}}
    catch(e){if(epoch===generation.value)error.value=message(e)}
    finally{pending.value=false}
  }
  return{data,pending,error,refresh}
}
export function useAdminPolling(callback:()=>void|Promise<void>,enabled:()=>boolean=()=>true){
  const tick=useState('admin-poll-tick',()=>0)
  watch(tick,()=>{if(enabled())void callback()})
}
