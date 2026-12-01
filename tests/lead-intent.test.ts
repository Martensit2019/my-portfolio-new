import { describe, expect, it } from 'vitest'
import { contactLink, projectTypeForService } from '../app/utils/lead-intent'
import { services } from '../app/data/site'
import { validateLead } from '../server/utils/leads'

describe('Переход от услуги к заявке', () => {
  it.each(services)('сохраняет тип проекта: $title', service => {
    const url = new URL(contactLink(service.intent), 'http://localhost')
    const type = projectTypeForService(url.searchParams.get('service'))
    expect(type).not.toBe('')
    expect(url.hash).toBe('#brief')
    expect(validateLead({ contact: '@test_user', method: 'telegram', consent: true, projectType: type }).projectType).toBe(type)
  })
  it.each([undefined, ['websites'], 'unknown', '__proto__', '<script>'])('не принимает произвольный тип из URL: %s', value => {
    expect(projectTypeForService(value)).toBe('')
  })
})
