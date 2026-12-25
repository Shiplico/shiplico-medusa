import { createServer, type Server } from "node:http"

type Call = { method: string; path: string; key?: string; body: any }
type Answer = { status: number; body?: unknown }

const PORT = 8987

/**
 * Answers in place of Shiplico and remembers the calls.
 */
export class FakeShiplico {
  static readonly url = `http://localhost:${PORT}`
  calls: Call[] = []
  answers: Answer[] = []
  private server?: Server

  async start(): Promise<void> {
    this.server = createServer((request, response) => {
      const chunks: Buffer[] = []
      request.on("data", (chunk) => chunks.push(chunk))
      request.on("end", () => {
        const text = Buffer.concat(chunks).toString()
        this.calls.push({
          method: request.method!,
          path: request.url!,
          key: request.headers.authorization,
          body: text ? JSON.parse(text) : undefined,
        })
        const { status, body } = this.answers.shift() ?? {
          status: 200,
          body: shiplicoOrder(),
        }
        response.writeHead(status, { "Content-Type": "application/ld+json" })
        response.end(body ? JSON.stringify(body) : undefined)
      })
    })
    await new Promise<void>((resolve) => this.server!.listen(PORT, resolve))
  }

  async stop(): Promise<void> {
    await new Promise((resolve) => this.server?.close(resolve))
  }

  reset(): void {
    this.calls = []
    this.answers = []
  }
}

export function shiplicoOrder(changes: Record<string, unknown> = {}) {
  return {
    id: "order_1",
    reference: "#1",
    status: "ready",
    problems: [],
    parcels: [],
    placedAt: "2026-12-25T10:00:00+00:00",
    importedAt: "2026-12-25T10:00:00+00:00",
    ...changes,
  }
}
