export function safeAdminReturn(value: unknown): string {
  if(typeof value!=='string')return '/admin'
  if(['/admin','/admin/leads','/admin/privacy','/admin/settings'].includes(value))return value
  if(/^\/admin\/leads\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value))return value
  return '/admin'
}
