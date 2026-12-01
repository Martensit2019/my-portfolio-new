import{safeAdminReturn}from'#shared/utils/admin-return'
export default defineNuxtRouteMiddleware(async to => {
  if (to.path === '/admin/login') return
  try { await useAdminApi().loadSession() } catch { return navigateTo({path:'/admin/login',query:{next:safeAdminReturn(to.path)}}) }
})
