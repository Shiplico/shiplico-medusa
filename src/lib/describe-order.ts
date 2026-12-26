import type { Article, OrderParams, Recipient } from "@shiplico/sdk"
import { readChoice } from "./pickup-point"

export const ORDER_FIELDS = [
  "id",
  "display_id",
  "email",
  "created_at",
  "metadata",
  "status",
  "shipping_address.*",
  "shipping_methods.name",
  "shipping_methods.data",
  "items.*",
  "items.variant.weight",
  "items.variant.hs_code",
  "items.variant.origin_country",
  "items.variant.product.weight",
  "items.variant.product.hs_code",
  "items.variant.product.origin_country",
  "currency_code",
  "total",
  "shipping_total",
  "shipping_tax_total",
]

type Customs = {
  weight?: number | null
  hs_code?: string | null
  origin_country?: string | null
}

type Item = {
  title?: string | null
  variant_sku?: string | null
  quantity: unknown
  total?: unknown
  tax_total?: unknown
  requires_shipping?: boolean | null
  variant?: (Customs & { product?: Customs | null }) | null
}

export type ShopOrder = {
  id: string
  display_id?: number | string | null
  email?: string | null
  created_at: string | Date
  status?: string
  payment_status?: string
  fulfillment_status?: string
  metadata?: Record<string, unknown> | null
  shipping_address?: Record<string, any> | null
  shipping_methods?:
    | ({ name?: string | null; data?: Record<string, unknown> | null } | null)[]
    | null
  items?: (Item | null)[] | null
  currency_code?: string | null
  shipping_total?: unknown
  shipping_tax_total?: unknown
}

/**
 * Tells whether the order is paid in full and waits for its parcel.
 */
export function isWaiting(order: ShopOrder): boolean {
  return (
    order.payment_status === "captured" &&
    order.fulfillment_status === "not_fulfilled" &&
    isShippable(order)
  )
}

export function isShippable(order: ShopOrder): boolean {
  return shippable(order).length > 0
}

/**
 * Describes an order of Medusa in the format of the API of Shiplico.
 */
export function describeOrder(order: ShopOrder): OrderParams {
  const choice = readChoice(order)
  const method = order.shipping_methods?.[0]

  return {
    reference: `#${order.display_id}`,
    // The merchant can give another name to the shipping option of a mode.
    deliveryMode: String(method?.data?.shiplico_delivery_mode ?? method?.name ?? ""),
    weight: weigh(order),
    placedAt: new Date(order.created_at).toISOString(),
    recipient: describeRecipient(order),
    articles: shippable(order).map(describeArticle),
    currency: order.currency_code?.toUpperCase() ?? null,
    shippingPrice:
      order.shipping_total === undefined
        ? null
        : cents(Number(order.shipping_total) - Number(order.shipping_tax_total ?? 0)),
    ...(choice && {
      pickupPoint: choice.point,
      pickupNetwork: choice.network,
    }),
  }
}

/**
 * Describes an article for the customs declaration, with its price after the discounts and without the taxes.
 */
function describeArticle(item: Item): Article {
  const { variant } = item
  const quantity = Number(item.quantity)
  const code = (variant?.hs_code || variant?.product?.hs_code || "").replace(
    /[\s.]/g,
    ""
  )

  return {
    name: item.title?.slice(0, 255) || "?",
    quantity,
    unitPrice: cents(
      (Number(item.total ?? 0) - Number(item.tax_total ?? 0)) / quantity
    ),
    reference: item.variant_sku?.slice(0, 190) || null,
    hsCode: /^(\d{6}|\d{8}|\d{10})$/.test(code) ? code : null,
    origin:
      (variant?.origin_country || variant?.product?.origin_country)?.toUpperCase() ||
      null,
  }
}

function cents(amount: number): number {
  return Math.max(0, Math.round(amount * 100))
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
