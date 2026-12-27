import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import type { ParcelEventData } from "@shiplico/sdk"
import { shipOrder } from "../lib/ship-order"

export default async function labelCreated({
  event: { data },
  container,
}: SubscriberArgs<ParcelEventData>) {
  if (!data.isReturn && data.trackingNumber) {
    await shipOrder(container, data)
  }
}

export const config: SubscriberConfig = {
  event: "shiplico.label.created",
}
