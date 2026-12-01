<script setup lang="ts">
const route = useRoute()
const items = computed(() => siteBreadcrumbItems(route.path))
</script>

<template>
  <div v-if="items.length" class="breadcrumb-bar">
    <nav class="container breadcrumbs" aria-label="Хлебные крошки">
      <template v-for="(item, index) in items" :key="item.label">
        <span v-if="index" aria-hidden="true">/</span>
        <NuxtLink v-if="item.to" :to="item.to">{{ item.label }}</NuxtLink>
        <span v-else aria-current="page">{{ item.label }}</span>
      </template>
    </nav>
  </div>
</template>

<style scoped>
.breadcrumb-bar { border-top: 1px solid var(--line); padding-block: 22px 18px; }
.breadcrumbs { margin-bottom: 0; }
.breadcrumbs > [aria-current="page"] { min-width: 0; overflow-wrap: anywhere; }
@media (max-width: 767px) { .breadcrumb-bar { padding-block: 14px; } }
</style>
