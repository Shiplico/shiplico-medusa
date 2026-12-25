import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { SignatureVerificationError, type WebhookEvent } from "@shiplico/sdk"
import { SHIPLICO_MODULE } from "../../../modules/shiplico"

/**
 * Puts each message of Shiplico on the event bus, because Shiplico waits for the answer for 5 seconds only.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  let event: WebhookEvent
  try {
    event = req.scope
      .resolve(SHIPLICO_MODULE)
      .readEvent((req.rawBody as Buffer | undefined) ?? "", req.headers)
  } catch (error) {
    if (error instanceof SignatureVerificationError) {
      res.status(401).json({ type: "unauthorized", message: error.message })
      return
    }
    throw error
  }

  await req.scope
    .resolve(Modules.EVENT_BUS)
    .emit({ name: `shiplico.${event.type}`, data: event.data })
  res.sendStatus(204)
}
