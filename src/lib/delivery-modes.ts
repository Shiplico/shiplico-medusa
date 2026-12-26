import { DeliveryModeCache, priceOf, Shiplico, type DeliveryMode } from "@shiplico/sdk"
import { GRAMS, type WeightUnit } from "./weight"

/** The module and the fulfillment provider have two containers, so they share the copies here. */
const caches = new Map<string, DeliveryModeCache>()

export function deliveryModes(options: {
  apiKey: string
  apiUrl?: string
}): DeliveryModeCache {
  const key = `${options.apiUrl} ${options.apiKey}`
  let cache = caches.get(key)
  if (!cache) {
    cache = new DeliveryModeCache(
      new Shiplico({ apiKey: options.apiKey, baseUrl: options.apiUrl })
    )
    caches.set(key, cache)
  }

  return cache
}

type CartItem = {
  quantity?: unknown
  unit_price?: unknown
  requires_shipping?: boolean | null
  variant?: { weight?: number | null } | null
  product?: { weight?: number | null } | null
}

export type ShopCart = {
  currency_code?: string | null
  items?: CartItem[] | null
  shipping_address?: { country_code?: string | null; postal_code?: string | null } | null
}

/**
 * Gives what the buyer pays, in cents, or nothing when the mode does not fit the cart.
 */
export function priceOfCart(
  mode: DeliveryMode,
  cart: ShopCart,
  unit: WeightUnit
): number | null {
  const country = cart.shipping_address?.country_code
  if (!country || mode.currency !== cart.currency_code?.toUpperCase()) {
    return null
  }

  let weight = 0
  let goods = 0
  for (const item of cart.items ?? []) {
    const quantity = Number(item.quantity)
    goods += Number(item.unit_price ?? 0) * quantity
    if (item.requires_shipping !== false) {
      weight += Number(item.variant?.weight ?? item.product?.weight ?? 0) * quantity
    }
  }

  return priceOf(mode, {
    country,
    postalCode: cart.shipping_address?.postal_code ?? undefined,
    weight: weight * GRAMS[unit],
    goods: Math.round(goods * 100),
  })
}
