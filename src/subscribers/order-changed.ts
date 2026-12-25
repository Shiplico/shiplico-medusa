import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { sendOrderToShiplicoWorkflow } from "../workflows/send-order"

export default async function orderChanged({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  await sendOrderToShiplicoWorkflow(container).run({
    input: { order_id: data.id },
  })
}

export const config: SubscriberConfig = {
  event: ["order.placed", "order.updated"],
}
