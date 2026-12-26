import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { SHIPLICO_MODULE } from "../modules/shiplico"

export default async function deliveryModesUpdated({ container }: SubscriberArgs) {
  await container.resolve(SHIPLICO_MODULE).refreshDeliveryModes()
}

export const config: SubscriberConfig = {
  event: "shiplico.delivery_modes.updated",
}
