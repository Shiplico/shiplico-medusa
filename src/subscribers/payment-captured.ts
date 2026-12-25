import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { sendOrderToShiplicoWorkflow } from "../workflows/send-order"

export default async function paymentCaptured({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  const { data: payments } = await container
    .resolve(ContainerRegistrationKeys.QUERY)
    .graph({
      entity: "payment",
      fields: ["payment_collection.order.id"],
      filters: { id: data.id },
    })
  const orderId = payments[0]?.payment_collection?.order?.id
  // The payment is captured before the order exists when the provider captures it at once.
  if (orderId) {
    await sendOrderToShiplicoWorkflow(container).run({
      input: { order_id: orderId },
    })
  }
}

export const config: SubscriberConfig = {
  event: "payment.captured",
}
