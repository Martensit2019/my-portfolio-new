import { serializeJsonLd } from '#shared/utils/site-policy'
export function useJsonLd(value: Record<string, unknown>, key = 'page-entity') {
  useHead({ script: [{ key, type: 'application/ld+json', innerHTML: serializeJsonLd(value) }] })
}
