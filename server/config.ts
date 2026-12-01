import { z } from 'zod'
import { operator } from '../shared/legal'
import { ServiceError } from './utils/errors'

const flag = z.enum(['true', 'false']).default('false').transform(value => value === 'true')
const seconds = (fallback: number) => z.coerce.number().int().min(1).max(315360000).default(fallback)
const days = (fallback: number) => z.coerce.number().int().min(1).max(36500).default(fallback)
const schema = z.object({
  APP_ENV: z.enum(['development', 'test', 'production']).default(process.env.NODE_ENV === 'production' ? 'production' : 'development'),
  DATABASE_URL: z.string().default(''),
  APP_BASE_URL: z.string().url().default('http://127.0.0.1:3000'),
  ADMIN_BASE_URL: z.union([z.literal(''), z.string().url()]).default(''),
  LEAD_COLLECTION_ENABLED: flag,
  ALLOW_LOCAL_TEST_LEADS: flag,
  OPERATOR_READINESS_CONFIRMED: flag,
  DATA_RESIDENCY_CONFIRMED: flag,
  DATA_HMAC_SECRET: z.string().default(''),
  TELEGRAM_NOTIFICATION_MODE: z.enum(['disabled', 'mock', 'real']).default('disabled'),
  ALLOW_LOCAL_REAL_TELEGRAM: flag,
  TELEGRAM_BOT_TOKEN: z.string().default(''),
  TELEGRAM_ADMIN_CHAT_ID: z.string().default(''),
  NOTIFICATION_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5),
  LEAD_RETENTION_DAYS: days(30),
  AUDIT_RETENTION_DAYS: days(90),
  NOTIFICATION_RETENTION_DAYS: days(14),
  IDEMPOTENCY_RETENTION_SECONDS: seconds(86400),
  SESSION_TTL_SECONDS: z.coerce.number().int().min(300).max(86400).default(28800),
  TRUSTED_PROXY_IPS: z.string().default(''),
  UTM_ALLOWED_VALUES: z.string().default(''),
})
export type BackendConfig = z.infer<typeof schema>
export function productionOperatorReady(profile: { name: string; status: string; address: string; privacyEmail: string; documentVersion: string; isTest: boolean; reviewed: boolean }) {
  const fields = [profile.name, profile.status, profile.address, profile.documentVersion]
  return !profile.isTest && profile.reviewed && fields.every(value => value.trim().length > 0 && !/TODO|INSERT_|не заполн|example\./i.test(value)) && z.email().safeParse(profile.privacyEmail).success
}
export function backendConfig(env: NodeJS.ProcessEnv = process.env): BackendConfig {
  const result = schema.safeParse(env)
  if (!result.success) throw new ServiceError(503, 'CONFIGURATION', 'Проверьте настройки сервера.')
  return result.data
}
export function assertCollection(config: BackendConfig, local = false) {
  if (!config.LEAD_COLLECTION_ENABLED || config.DATA_HMAC_SECRET.length < 32) throw new ServiceError(503, 'COLLECTION_DISABLED', 'Приём заявок пока отключён. Введённые данные остались в форме.')
  if (config.APP_ENV !== 'production') {
    if (!config.ALLOW_LOCAL_TEST_LEADS || !local) throw new ServiceError(503, 'LOCAL_ONLY', 'Тестовые заявки принимаются только локально.')
    return
  }
  if (!productionOperatorReady(operator) || !config.OPERATOR_READINESS_CONFIRMED || !config.DATA_RESIDENCY_CONFIRMED || !config.APP_BASE_URL.startsWith('https://') || !process.env.LEAD_RETENTION_DAYS || !process.env.AUDIT_RETENTION_DAYS) {
    throw new ServiceError(503, 'PRODUCTION_NOT_READY', 'Приём заявок пока отключён.')
  }
}
