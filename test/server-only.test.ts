import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { loadNuxt } from '@nuxt/kit'
import { setup, $fetch } from '@nuxt/test-utils'
import { buildSchema, introspectionFromSchema } from 'graphql'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

for (const key of Object.keys(process.env).filter(key => key.startsWith('GQL_'))) {
  Reflect.deleteProperty(process.env, key)
}

const rootDir = fileURLToPath(new URL('./fixtures/server-only', import.meta.url))

const introspection = introspectionFromSchema(buildSchema(readFileSync(`${rootDir}/schema.graphql`, 'utf-8')))

const received: IncomingHttpHeaders[] = []
const backend = createServer(async (req, res) => {
  received.push(req.headers)

  let body = ''
  for await (const chunk of req) { body += chunk }

  const data = body.includes('__schema') ? introspection : { ships: [{ id: '1', name: 'GO Ms Tree' }] }
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify({ data }))
})

await new Promise<void>(resolve => backend.listen(0, '127.0.0.1', resolve))
afterAll(() => { backend.close() })
beforeEach(() => { received.length = 0 })

const host = `http://127.0.0.1:${(backend.address() as AddressInfo).port}/graphql`

const client = (overrides: Record<string, unknown> = {}) => ({
  host,
  schema: './schema.graphql',
  token: { value: 'TOKEN_SECRET' },
  headers: { 'x-public': 'PUBLIC_HEADER', serverOnly: { 'x-api-key': 'SERVER_ONLY_SECRET' } },
  codegenHeaders: { 'x-codegen': 'CODEGEN_SECRET' },
  ...overrides
})

type Clients = Record<string, unknown>

const locations: Record<string, (clients: Clients) => Record<string, any>> = {
  'module options': clients => ({ 'graphql-client': { clients } }),
  'runtimeConfig.public[\'graphql-client\']': clients => ({ runtimeConfig: { public: { 'graphql-client': { clients } } } }),
  'runtimeConfig.public.gql': clients => ({ runtimeConfig: { public: { gql: { clients } } } })
}

async function loadRuntimeConfig(overrides: Record<string, any>) {
  const nuxt = await loadNuxt({ cwd: rootDir, ready: true, overrides })
  const { public: publicConfig, ...privateConfig } = JSON.parse(JSON.stringify(nuxt.options.runtimeConfig))
  await nuxt.close()

  return { publicConfig, publicJson: JSON.stringify(publicConfig), privateConfig }
}

await setup({
  rootDir,
  server: true,
  nuxtConfig: locations['runtimeConfig.public[\'graphql-client\']']!({
    default: client({
      headers: { 'x-public': 'PUBLIC_HEADER', serverOnly: { 'x-api-key': 'SERVER_ONLY_SECRET', 'x-runtime': 'BUILD_SECRET' } }
    }),
    named: client({
      token: { value: 'NAMED_TOKEN_SECRET' },
      headers: { 'x-public': 'PUBLIC_HEADER_NAMED', serverOnly: { 'x-api-key': 'NAMED_SECRET' } }
    })
  }),
  env: { NUXT_GRAPHQL_CLIENT_CLIENTS_DEFAULT_HEADERS_SERVER_ONLY_X_RUNTIME: 'RUNTIME_SECRET' }
})

describe('rendered application', () => {
  it.each(['/', '/respect-defaults', '/named'])('%s does not expose server-only values', async (path) => {
    const html = await $fetch<string>(path)

    expect(html).toContain('Ship: GO Ms Tree')
    expect(html).toContain('PUBLIC_HEADER')
    expect(html).not.toMatch(/SECRET/)
  })

  it.each(['/', '/respect-defaults'])('%s still sends server-only values to the API', async (path) => {
    await $fetch(path)

    expect(received).toHaveLength(1)
    expect(received[0]).toMatchObject({
      authorization: 'Bearer TOKEN_SECRET',
      'x-api-key': 'SERVER_ONLY_SECRET',
      'x-public': 'PUBLIC_HEADER',
      'x-runtime': 'RUNTIME_SECRET'
    })
    expect(received[0]).not.toHaveProperty('x-codegen')
    expect(received[0]).not.toHaveProperty('x-custom')
  })

  it('restores the default headers of a specific client', async () => {
    await $fetch('/named')

    expect(received).toHaveLength(1)
    expect(received[0]).toMatchObject({
      authorization: 'Bearer NAMED_TOKEN_SECRET',
      'x-api-key': 'NAMED_SECRET',
      'x-public': 'PUBLIC_HEADER_NAMED'
    })
    expect(received[0]).not.toHaveProperty('x-custom')
  })

  it('sends server-only values to the API from server routes', async () => {
    const { ships } = await $fetch<{ ships: { name: string }[] }>('/api/ships')

    expect(ships[0]?.name).toBe('GO Ms Tree')
    expect(received[0]).toMatchObject({
      authorization: 'Bearer TOKEN_SECRET',
      'x-api-key': 'SERVER_ONLY_SECRET',
      'x-public': 'PUBLIC_HEADER'
    })
  })
})

describe.each(Object.entries(locations))('clients configured via %s', (_, withClients) => {
  afterEach(() => { vi.unstubAllEnvs() })

  it('sends all configured headers during code generation', async () => {
    const { publicJson } = await loadRuntimeConfig(withClients({ default: client({ schema: undefined }) }))

    expect(received[0]).toMatchObject({
      authorization: 'Bearer TOKEN_SECRET',
      'x-api-key': 'SERVER_ONLY_SECRET',
      'x-codegen': 'CODEGEN_SECRET',
      'x-public': 'PUBLIC_HEADER'
    })
    expect(publicJson).not.toMatch(/SECRET/)
  })

  it('only stores tokens from environment variables privately', async () => {
    vi.stubEnv('GQL_TOKEN', 'ENV_SECRET')
    const { publicJson, privateConfig } = await loadRuntimeConfig(withClients({ default: client() }))

    expect(privateConfig['graphql-client'].clients.default.token.value).toBe('ENV_SECRET')
    expect(publicJson).not.toMatch(/SECRET/)
  })

  it('handles tokens declared as a string across multiple clients', async () => {
    const { publicJson, privateConfig } = await loadRuntimeConfig(withClients({
      default: client(),
      other: client({ token: 'STRING_SECRET' })
    }))

    expect(publicJson).not.toMatch(/SECRET/)
    expect(privateConfig['graphql-client'].clients.default.headers).toEqual({ serverOnly: { 'x-api-key': 'SERVER_ONLY_SECRET' } })
    expect(privateConfig['graphql-client'].clients.other.token.value).toBe('STRING_SECRET')
    expect(JSON.stringify(privateConfig)).not.toContain('CODEGEN_SECRET')
  })

  it('keeps server-only headers private for clients without a token', async () => {
    const { headers } = client()
    const { publicJson, privateConfig } = await loadRuntimeConfig(withClients({ default: { host, schema: './schema.graphql', headers } }))

    expect(publicJson).not.toMatch(/SECRET/)
    expect(privateConfig['graphql-client'].clients.default).toEqual({ headers: { serverOnly: { 'x-api-key': 'SERVER_ONLY_SECRET' } } })
  })

  it('keeps the token name and type public', async () => {
    const { publicConfig } = await loadRuntimeConfig(withClients({
      default: client({ token: { type: 'Token', name: 'X-Auth', value: 'TOKEN_SECRET' } })
    }))

    expect(publicConfig['graphql-client'].clients.default.token).toEqual({ type: 'Token', name: 'X-Auth' })
  })

  it('only exposes the token when `retainToken` is enabled', async () => {
    const { publicConfig, publicJson } = await loadRuntimeConfig(withClients({ default: client({ retainToken: true }) }))

    expect(publicConfig['graphql-client'].clients.default.token.value).toBe('TOKEN_SECRET')
    expect(publicJson).not.toContain('SERVER_ONLY_SECRET')
    expect(publicJson).not.toContain('CODEGEN_SECRET')
  })

  it.each([
    ['first', { broken: client({ host: '' }), valid: client() }],
    ['last', { valid: client(), broken: client({ host: '' }) }]
  ])('does not expose server-only values when the %s client is missing its host', async (_, clients) => {
    const { publicJson } = await loadRuntimeConfig(withClients(clients))

    expect(publicJson).not.toMatch(/SECRET/)
  })
})

it('preserves unrelated values within `runtimeConfig.public.gql`', async () => {
  const { publicConfig } = await loadRuntimeConfig({
    runtimeConfig: { public: { gql: { custom: 'value', clients: { default: client() } } } }
  })

  expect(publicConfig.gql.custom).toBe('value')
  expect(publicConfig.gql.clients.default.host).toBe(host)
})
