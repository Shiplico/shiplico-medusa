import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { createStep, StepResponse } from "@medusajs/framework/workflows-sdk"
import { APIError, ConflictError, type OrderParams } from "@shiplico/sdk"
import { describeOrder, isWaiting, type ShopOrder } from "../../lib/describe-order"
import { SHIPLICO_MODULE } from "../../modules/shiplico"

export type SendOrderStepInput = {
  order: ShopOrder
  additions?: Partial<OrderParams>
}

export const sendOrderStepId = "send-order-to-shiplico-step"

export const sendOrderStep = createStep(
  // The interval moves the step to the background, so the checkout never waits for Shiplico.
  { name: sendOrderStepId, maxRetries: 12, retryInterval: 1800 },
  async ({ order, additions }: SendOrderStepInput, { container }) => {
    if (!isWaiting(order)) {
      return new StepResponse({ is_sent: false })
    }

    const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
    try {
      await container
        .resolve(SHIPLICO_MODULE)
        .sendOrder(order.id, { ...describeOrder(order), ...additions })
    } catch (error) {
      // The order is in a batch or has a label in Shiplico, so the change comes too late.
      if (error instanceof ConflictError) {
        return new StepResponse({ is_sent: false })
      }
      if (error instanceof APIError && error.status < 500 && error.status !== 429) {
        logger.error(`Shiplico refused the order ${order.id}: ${error.message}`)
        return StepResponse.permanentFailure(error.message)
      }
      throw error
    }

    return new StepResponse({ is_sent: true })
  }
)
