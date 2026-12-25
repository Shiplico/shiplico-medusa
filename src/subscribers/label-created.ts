import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import type { ParcelEventData } from "@shiplico/sdk"
import { shipOrder } from "../lib/ship-order"

export default async function labelCreated({
  event: { data },
  container,
}: SubscriberArgs<ParcelEventData>) {
  // The number of a specimen does not exist at the carrier.
  if (!data.simulated && !data.isReturn && data.trackingNumber) {
    await shipOrder(container, data)
  }
}

export const config: SubscriberConfig = {
  event: "shiplico.label.created",
}
