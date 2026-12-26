import type { PickupPoint, PickupPointListParams } from "@shiplico/sdk"
import { describeOrder, isShippable, type ShopOrder } from "./describe-order"

/** Where the metadata of the order keeps the choice of the buyer. */
export const PICKUP_POINT_KEY = "shiplico_pickup_point"

export type PickupChoice = {
  point: string
  network: string
  /** The name and the address of the point. */
  label: string
}

const GRAMS = { kg: 1000, g: 1, lb: 453.59237, oz: 28.349523125 }

export function readChoice(order: ShopOrder): PickupChoice | null {
  const choice = order.metadata?.[PICKUP_POINT_KEY] as PickupChoice | undefined

  return choice?.point && choice.network && choice.label ? choice : null
}

/**
 * Tells whether the parcel can still go to another point.
 */
export function canChoose(order: ShopOrder): boolean {
  return (
    order.fulfillment_status === "not_fulfilled" &&
    order.status !== "canceled" &&
    isShippable(order)
  )
}

/**
 * Gives the search near the buyer, or nothing when the address is not complete.
 */
export function describeSearch(
  order: ShopOrder,
  postalCode: string,
  weightUnit?: keyof typeof GRAMS
): PickupPointListParams | null {
  const { deliveryMode, recipient, weight } = describeOrder(order)
  if (!deliveryMode || !recipient?.country || !postalCode) {
    return null
  }

  return {
    deliveryMode,
    country: recipient.country,
    postalCode,
    // The city belongs to the postal code of the order only.
    city:
      postalCode === recipient.postalCode
        ? (recipient.city ?? undefined)
        : undefined,
    weight:
      weight && weightUnit
        ? Math.min(999_999, Math.ceil(Number(weight) * GRAMS[weightUnit]))
        : undefined,
  }
}

export function writeAddress(point: PickupPoint): string {
  return `${point.address}, ${point.postalCode} ${point.city}`
}
