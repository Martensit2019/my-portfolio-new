import type{Dashboard}from'#shared/types/api'
export function useAdminOverview(){
  const days=useState<7|30|90>('admin-dashboard-period',()=>30)
  const{request}=useAdminApi()
  return{...useAdminResource<Dashboard>('overview',()=>request<Dashboard>('/dashboard?days='+days.value)),days}
}
