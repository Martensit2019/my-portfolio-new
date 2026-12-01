import { describe, expect, it } from 'vitest'
import { loginSchema } from '../shared/schemas/admin'

describe('Admin sign-in validation', () => {
  it.each([
    ['', 'synthetic-password', 'login', 'Введите логин'],
    ['pp', 'synthetic-password', 'login', 'Логин должен содержать не менее 3 символов'],
    ['admin', '', 'password', 'Введите пароль'],
    ['x'.repeat(121), 'synthetic-password', 'login', 'Логин должен содержать не более 120 символов'],
    ['admin', 'x'.repeat(257), 'password', 'Пароль должен содержать не более 256 символов'],
  ])('reports an actionable error for %s / %s', (login, password, field, message) => {
    const result = loginSchema.safeParse({ login, password })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues.find(issue => issue.path[0] === field)?.message).toBe(message)
  })
  it('reports both empty fields without changing the authentication rules', () => {
    const result = loginSchema.safeParse({ login: '  ', password: '' })
    expect(result.success).toBe(false)
    if (!result.success) expect(new Set(result.error.issues.map(issue => issue.path[0]))).toEqual(new Set(['login', 'password']))
    expect(loginSchema.parse({ login: '  ADMIN  ', password: ' preserved ' })).toEqual({ login: 'admin', password: ' preserved ' })
    expect(loginSchema.safeParse({ login: 'admin', password: 'test', role: 'admin' }).success).toBe(false)
  })
})
