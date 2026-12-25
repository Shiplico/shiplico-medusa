import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { NotFoundError } from "@shiplico/sdk"
import { SHIPLICO_MODULE } from "../../../../../modules/shiplico"
import { sendOrderToShiplicoWorkflow } from "../../../../../workflows/send-order"

/**
 * Gives the state of the order in Shiplico.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const { status, problems } = await req.scope
      .resolve(SHIPLICO_MODULE)
      .retrieveOrder(req.params.id)
    res.json({ shiplico_order: { status, problems } })
  } catch (error) {
    if (error instanceof NotFoundError) {
      res.json({ shiplico_order: null })
      return
    }
    throw error
  }
}

/**
 * Sends the order again.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  await sendOrderToShiplicoWorkflow(req.scope).run({
    input: { order_id: req.params.id },
  })
  res.sendStatus(202)
}
