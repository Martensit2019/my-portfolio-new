<script setup lang="ts">
import { Card } from '~/components/ui/card'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { services } from '~/data/site'
import { contactLink } from '~/utils/lead-intent'
</script>
<template>
  <div class="service-grid">
    <Card v-for="service in services" :key="service.href" class="service-card">
      <div class="service-card-top"><span class="service-icon"><AppIcon :name="service.icon" :size="27" /></span><span class="service-kind">{{ service.audience }}</span></div>
      <h3>{{ service.title }}</h3><p>{{ service.description }}</p>
      <div class="tags"><Badge v-for="tag in service.tags" :key="tag" variant="secondary">{{ tag }}</Badge></div>
      <div class="service-card-actions"><Button as-child size="sm" class="button button-small"><NuxtLink :prefetch="false" :to="contactLink(service.intent)" :data-event="service.event">{{ service.cta }} <AppIcon name="arrowRight" :size="16" /></NuxtLink></Button><NuxtLink :prefetch="false" :to="service.href" class="service-details-link">{{ service.detailsLabel }} <AppIcon name="external" :size="13" /></NuxtLink></div>
    </Card>
  </div>
</template>
