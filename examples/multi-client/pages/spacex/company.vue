<template>
  <p>Company Name: {{ data?.company?.name || 'Unknown' }}</p>
</template>

<script lang="ts" setup>
const GqlInstance = useGql()

const { data } = await useAsyncData(() => GqlInstance('company'))
</script>
