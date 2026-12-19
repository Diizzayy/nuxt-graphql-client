export default defineNuxtConfig({
  compatibilityDate: '2024-11-05',

  modules: ['@nuxt/ui', 'nuxt-graphql-client'],

  runtimeConfig: {
    public: {
      'graphql-client': {
        codegen: false,
        clients: {
          spacex: {
            host: 'https://spacex-api.fly.dev/graphql',
            headers: {
              serverOnly: {
                'X-SERVER-ONLY': 'vcvxcvx'
              }
            }
          },
          rmorty: 'https://rickandmortyapi.com/graphql',
          countries: 'https://countries.trevorblades.com/graphql',
          github: 'https://api.github.com/graphql'
        }
      }
    }
  }
})
