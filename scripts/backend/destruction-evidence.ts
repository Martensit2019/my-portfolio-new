import { z } from 'zod'

const eventSchema = z.object({
  id: z.uuid(), targetId: z.uuid(), actorId: z.uuid().nullable(),
  action: z.literal('privacy_destroyed'), createdAt: z.date(),
})
export function destructionEvidence(input: unknown) {
  const event = eventSchema.parse(input)
  return {
    status: 'DRAFT_REQUIRES_OPERATOR_COMPLETION_AND_SIGNATURE',
    system: 'Портфолио — Nuxt/Nitro/PostgreSQL',
    subjectReference: event.targetId,
    event: { id: event.id, action: event.action, actorReference: event.actorId, destroyedAt: event.createdAt.toISOString() },
    scope: 'Удаление строки leads и связанных записей согласно FK cascade; очистка сведений проверки privacy_requests.',
    limitations: 'Событие не удостоверяет удаление старых backup, скачанных экспортов, почты и переписок. Категории фактически уничтоженных данных проверяет оператор.',
    operatorMustComplete: ['Реквизиты оператора и обработчика при наличии', 'Категории фактически уничтоженных данных', 'Причина и способ уничтожения', 'ФИО/должность исполнителя при применимости', 'Связь ссылки субъекта с защищённым актом', 'Результат проверки остальных копий', 'Дата выгрузки и подписи при необходимости'],
  }
}
