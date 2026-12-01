import { projects } from '../../app/data/projects'
import type { PublicLead } from '../../shared/schemas/leads'
import { ServiceError } from '../utils/errors'
const pages = new Set(['/', '/contacts', '/for-agencies', '/portfolio', '/services/websites', '/services/automation', ...projects.map(project => '/portfolio/' + project.slug)])
export function assertPagePath(input: PublicLead) {
  const correctForm = input.formId === 'contact-main' ? input.pagePath === '/contacts' : input.formId === 'service-main' ? input.pagePath.startsWith('/services/') : input.formId === 'agency-main' ? input.pagePath === '/for-agencies' : input.formId === 'quiz-main' ? input.pagePath === '/' : true
  if (!pages.has(input.pagePath) || !correctForm) throw new ServiceError(422, 'FORM_SOURCE', 'Обновите страницу и повторите отправку.')
}
