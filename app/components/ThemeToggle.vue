<script setup lang="ts">
import { Moon, Sun } from '@lucide/vue'
import { Button } from '~/components/ui/button'

const { theme, toggleTheme } = useTheme()
const label = computed(() => theme.value === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему')
</script>

<template>
  <Button variant="ghost" size="icon" class="theme-toggle" :aria-label="label" :title="label" :aria-pressed="theme === 'light'" @click="toggleTheme">
    <Sun v-if="theme === 'dark'" :size="18" :stroke-width="1.7" aria-hidden="true" />
    <Moon v-else :size="18" :stroke-width="1.7" aria-hidden="true" />
  </Button>
</template>
