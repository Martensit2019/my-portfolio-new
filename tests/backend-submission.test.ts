import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useLeadSubmission } from '../app/composables/useLeadSubmission'
const payload = { formId: 'contact-main', method: 'email', contact: 'sample@example.test', pagePath: '/contacts', consent: { accepted: true, version: 'test-version' } }
afterEach(() => vi.unstubAllGlobals())
describe('Состояние отправки и повторы в браузере', () => {
  it('показывает только ошибку согласия без дублирующей сводки и альтернатив', async () => {
    const fetcher = vi.fn(); vi.stubGlobal('$fetch', fetcher)
    const submission = useLeadSubmission()
    await submission.submit({ ...payload, consent: { accepted: false, version: 'test-version' } })
    expect(submission.failure.value?.kind).toBe('consent')
    expect(submission.errorMessage.value).toBe('')
    expect(submission.showAlternatives.value).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
    submission.revalidateField('consent', payload)
    expect(submission.errors.value).toEqual({})
  })
  it.each(['email', 'telegram', 'phone', 'max'])('валидирует %s независимо от отсутствующего согласия', async method => {
    const fetcher = vi.fn(); vi.stubGlobal('$fetch', fetcher)
    const submission = useLeadSubmission()
    await submission.submit({ ...payload, method, contact: 'x', consent: { accepted: false, version: 'test-version' } })
    expect(submission.errors.value.contact).toBeTruthy(); expect(submission.errors.value.consent).toBeTruthy()
    expect(submission.errorMessage.value).toBe('Проверьте отмеченные поля')
    expect(submission.showAlternatives.value).toBe(false); expect(fetcher).not.toHaveBeenCalled()
  })
  it('позволяет исправить поле без очистки других ошибок', () => {
    const submission = useLeadSubmission()
    const invalid = { ...payload, contact: 'x', consent: { accepted: false, version: 'test-version' } }
    submission.validate(invalid)
    submission.revalidateField('contact', { ...invalid, contact: 'valid@example.test' })
    expect(submission.errors.value.contact).toBeUndefined(); expect(submission.errors.value.consent).toBeTruthy()
    expect(submission.errorMessage.value).toBe('')
  })
  it('при таймауте сохраняет ключ, очищает ошибку после успешного повтора и сбрасывает состояние', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce({ name: 'FetchError', cause: { name: 'TimeoutError' } }).mockResolvedValueOnce({ success: true })
    vi.stubGlobal('$fetch', fetcher)
    const submission = useLeadSubmission()
    const original = JSON.stringify(payload)
    await submission.submit(payload)
    expect(submission.failure.value).toMatchObject({ kind: 'network', uncertain: true })
    expect(submission.showAlternatives.value).toBe(true)
    await submission.submit(payload)
    expect(fetcher.mock.calls[0]![1].headers['Idempotency-Key']).toBe(fetcher.mock.calls[1]![1].headers['Idempotency-Key'])
    expect(submission.success.value).toBe(true); expect(submission.failure.value).toBeNull()
    expect(JSON.stringify(payload)).toBe(original)
    submission.reset(); expect(submission.success.value).toBe(false)
  })
  it('меняет ключ только после подтверждённого конфликта', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce({ status: 409, data: { data: { code: 'IDEMPOTENCY_CONFLICT' } } }).mockResolvedValueOnce({ success: true })
    vi.stubGlobal('$fetch', fetcher)
    const submission = useLeadSubmission(); await submission.submit(payload)
    expect(submission.showAlternatives.value).toBe(false)
    await submission.submit(payload)
    expect(fetcher.mock.calls[0]![1].headers['Idempotency-Key']).not.toBe(fetcher.mock.calls[1]![1].headers['Idempotency-Key'])
  })
  it('сохраняет ключ при сетевой ошибке и меняет его после изменения заявки', async () => {
    vi.stubGlobal('ref', ref)
    const fetcher = vi.fn().mockRejectedValue(new Error('synthetic network error')); vi.stubGlobal('$fetch', fetcher)
    const submission = useLeadSubmission()
    expect(await submission.submit(payload)).toBe(false)
    const first = fetcher.mock.calls[0]![1].headers['Idempotency-Key']
    await submission.submit({ ...payload })
    expect(fetcher.mock.calls[1]![1].headers['Idempotency-Key']).toBe(first)
    await submission.submit({ ...payload, message: 'Новая задача' })
    expect(fetcher.mock.calls[2]![1].headers['Idempotency-Key']).not.toBe(first)
    expect(submission.success.value).toBe(false)
  })
  it('не отправляет форму без отдельного согласия', async () => {
    vi.stubGlobal('ref', ref); const fetcher = vi.fn(); vi.stubGlobal('$fetch', fetcher)
    const submission = useLeadSubmission()
    await submission.submit({ ...payload, consent: { accepted: false, version: 'test-version' } })
    expect(fetcher).not.toHaveBeenCalled(); expect(submission.errors.value.consent).toBeTruthy()
  })
  it('блокирует повторный клик и показывает успех только после ответа сервера', async () => {
    vi.stubGlobal('ref', ref)
    let resolveResponse!: (result: { success: boolean }) => void
    const fetcher = vi.fn().mockImplementation(() => new Promise(resolve => { resolveResponse = resolve })); vi.stubGlobal('$fetch', fetcher)
    const submission = useLeadSubmission(); const first = submission.submit(payload)
    expect(submission.pending.value).toBe(true); expect(submission.success.value).toBe(false)
    expect(await submission.submit(payload)).toBe(false); expect(fetcher).toHaveBeenCalledTimes(1)
    resolveResponse({ success: true }); expect(await first).toBe(true); expect(submission.success.value).toBe(true); expect(submission.pending.value).toBe(false)
  })
  it('передаёт ошибку устаревшей версии без ложного успеха', async () => {
    vi.stubGlobal('ref', ref); vi.stubGlobal('$fetch', vi.fn().mockRejectedValue({ data: { message: 'Согласие обновилось.', data: { code: 'CONSENT_OUTDATED', fields: { consent: 'Подтвердите новую редакцию.' } } } }))
    const submission = useLeadSubmission(); await submission.submit(payload)
    expect(submission.errorCode.value).toBe('CONSENT_OUTDATED'); expect(submission.success.value).toBe(false); expect(submission.errors.value.consent).toContain('новую')
  })
})
