import {
  createHook,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import { getOrderDetailWorkflow } from "@medusajs/medusa/core-flows"
import { ORDER_FIELDS, type ShopOrder } from "../lib/describe-order"
import { sendOrderStep, type SendOrderStepInput } from "./steps/send-order"

export type SendOrderToShiplicoInput = {
  order_id: string
}

export const sendOrderToShiplicoWorkflowId = "send-order-to-shiplico"

/**
 * Sends an order to Shiplico if it is paid and not fulfilled. Sending the same order twice only updates it.
 */
export const sendOrderToShiplicoWorkflow = createWorkflow(
  sendOrderToShiplicoWorkflowId,
  (input: SendOrderToShiplicoInput) => {
    const order = getOrderDetailWorkflow.runAsStep({
      input: { order_id: input.order_id, fields: ORDER_FIELDS },
    }) as unknown as ShopOrder

    // The project of the merchant can change every field here, for example with its own pickup points.
    const orderDescribed = createHook("orderDescribed", { order })
    const additions = orderDescribed.getResult() as SendOrderStepInput["additions"]

    return new WorkflowResponse(sendOrderStep({ order, additions }), {
      hooks: [orderDescribed],
    })
  }
)
