<template>
  <p>Ship: {{ data?.ships?.[0]?.name }}</p>
</template>

<script lang="ts" setup>
const { data } = await useAsyncData('ships', () => GqlShips({ limit: 1 }))
</script>
