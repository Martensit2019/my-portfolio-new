import type { AdminSession } from '#shared/types/api'
import{safeAdminReturn}from'#shared/utils/admin-return'

export function useAdminApi() {
  const session = useState<AdminSession | null>('admin-session', () => null)
  const generation=useState('admin-auth-generation',()=>0)
  const feedback=useAdminFeedback(),router=useRouter()
  function clearSession(){
    generation.value++;session.value=null
    clearNuxtData(key=>key.startsWith('admin-'))
    clearNuxtState(key=>key.startsWith('admin-sensitive:'))
    feedback.resolveConfirmation(false)
    feedback.toasts.value=[]
  }
  async function request<T>(path: string, options: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: Record<string, unknown>;signal?:AbortSignal } = {}) {
    try {
      return await $fetch<T>('/api/admin/v1' + path, { ...options, headers: session.value ? { 'X-CSRF-Token': session.value.csrfToken } : {}, retry: 0 })
    } catch (error) {
      if ((error as { status?: number }).status === 401&&path!=='/auth/login') {clearSession();if(import.meta.client&&path!=='/auth/session'&&router.currentRoute.value.path!=='/admin/login')await navigateTo({path:'/admin/login',query:{next:safeAdminReturn(router.currentRoute.value.path)}},{replace:true})}
      throw error
    }
  }
  async function loadSession() { session.value = await request<AdminSession>('/auth/session'); return session.value }
  function message(error: unknown) { return (error as { data?: { message?: string } })?.data?.message || 'Не удалось выполнить действие. Попробуйте ещё раз.' }
  async function logout(all = false) {
    await request('/auth/logout', { method: 'POST', body: { all } })
    clearSession()
    await navigateTo('/admin/login')
  }
  return { session, request, loadSession, logout, message }
}
