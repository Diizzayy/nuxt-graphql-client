import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll } from 'vitest'

const data = {
  launches: Array.from({ length: 10 }, (_, i) => ({ id: `${i}`, mission_name: `Starlink ${i}` })),
  company: { name: 'SpaceX' }
}

export async function mockSpaceX() {
  const server = createServer((req, res) => {
    req.resume()
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ data }))
  })

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  afterAll(() => { server.close() })

  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}
