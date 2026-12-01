import{describe,it,expect}from'vitest'
import{safeAdminReturn}from'../shared/utils/admin-return'
describe('Возврат в карточку после авторизации',()=>{
 it('сохраняет допустимый адрес карточки и раздела',()=>{expect(safeAdminReturn('/admin/leads/a0f35ded-e69c-4cfe-9812-dfe0637b7ef4')).toBe('/admin/leads/a0f35ded-e69c-4cfe-9812-dfe0637b7ef4');expect(safeAdminReturn('/admin/settings')).toBe('/admin/settings')})
 it.each(['https://outside.example','//outside.example','/admin/login','/administrator','/admin/leads/id?contact=private@example.test','/admin/../contacts',undefined,['/admin/settings']])('не перенаправляет на произвольный адрес %#',value=>{expect(safeAdminReturn(value)).toBe('/admin')})
})
