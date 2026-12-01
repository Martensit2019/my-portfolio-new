<script setup lang="ts">withDefaults(defineProps<{title:string;description?:string}>(),{description:''})</script>
<template><div class="admin-heading"><div><h1>{{ title }}</h1><p v-if="description" class="admin-muted">{{ description }}</p></div><div class="admin-actions"><slot name="actions"><slot /></slot></div></div></template>
