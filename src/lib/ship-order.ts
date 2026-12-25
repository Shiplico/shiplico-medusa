import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import {
  createOrderFulfillmentWorkflow,
  createOrderShipmentWorkflow,
} from "@medusajs/medusa/core-flows"
import type { ParcelEventData } from "@shiplico/sdk"

type Fulfillment = {
  id: string
  shipped_at?: string | Date | null
  canceled_at?: string | Date | null
  labels?: { tracking_number: string }[] | null
}

/**
 * Creates the fulfillment if the order has none, then its shipment with the tracking number.
 */
export async function shipOrder(
  container: MedusaContainer,
  parcel: ParcelEventData
): Promise<void> {
  // Shiplico can send the same message twice.
  await container
    .resolve(Modules.LOCKING)
    .execute(`shiplico:${parcel.order.id}`, async () => {
      const order = await retrieveOrder(container, parcel.order.id)
      // Another shop can use the same key.
      if (!order || `#${order.display_id}` !== parcel.order.reference) {
        return
      }

      const number = parcel.trackingNumber!
      const fulfillments = order.fulfillments.filter((f) => !f.canceled_at)
      if (
        fulfillments.some((fulfillment) =>
          fulfillment.labels?.some((label) => label.tracking_number === number)
        )
      ) {
        return
      }

      const items = order.items.map(({ id, quantity }) => ({
        id,
        quantity: Number(quantity),
      }))
      let waiting = fulfillments.find((fulfillment) => !fulfillment.shipped_at)
      if (!waiting) {
        if (fulfillments.length > 0) {
          container
            .resolve(ContainerRegistrationKeys.LOGGER)
            .warn(
              `The order ${order.id} has nothing left to ship, so the number ${number} stays in Shiplico.`
            )
          return
        }
        const { result } = await createOrderFulfillmentWorkflow(container).run({
          input: { order_id: order.id, items },
        })
        waiting = result as Fulfillment
      }

      await createOrderShipmentWorkflow(container).run({
        input: {
          order_id: order.id,
          fulfillment_id: waiting.id,
          items,
          labels: [
            {
              tracking_number: number,
              tracking_url: parcel.trackingPage ?? parcel.trackingUrl ?? "",
              // The label stays in Shiplico, because it shows the address of the buyer.
              label_url: "",
            },
          ],
        },
      })
    })
}

async function retrieveOrder(container: MedusaContainer, id: string) {
  const { data } = await container
    .resolve(ContainerRegistrationKeys.QUERY)
    .graph({
      entity: "order",
      fields: [
        "id",
        "display_id",
        "items.*",
        "fulfillments.id",
        "fulfillments.shipped_at",
        "fulfillments.canceled_at",
        "fulfillments.labels.tracking_number",
      ],
      filters: { id },
    })
  const order = data[0]

  return (
    order && {
      id: order.id,
      display_id: order.display_id,
      items: (order.items ?? []).filter(
        (item): item is NonNullable<typeof item> =>
          !!item && item.requires_shipping !== false
      ),
      fulfillments: (order.fulfillments ?? []) as Fulfillment[],
    }
  )
}
