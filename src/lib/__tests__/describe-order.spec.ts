import { describeOrder, isWaiting, type ShopOrder } from "../describe-order"

function order(changes: Partial<ShopOrder> = {}): ShopOrder {
  return {
    id: "order_1",
    display_id: 7,
    created_at: "2026-12-25T10:00:00.000Z",
    payment_status: "captured",
    fulfillment_status: "not_fulfilled",
    items: [{ quantity: 2, variant: { weight: 0.8 } }],
    ...changes,
  }
}

describe("isWaiting", () => {
  it("accepts a paid order that waits for its parcel", () => {
    expect(isWaiting(order())).toBe(true)
  })

  it.each<[string, Partial<ShopOrder>]>([
    ["is not paid", { payment_status: "authorized" }],
    ["is paid in part", { payment_status: "partially_captured" }],
    ["is fulfilled", { fulfillment_status: "fulfilled" }],
    ["is a download", { items: [{ quantity: 1, requires_shipping: false }] }],
  ])("refuses an order that %s", (_, changes) => {
    expect(isWaiting(order(changes))).toBe(false)
  })
})

describe("describeOrder", () => {
  it("adds the weights of the variants, or the ones of the products", () => {
    const items = [
      { quantity: 3, variant: { weight: 0.1, product: { weight: 9 } } },
      { quantity: 1, variant: { weight: null, product: { weight: 0.5 } } },
      { quantity: 1, requires_shipping: false },
    ]

    expect(describeOrder(order({ items })).weight).toBe("0.8")
  })

  it("describes the articles for customs", () => {
    const items = [
      {
        title: "Soap",
        variant_sku: "SOAP",
        quantity: 2,
        total: 15.6,
        tax_total: 2.6,
        variant: { weight: 0.1, product: { hs_code: "3401.11", origin_country: "fr" } },
      },
      { title: "Guide", quantity: 1, requires_shipping: false },
    ]
    const totals = { currency_code: "eur", shipping_total: 15.48, shipping_tax_total: 2.58 }

    expect(describeOrder(order({ items, ...totals }))).toMatchObject({
      articles: [
        { name: "Soap", quantity: 2, unitPrice: 650, reference: "SOAP", hsCode: "340111", origin: "FR" },
      ],
      currency: "EUR",
      shippingPrice: 1290,
    })
  })

  it("never invents a weight", () => {
    const items = [
      { quantity: 1, variant: { weight: 1 } },
      { quantity: 1, variant: null },
    ]

    expect(describeOrder(order({ items })).weight).toBeNull()
  })

  it.each([
    ["us", "us-ny", "NY"],
    ["ca", "QC", "QC"],
    ["fr", "Normandie", null],
  ])("gives the state of %s", (country_code, province, state) => {
    const shipping_address = { country_code, province }

    expect(describeOrder(order({ shipping_address })).recipient?.state).toBe(state)
  })
})
