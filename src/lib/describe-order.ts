import type { OrderParams, Recipient } from "@shiplico/sdk"

export const ORDER_FIELDS = [
  "id",
  "display_id",
  "email",
  "created_at",
  "metadata",
  "shipping_address.*",
  "shipping_methods.name",
  "items.*",
  "items.variant.weight",
  "items.variant.product.weight",
]

type Item = {
  quantity: unknown
  requires_shipping?: boolean | null
  variant?: {
    weight?: number | null
    product?: { weight?: number | null } | null
  } | null
}

export type ShopOrder = {
  id: string
  display_id?: number | string | null
  email?: string | null
  created_at: string | Date
  payment_status?: string
  fulfillment_status?: string
  metadata?: Record<string, unknown> | null
  shipping_address?: Record<string, any> | null
  shipping_methods?: ({ name?: string | null } | null)[] | null
  items?: (Item | null)[] | null
}

/**
 * Tells whether the order is paid in full and waits for its parcel.
 */
export function isWaiting(order: ShopOrder): boolean {
  return (
    order.payment_status === "captured" &&
    order.fulfillment_status === "not_fulfilled" &&
    shippable(order).length > 0
  )
}

/**
 * Describes an order of Medusa in the format of the API of Shiplico.
 */
export function describeOrder(order: ShopOrder): OrderParams {
  return {
    reference: `#${order.display_id}`,
    deliveryMode: order.shipping_methods?.[0]?.name ?? "",
    weight: weigh(order),
    placedAt: new Date(order.created_at).toISOString(),
    recipient: describeRecipient(order),
  }
}

function shippable(order: ShopOrder): Item[] {
  return (order.items ?? []).filter(
    (item): item is Item => !!item && item.requires_shipping !== false
  )
}

/**
 * Adds the weights of the items. One unknown weight makes the total unknown, never too low.
 */
function weigh(order: ShopOrder): string | null {
  let total = 0
  for (const item of shippable(order)) {
    const weight = Number(
      item.variant?.weight ?? item.variant?.product?.weight ?? 0
    )
    if (!(weight > 0)) {
      return null
    }
    total += weight * Number(item.quantity)
  }

  return total > 0 ? String(Number(total.toFixed(6))) : null
}

function describeRecipient(order: ShopOrder): Recipient {
  const address = order.shipping_address ?? {}
  const country = address.country_code?.toUpperCase()

  return {
    name:
      [address.first_name, address.last_name].filter(Boolean).join(" ") || null,
    company: address.company || null,
    line1: address.address_1 || null,
    line2: address.address_2 || null,
    postalCode: address.postal_code || null,
    city: address.city || null,
    // Some shops write "us-ny" and others "NY".
    state: ["US", "CA"].includes(country)
      ? address.province?.split("-").pop().toUpperCase() || null
      : null,
    country: country || null,
    phone: address.phone || null,
    email: order.email || null,
  }
}
