import type { DeliveryMode } from "@shiplico/sdk"
import { priceOfCart } from "../delivery-modes"

const mode = {
  currency: "EUR",
  freeFrom: 6000,
  prices: [
    { country: "DE", maxWeight: 1000, amount: 990 },
    { country: "DE", maxWeight: 5000, amount: 1490 },
  ],
} as DeliveryMode

function cart(changes = {}) {
  return {
    currency_code: "eur",
    shipping_address: { country_code: "de", postal_code: "10115" },
    items: [
      { quantity: 2, unit_price: 20, variant: { weight: 0.4 } },
      { quantity: 1, unit_price: 5, requires_shipping: false, variant: { weight: 9 } },
    ],
    ...changes,
  }
}

describe("the price of a cart", () => {
  it.each([
    ["a cart", {}, 990],
    ["the weight of the product", { items: [{ quantity: 2, unit_price: 1, product: { weight: 1 } }] }, 1490],
    ["an expensive cart", { items: [{ quantity: 3, unit_price: 20, variant: { weight: 1 } }] }, 0],
    ["a heavy cart", { items: [{ quantity: 6, unit_price: 1, variant: { weight: 1 } }] }, null],
    ["another currency", { currency_code: "usd" }, null],
    ["another country", { shipping_address: { country_code: "ch" } }, null],
    ["no address", { shipping_address: null }, null],
  ])("reads %s", (_, changes, price) => {
    expect(priceOfCart(mode, cart(changes), "kg")).toBe(price)
  })
})
