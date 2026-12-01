import type { ObjectDirective } from 'vue'
import { formatPhoneInput } from '#shared/utils/phone'

interface InputState { enabled: boolean; input: () => void; keydown: (event: KeyboardEvent) => void }
const states = new WeakMap<HTMLInputElement, InputState>()
const digitsBefore = (value: string, position: number) => value.slice(0, position).replace(/\D/g, '').length
function caretAfterDigits(value: string, count: number) {
  if (!count) return value.startsWith('+') ? 1 : 0
  for (let index = 0, found = 0; index < value.length; index++) {
    if (/\d/.test(value[index]!) && ++found === count) return index + 1
  }
  return value.length
}

/** Capture runs before Vue's v-model listener so the model and visible value agree. */
export const phoneMask: ObjectDirective<HTMLInputElement, boolean> = {
  mounted(element, binding) {
    const state: InputState = {
      enabled: binding.value,
      input() {
        if (!state.enabled) return
        const raw = element.value, position = element.selectionStart ?? raw.length
        const formatted = formatPhoneInput(raw)
        const addedPrefix = formatted.replace(/\D/g, '').length - raw.replace(/\D/g, '').length
        element.value = formatted
        const caret = caretAfterDigits(formatted, digitsBefore(raw, position) + addedPrefix)
        element.setSelectionRange(caret, caret)
      },
      keydown(event) {
        if (!state.enabled || !['Backspace', 'Delete'].includes(event.key)) return
        const start = element.selectionStart, end = element.selectionEnd
        if (start === null || start !== end) return
        let index = event.key === 'Backspace' ? start - 1 : start
        if (index < 0 || index >= element.value.length || /\d/.test(element.value[index]!)) return
        const direction = event.key === 'Backspace' ? -1 : 1
        while (index >= 0 && index < element.value.length && !/\d/.test(element.value[index]!)) index += direction
        if (index < 0 || index >= element.value.length) return
        event.preventDefault()
        element.value = element.value.slice(0, index) + element.value.slice(index + 1)
        element.setSelectionRange(index, index)
        element.dispatchEvent(new Event('input', { bubbles: true }))
      },
    }
    states.set(element, state)
    element.addEventListener('input', state.input, true)
    element.addEventListener('keydown', state.keydown)
  },
  updated(element, binding) { const state = states.get(element); if (state) state.enabled = binding.value },
  beforeUnmount(element) {
    const state = states.get(element)
    if (!state) return
    element.removeEventListener('input', state.input, true)
    element.removeEventListener('keydown', state.keydown)
    states.delete(element)
  },
}
