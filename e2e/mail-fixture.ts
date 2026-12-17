// A loopback stand-in for the Resend HTTP API, the one external service the
// guest journeys reach. The server's real Resend client sends to it through
// RESEND_BASE_URL; each message is appended to an outbox file the specs read.
// Only the outbound network edge is replaced: the app's routes, procedures
// and email queue all run as in production.
import { appendFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'

export type SentEmail = {
  from: string
  to: string[]
  subject: string
}

export async function startMailFixture(outbox: string) {
  writeFileSync(outbox, '')
  const server = createServer((request, response) => {
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.on('end', () => {
      if (request.method !== 'POST' || request.url !== '/emails') {
        response.writeHead(404, { 'content-type': 'application/json' })
        response.end(JSON.stringify({ message: 'Not found' }))
        return
      }
      const body = JSON.parse(Buffer.concat(chunks).toString()) as SentEmail
      appendFileSync(
        outbox,
        JSON.stringify({
          from: body.from,
          to: [body.to].flat(),
          subject: body.subject
        }) + '\n'
      )
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ id: randomUUID() }))
    })
  })
  await new Promise<void>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve())
  )
  const { port } = server.address() as { port: number }
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve()))
  }
}
