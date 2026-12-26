import type { ShopOrder } from "../describe-order"
import { describeOrder } from "../describe-order"
import { canChoose, describeSearch } from "../pickup-point"

const order: ShopOrder = {
  id: "order_1",
  created_at: "2026-12-25T10:00:00.000Z",
  fulfillment_status: "not_fulfilled",
  shipping_methods: [{ name: "Pickup point" }],
  shipping_address: { country_code: "fr", postal_code: "75014", city: "Paris" },
  items: [{ quantity: 2, variant: { weight: 0.5 } }],
}

describe("describeSearch", () => {
  it("searches near the buyer", () => {
    expect(describeSearch(order, "75014", "kg")).toEqual({
      deliveryMode: "Pickup point",
      country: "FR",
      postalCode: "75014",
      city: "Paris",
      weight: 1000,
    })
  })

  it("forgets the city of the order for a search elsewhere", () => {
    expect(describeSearch(order, "69001", "kg")?.city).toBeUndefined()
  })

  it("never guesses the unit of the weight", () => {
    expect(describeSearch(order, "75014")?.weight).toBeUndefined()
  })
})

describe("canChoose", () => {
  it("refuses an order that is canceled or shipped", () => {
    expect(canChoose(order)).toBe(true)
    expect(canChoose({ ...order, status: "canceled" })).toBe(false)
    expect(canChoose({ ...order, fulfillment_status: "shipped" })).toBe(false)
  })
})

describe("describeOrder", () => {
  it("sends the point of the buyer", () => {
    const metadata = {
      shiplico_pickup_point: {
        point: "066974",
        network: "mondial_relay",
        label: "Corner Shop",
      },
    }

    expect(describeOrder({ ...order, metadata })).toMatchObject({
      pickupPoint: "066974",
      pickupNetwork: "mondial_relay",
    })
  })
})
