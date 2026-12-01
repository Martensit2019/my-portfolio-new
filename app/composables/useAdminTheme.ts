export type AdminTheme='dark'|'light'
export function useAdminTheme(){
  const cookie=useCookie<AdminTheme>('admin-theme',{default:()=> 'dark',maxAge:31536000,sameSite:'strict',path:'/'})
  const preference=useState<AdminTheme>('admin-theme-preference',()=>cookie.value==='light'?'light':'dark')
  const resolved=computed(()=>preference.value)
  onMounted(()=>{if(cookie.value!==preference.value)cookie.value=preference.value})
  function setTheme(value:AdminTheme){preference.value=value;cookie.value=value}
  function toggleTheme(){setTheme(preference.value==='dark'?'light':'dark')}
  return{preference,resolved,setTheme,toggleTheme}
}
