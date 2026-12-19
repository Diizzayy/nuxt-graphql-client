<template>
  <p>Ship: {{ data?.ships?.[0]?.name }}</p>
</template>

<script lang="ts" setup>
useGqlHeaders({ 'x-custom': 'CUSTOM_HEADER' }, 'named')
useGqlHeaders({ headers: {}, respectDefaults: true, client: 'named' })

const { data } = await useAsyncData('ships', () => GqlNamedShips({ limit: 1 }))
</script>
