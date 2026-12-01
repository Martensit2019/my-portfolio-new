<script setup lang="ts">
import { getTelegramBusinessLink, type TelegramSource } from '~/data/site'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{ source?: TelegramSource; icon?: boolean }>(), { source: 'general', icon: false })
const attrs = useAttrs()
// HTML styling/accessibility attributes may pass through, navigation attributes may not.
const safeAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([key]) =>
  !['href', 'target', 'rel', 'referrerpolicy', 'ping', 'download', 'data-event', 'data-telegram-source'].includes(key.toLowerCase()),
)))
const { trackTelegram } = useAnalytics()
</script>

<template>
  <a v-bind="safeAttrs" :href="getTelegramBusinessLink(props.source)" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" :data-telegram-source="props.source" @click="trackTelegram(props.source)">
    <AppIcon v-if="icon" name="telegram" :size="18" />
    <slot>Написать в Telegram</slot>
  </a>
</template>
