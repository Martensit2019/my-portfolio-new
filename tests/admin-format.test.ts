import{describe,it,expect}from'vitest'
import{calendarRange,adminDate,validDateRange,safeContactHref}from'../shared/utils/admin-format'
import{dashboardQuerySchema}from'../shared/schemas/admin'
describe('Форматирование кабинета',()=>{
 it('использует московскую дату на границе UTC и заполняет календарный диапазон',()=>{
  expect(calendarRange(7,new Date('2026-11-29T21:00:00Z'))).toEqual({start:'2026-11-24',end:'2026-11-30',days:7})
  expect(calendarRange(30,new Date('2024-03-01T00:00:00Z')).start).toBe('2024-02-01')
  expect(adminDate('2026-11-29T21:00:00Z')).toContain('30.11.2026')
 })
 it('отклоняет перевёрнутый диапазон, допускает открытый',()=>{expect(validDateRange('2026-12-01','2026-11-30')).toBe(false);expect(validDateRange('','2026-11-30')).toBe(true)})
 it('разрешает только безопасные контактные адреса',()=>{
  expect(safeContactHref('telegram','@sample_user')).toBe('https://t.me/sample_user')
  expect(safeContactHref('email','sample@example.test')).toBe('mailto:sample@example.test')
  expect(safeContactHref('phone','+7 (900) 123-45-67')).toBe('tel:+79001234567')
  for(const method of ['email','phone','telegram','max'])expect(safeContactHref(method,'javascript:alert(1)')).toBe('')
 })
 it('валидирует разрешённый период графика без произвольных параметров',()=>{
  expect(dashboardQuerySchema.parse({}).days).toBe(30)
  expect(dashboardQuerySchema.parse({days:'7'}).days).toBe(7)
  expect(dashboardQuerySchema.safeParse({days:'365'}).success).toBe(false)
  expect(dashboardQuerySchema.safeParse({days:'30',search:'contact'}).success).toBe(false)
 })
})
