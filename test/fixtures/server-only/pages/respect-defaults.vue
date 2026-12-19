<template>
  <p>Ship: {{ data?.ships?.[0]?.name }}</p>
</template>

<script lang="ts" setup>
useGqlHeaders({ 'x-custom': 'CUSTOM_HEADER' })
useGqlHeaders({ headers: {}, respectDefaults: true })

const { data } = await useAsyncData('ships', () => GqlShips({ limit: 1 }))
</script>
