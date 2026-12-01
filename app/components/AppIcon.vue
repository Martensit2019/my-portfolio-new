<script setup lang="ts">
import { Globe2, Workflow, Code2, Check, Plus, X, Menu, Send, Mail, Phone, Layers3, Sparkles, MonitorSmartphone, CircleCheck, ExternalLink, ChevronDown, SlidersHorizontal, MessageSquare, FileCheck, Rocket, ShieldCheck, Laptop, ArrowRight } from '@lucide/vue'
const icons = { arrowRight: ArrowRight, laptop: Laptop, shield: ShieldCheck, website: Globe2, automation: Workflow, code: Code2, check: Check, plus: Plus, close: X, menu: Menu, telegram: Send, mail: Mail, phone: Phone, layers: Layers3, sparkles: Sparkles, responsive: MonitorSmartphone, success: CircleCheck, external: ExternalLink, down: ChevronDown, filter: SlidersHorizontal, chat: MessageSquare, agreement: FileCheck, launch: Rocket }
const approachIcons = {
  'idea-to-launch': Layers3,
  'frontend-expertise': Code2,
  'modern-approach': Sparkles,
  'integrations-automation': Workflow,
  'direct-communication': MessageSquare,
  'clear-agreements': FileCheck,
} as const
const props = defineProps<{ name: keyof typeof icons | keyof typeof approachIcons; size?: number }>()
const libraryIcon = computed(() => ({ ...icons, ...approachIcons })[props.name])
</script>
<template><component :is="libraryIcon" :size="size || 22" :stroke-width="1.6" aria-hidden="true" /></template>
