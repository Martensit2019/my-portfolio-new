import { describe, expect, it } from 'vitest'
import { analyticsConfigured, analyticsPage, safeAnalyticsContext } from '../shared/utils/analytics-policy'
import { destructionEvidence } from '../scripts/backend/destruction-evidence'
import { productionOperatorReady } from '../server/config'
import { backendConfig } from '../server/config'
import { manualLead } from '../server/services/admin-leads'
import type { Database } from '../server/db'
import { manualLeadSchema } from '../shared/schemas/admin'

describe('Границы необязательной аналитики', () => {
  it.each([undefined, false, 'false', '1', 1])('ID без отдельного разрешения %s не включает transport', flag => {
    expect(analyticsConfigured(flag, '123456')).toBe(false)
  })
  it.each(['', '0', '-1', '1e6', 'NaN', '9007199254740992'])('отклоняет неподходящий ID %s', id => {
    expect(analyticsConfigured(true, id)).toBe(false)
  })
  it('разрешает корректную явно включённую конфигурацию', () => { expect(analyticsConfigured('true', '123456')).toBe(true) })
  it.each(['/admin', '/admin/login', '/admin/leads/123', '/api/admin/v1/privacy', '/contacts?email=private@example.test', '/portfolio/private-client', '/unknown'])('исключает защищённый или непроверенный путь %s', path => {
    expect(analyticsPage(path)).toBeNull()
  })
  it('не пропускает свободные значения и лишние поля в события', () => {
    const safe = safeAnalyticsContext({ page: '/admin/leads/private', method: 'private@example.test', formType: 'lead', source: 'lead', location: 'private-name', contact: 'private@example.test' })
    expect(safe).toEqual({ page: '/', method: 'other', formType: 'lead', source: 'lead', location: 'other' })
  })
})
describe('Доказательства уничтожения', () => {
  const id = '55fae776-d1c0-49e0-8389-387e05208333'
  it('отклоняет неподтверждённое событие', () => {
    expect(() => destructionEvidence({ id, targetId: id, action: 'created', actorId: null, createdAt: new Date() })).toThrow()
  })
  it('не выдаёт выписку за подписанный акт или уничтожение backup', () => {
    const result = destructionEvidence({ id, targetId: id, action: 'privacy_destroyed', actorId: null, createdAt: new Date('2026-11-30T00:00:00Z'), contact: 'never-export@example.test' })
    expect(result.event.destroyedAt).toBe('2026-11-30T00:00:00.000Z')
    expect(result.status).toContain('DRAFT')
    expect(result.limitations).toContain('backup')
    expect(JSON.stringify(result)).not.toContain('never-export')
  })
})
describe('Публичные сведения оператора до запуска', () => {
  const profile = { name: 'Синтетический Оператор', status: 'physical_person', address: 'Синтетический адрес', privacyEmail: 'operator@example.test', documentVersion: 'approved-v1', isTest: false, reviewed: true }
  it.each(['name', 'status', 'address', 'documentVersion'] as const)('пустое обязательное поле %s не проходит', field => {
    expect(productionOperatorReady({ ...profile, [field]: '' })).toBe(false)
  })
  it('не требует от физлица вымышленных регистрационных номеров, но требует подтверждения документа', () => {
    expect(productionOperatorReady(profile)).toBe(true)
    expect(productionOperatorReady({ ...profile, reviewed: false })).toBe(false)
    expect(productionOperatorReady({ ...profile, isTest: true })).toBe(false)
    expect(productionOperatorReady({ ...profile, privacyEmail: 'invalid' })).toBe(false)
    expect(productionOperatorReady({ ...profile, address: 'TODO' })).toBe(false)
  })
  it('ручное добавление через admin также не обходит production readiness', async () => {
    const input = manualLeadSchema.parse({ method: 'email', contact: 'synthetic@example.test', projectType: 'Сайт под ключ', legalBasis: 'contract', legalEvidence: 'Синтетическая проверка договорного основания' })
    await expect(manualLead({} as Database, input, '55fae776-d1c0-49e0-8389-387e05208333', backendConfig({ APP_ENV: 'production', LEAD_COLLECTION_ENABLED: 'true', DATA_HMAC_SECRET: 's'.repeat(32), OPERATOR_READINESS_CONFIRMED: 'true', DATA_RESIDENCY_CONFIRMED: 'true' }))).rejects.toMatchObject({ code: 'PRODUCTION_NOT_READY' })
  })
})
