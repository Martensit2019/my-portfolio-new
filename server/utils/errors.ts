export class ServiceError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: Record<string, string>) { super(message) }
}
export function unavailable() { return new ServiceError(503, 'UNAVAILABLE', 'Сервис временно недоступен. Данные остались в форме; попробуйте позже.') }
