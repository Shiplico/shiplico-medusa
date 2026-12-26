import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { getOrderDetailWorkflow } from "@medusajs/medusa/core-flows"
import { NotFoundError, type PickupPoint } from "@shiplico/sdk"
import { ORDER_FIELDS, type ShopOrder } from "../../../../../../lib/describe-order"
import {
  canChoose,
  describeSearch,
  PICKUP_POINT_KEY,
  type PickupChoice,
  readChoice,
  writeAddress,
} from "../../../../../../lib/pickup-point"
import { SHIPLICO_MODULE } from "../../../../../../modules/shiplico"
import { sendOrderToShiplicoWorkflow } from "../../../../../../workflows/send-order"

/**
 * Gives the points near the buyer. The identifier of the order protects it, as in the store API of Medusa.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const order = await readOrder(req)
  if (!canChoose(order)) {
    res.json({ status: "none" })
    return
  }

  const postalCode = readPostalCode(req.query.postalCode, order)
  let points: PickupPoint[]
  try {
    points = await search(req, order, postalCode)
  } catch (error) {
    // The delivery mode does not go to a pickup point.
    if (error instanceof NotFoundError) {
      res.json({ status: "none" })
      return
    }
    throw error
  }

  res.json({
    status: "choice",
    points: points.map((point) => ({
      id: point.id,
      name: point.name,
      address: writeAddress(point),
      latitude: point.latitude,
      longitude: point.longitude,
    })),
    postalCode,
    chosen: readChoice(order)?.label ?? null,
  })
}

/**
 * Saves the point of the buyer, then sends the order again.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const order = await readOrder(req)
  if (!canChoose(order) || !(await isOpen(req, order))) {
    refuse(res, 409, "The parcel is already being prepared.")
    return
  }

  const body = (req.body ?? {}) as { point?: unknown; postalCode?: unknown }
  // The browser of the buyer sends the number, so it must be one of the real points.
  const point = (
    await search(req, order, readPostalCode(body.postalCode, order))
  ).find(({ id }) => id === body.point)
  if (!point) {
    refuse(res, 422, "This pickup point does not exist here.")
    return
  }

  const choice: PickupChoice = {
    point: point.id,
    network: point.network,
    label: `${point.name}, ${writeAddress(point)}`,
  }
  await req.scope.resolve(Modules.ORDER).updateOrders(order.id, {
    metadata: { ...order.metadata, [PICKUP_POINT_KEY]: choice },
  })
  await sendOrderToShiplicoWorkflow(req.scope).run({
    input: { order_id: order.id },
  })

  res.json({ chosen: choice.label })
}

async function readOrder(req: MedusaRequest): Promise<ShopOrder> {
  const { result } = await getOrderDetailWorkflow(req.scope).run({
    input: { order_id: req.params.id, fields: ORDER_FIELDS },
  })

  return result as unknown as ShopOrder
}

function readPostalCode(value: unknown, order: ShopOrder): string {
  return (
    (typeof value === "string" && value.trim().slice(0, 20)) ||
    order.shipping_address?.postal_code ||
    ""
  )
}

async function search(
  req: MedusaRequest,
  order: ShopOrder,
  postalCode: string
): Promise<PickupPoint[]> {
  const shiplico = req.scope.resolve(SHIPLICO_MODULE)
  const params = describeSearch(order, postalCode, shiplico.weightUnit)

  return params ? await shiplico.listPickupPoints(params) : []
}

/**
 * An order in a batch or with a label does not change any more. An unpaid order is not in Shiplico yet.
 */
async function isOpen(req: MedusaRequest, order: ShopOrder): Promise<boolean> {
  try {
    const { status } = await req.scope
      .resolve(SHIPLICO_MODULE)
      .retrieveOrder(order.id)

    return ["pending", "ready", "blocked"].includes(status)
  } catch (error) {
    if (error instanceof NotFoundError) {
      return true
    }
    throw error
  }
}

function refuse(res: MedusaResponse, status: number, message: string) {
  res.status(status).json({ type: "not_allowed", message })
}
