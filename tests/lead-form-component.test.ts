import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { parse, compileScript } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as schema from '../shared/schemas/leads'
import * as intent from '../shared/lead-intent'
import * as phoneMask from '../app/utils/phone-mask'
import { useLeadSubmission } from '../app/composables/useLeadSubmission'

const payload = { formId: 'contact-main', method: 'email', contact: 'synthetic@example.test', pagePath: '/contacts', consent: { accepted: true, version: 'test' } }
function loadForm(submission: ReturnType<typeof useLeadSubmission>) {
  const { descriptor } = parse(readFileSync('app/components/LeadForm.vue', 'utf8'))
  const script = compileScript(descriptor, { id: 'lead-form-component', inlineTemplate: true })
  const code = ts.transpileModule(script.content, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports: { default?: vue.Component } = {}
  const globals = {
    ref: vue.ref, computed: vue.computed, reactive: vue.reactive, watch: vue.watch, nextTick: vue.nextTick, onMounted: vue.onMounted,
    useRoute: () => ({ path: '/contacts', query: {} }),
    useAnalytics: () => ({ track: vi.fn() }),
    useLeadSubmission: () => submission,
    useFetch: () => ({ data: vue.ref({ version: 'test', content: 'Synthetic consent' }), refresh: vi.fn() }),
  }
  const input = vue.defineComponent({ inheritAttrs: false, setup: (_, { attrs }) => () => vue.h('input', attrs) })
  const ui = { Input: input, Textarea: input, Button: vue.defineComponent({ setup: (_, { slots, attrs }) => () => vue.h('button', attrs, slots.default?.()) }) }
  new Function('require', 'exports', ...Object.keys(globals), code)(
    (id: string) => id === 'vue' ? vue : id === '#shared/schemas/leads' ? schema : id === '~/utils/lead-intent' ? intent : id === '~/utils/phone-mask' ? phoneMask : ui,
    exports, ...Object.values(globals),
  )
  return exports.default!
}
async function render(submission: ReturnType<typeof useLeadSubmission>) {
  const app = vue.createSSRApp(loadForm(submission), { showContactOptions: false })
  app.component('AppIcon', () => vue.h('svg', { 'aria-hidden': 'true' }))
  app.component('NuxtLink', (props: { to?: string }, { slots }: vue.SetupContext) => vue.h('a', { href: props.to }, slots.default?.()))
  app.component('ContactOptions', () => vue.h('section', { class: 'direct-contact-fixture' }, 'Telegram / Email'))
  return renderToString(app)
}
describe('LeadForm component rendering', () => {
  it('renders only the consent error with a linked invalid checkbox', async () => {
    const submission = useLeadSubmission()
    submission.validate({ ...payload, consent: { accepted: false, version: 'test' } })
    const html = await render(submission)
    expect(html).toContain('aria-describedby="lead-error-consent"')
    expect(html).toContain('id="lead-error-consent" class="field-error" role="alert"')
    expect(html).not.toContain('class="form-error"')
    expect(html).not.toContain('direct-contact-fixture')
  })
  it.each([429, 403, 422])('does not render alternatives for HTTP %s', async status => {
    const submission = useLeadSubmission()
    const { classifyLeadFailure } = await import('../shared/utils/lead-errors')
    submission.failure.value = classifyLeadFailure({ status, data: { data: { fields: { contact: 'invalid' } } } }, 'email')
    expect(await render(submission)).not.toContain('direct-contact-fixture')
  })
  it('renders a separate neutral alternatives component for server failure', async () => {
    const submission = useLeadSubmission()
    const { classifyLeadFailure } = await import('../shared/utils/lead-errors')
    submission.failure.value = classifyLeadFailure({ status: 503 }, 'email')
    const html = await render(submission)
    expect(html).toContain('direct-contact-fixture')
    expect(html).toMatch(/class="form-error"[^>]*>[^<]+<\/p>/)
    expect(html).not.toMatch(/class="form-error"[^>]*>[^<]*<a/)
  })
})
