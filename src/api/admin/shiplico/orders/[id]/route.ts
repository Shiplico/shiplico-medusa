import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { NotFoundError } from "@shiplico/sdk"
import { SHIPLICO_MODULE } from "../../../../../modules/shiplico"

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
