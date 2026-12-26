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
  /** The modes have their own answer, because Medusa reads them when it starts. */
  modes: ReturnType<typeof deliveryMode>[] = []
  private server?: Server

  async start(): Promise<void> {
    this.server = createServer((request, response) => {
      const chunks: Buffer[] = []
      request.on("data", (chunk) => chunks.push(chunk))
      request.on("end", () => {
        if (request.url === "/delivery-modes") {
          response.writeHead(200, { "Content-Type": "application/ld+json" })
          response.end(JSON.stringify({ member: this.modes, totalItems: this.modes.length }))
          return
        }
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

export function deliveryMode(name: string, amount: number) {
  return {
    id: "01a2b37d-e983-759f-9665-cf30719afbec",
    name,
    description: "2 working days",
    carrier: "ups",
    carrierName: "UPS",
    service: "ups_standard",
    currency: "USD",
    prices: [{ country: "US", maxWeight: 1000, amount }],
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
