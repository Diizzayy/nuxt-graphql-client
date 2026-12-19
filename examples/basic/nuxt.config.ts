export default defineNuxtConfig({
  compatibilityDate: '2024-11-05',

  modules: ['@nuxt/ui', 'nuxt-graphql-client'],

  runtimeConfig: {
    public: {
      'graphql-client': {
        clients: {
          default: {
            host: 'https://spacex-api.fly.dev/graphql',
            schema: './schema.graphql'
          }
        }
      }
    }
  }
})
