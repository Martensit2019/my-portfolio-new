import { contactSchema, publicLeadSchema } from '#shared/schemas/leads'
import { computed, ref } from 'vue'
import { canOfferDirectContact, classifyLeadFailure, consentDocumentFailure, leadFields, validationFailure, validationSummary, type LeadFailure, type LeadField, type LeadFieldErrors } from '#shared/utils/lead-errors'

export function useLeadSubmission() {
  const pending = ref(false)
  const success = ref(false)
  const failure = ref<LeadFailure | null>(null)
  const errors = computed(() => failure.value?.fields || {})
  const errorMessage = computed(() => validationSummary(failure.value))
  const errorCode = computed(() => failure.value?.code || '')
  const showAlternatives = computed(() => canOfferDirectContact(failure.value))
  let fingerprint = ''
  let key = ''
  function fieldErrors(issues: { path: PropertyKey[]; message: string }[]): LeadFieldErrors {
    const fields: LeadFieldErrors = {}
    for (const issue of issues) {
      const field = leadFields.find(field => field === issue.path[0]) || 'form'
      fields[field] ||= field === 'form' ? 'Не удалось проверить данные формы. Обновите страницу и повторите отправку.' : issue.message
    }
    return fields
  }
  function validate(payload: unknown) {
    const parsed = publicLeadSchema.safeParse(payload)
    // Independent contact feedback still runs when the consent literal rejects the payload.
    const contact = contactSchema.safeParse(payload)
    failure.value = parsed.success ? null : validationFailure(fieldErrors([...parsed.error.issues, ...(!contact.success ? contact.error.issues : [])]))
    if (failure.value?.kind === 'contact' && typeof payload === 'object' && payload && 'contact' in payload && payload.contact === '') failure.value.kind = 'required'
    return parsed
  }
  function clearField(field: LeadField) {
    if (!failure.value?.fields[field]) return
    delete failure.value.fields[field]
    if (!Object.keys(failure.value.fields).length && !failure.value.message) failure.value = null
  }
  function revalidateField(field: LeadField, payload: unknown) {
    if (!errors.value[field]) return
    const parsed = publicLeadSchema.safeParse(payload)
    const contact = contactSchema.safeParse(payload)
    const next = parsed.success ? undefined : fieldErrors([...parsed.error.issues, ...(!contact.success ? contact.error.issues : [])])[field]
    if (!next) clearField(field)
    else if (failure.value && !(field === 'consent' && failure.value.kind === 'consent_document')) failure.value.fields[field] = next
  }
  function documentUnavailable() { failure.value = consentDocumentFailure() }
  function reset() { if (pending.value) return; success.value = false; failure.value = null; key = ''; fingerprint = '' }
  async function submit(payload: unknown) {
    if (pending.value) return false
    success.value = false
    const parsed = validate(payload)
    if (!parsed.success) return false
    const nextFingerprint = JSON.stringify(parsed.data)
    if (fingerprint !== nextFingerprint || !key) { key = crypto.randomUUID(); fingerprint = nextFingerprint }
    pending.value = true
    try {
      const response = await $fetch<{ success: boolean }>('/api/v1/leads', { method: 'POST', body: parsed.data, headers: { 'Idempotency-Key': key }, retry: 0, timeout: 20000 })
      if (!response.success) throw new Error('UNCONFIRMED')
      success.value = true; key = ''; fingerprint = ''
      return true
    } catch (error: unknown) {
      failure.value = classifyLeadFailure(error, parsed.data.method)
      if (failure.value.code === 'IDEMPOTENCY_CONFLICT') { key = ''; fingerprint = '' }
      return false
    } finally { pending.value = false }
  }
  return { pending, success, failure, errors, errorMessage, errorCode, showAlternatives, validate, clearField, revalidateField, documentUnavailable, reset, submit }
}
