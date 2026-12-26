import { createHmac } from "node:crypto"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import { sendOrderToShiplicoWorkflow } from "../.medusa/server/src/workflows"
import {
  createApiKeysWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
} from "@medusajs/medusa/core-flows"
import { deliveryMode, FakeShiplico, shiplicoOrder } from "./fake-shiplico"
import {
  capture,
  createAdmin,
  createCalculatedOption,
  createCart,
  createShop,
  placeOrder,
  type Shop,
} from "./shop"

jest.setTimeout(120_000)

const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw"
const NUMBER = "1Z999AA10123456784"

let point: Record<string, string> = {}
sendOrderToShiplicoWorkflow.hooks.orderDescribed(async () => {
  const { StepResponse } = await import("@medusajs/framework/workflows-sdk")
  return new StepResponse(point)
})

medusaIntegrationTestRunner({
  cwd: __dirname,
  env: { SHIPLICO_API: FakeShiplico.url },
  testSuite: ({ api, getContainer, utils }) => {
    const shiplico = new FakeShiplico()
    let shop: Shop
    let orderId: string

    beforeAll(() => shiplico.start())
    afterAll(() => shiplico.stop())
    beforeEach(async () => {
      point = {}
      shiplico.reset()
      shop = await createShop(getContainer())
      orderId = await placeOrder(getContainer(), shop)
      await settle()
    })

    // The subscribers run after the answer of the workflow that emits the event.
    async function settle() {
      await new Promise((resolve) => setTimeout(resolve, 300))
      await utils.waitWorkflowExecutions()
    }

    async function order() {
      const { data } = await getContainer()
        .resolve(ContainerRegistrationKeys.QUERY)
        .graph({
          entity: "order",
          fields: ["display_id", "fulfillments.*", "fulfillments.labels.*"],
          filters: { id: orderId },
        })
      return data[0] as any
    }

    async function headers() {
      const { result: [key] } = await createApiKeysWorkflow(getContainer()).run({
        input: { api_keys: [{ title: "Shop", type: "publishable", created_by: "" }] },
      })
      await linkSalesChannelsToApiKeyWorkflow(getContainer()).run({
        input: { id: key.id, add: [shop.salesChannelId] },
      })
      return {
        headers: { "x-publishable-api-key": key.token },
        validateStatus: () => true,
      }
    }

    async function receive(type: string, data = {}, secret = SECRET) {
      const body = JSON.stringify({
        type,
        timestamp: new Date().toISOString(),
        data: {
          order: { id: orderId, reference: `#${(await order()).display_id}` },
          parcel: "K7M2PQ9XWA",
          trackingNumber: NUMBER,
          trackingUrl: `https://www.ups.com/track?tracknum=${NUMBER}`,
          trackingPage: null,
          isReturn: false,
          simulated: false,
          ...data,
        },
      })
      const timestamp = Math.floor(Date.now() / 1000)
      const signature = createHmac(
        "sha256",
        Buffer.from(secret.slice("whsec_".length), "base64")
      )
        .update(`msg_1.${timestamp}.${body}`)
        .digest("base64")
      const response = await api.post("/hooks/shiplico", body, {
        headers: {
          "Content-Type": "application/json",
          "Webhook-Id": "msg_1",
          "Webhook-Timestamp": String(timestamp),
          "Webhook-Signature": `v1,${signature}`,
        },
        validateStatus: () => true,
      })
      await settle()
      return response.status
    }

    it("sends the order when it is paid", async () => {
      expect(shiplico.calls).toEqual([])

      await capture(getContainer(), orderId)
      await settle()

      expect(shiplico.calls).toHaveLength(1)
      expect(shiplico.calls[0]).toMatchObject({
        method: "PUT",
        path: `/orders/${orderId}`,
        key: "Bearer test-key",
        body: {
          reference: `#${(await order()).display_id}`,
          deliveryMode: "Express delivery",
          weight: "800",
          weightUnit: "g",
          recipient: {
            name: "Alix Example",
            line1: "1 Test Street",
            postalCode: "78701",
            city: "Austin",
            state: "TX",
            country: "US",
            phone: "+15125550100",
            email: "buyer@example.com",
          },
        },
      })
    })

    it("sends the pickup point given by the project", async () => {
      point = { pickupPoint: "012345", pickupNetwork: "mondial_relay" }
      await capture(getContainer(), orderId)
      await settle()

      expect(shiplico.calls[0].body).toMatchObject(point)
    })

    describe("the delivery modes of the checkout", () => {
      it("shows the price of the cart, then sends the name of the mode", async () => {
        const mode = deliveryMode("Tracked delivery", 990)
        shiplico.modes = [mode]
        await receive("delivery_modes.updated")
        const option = await createCalculatedOption(getContainer(), shop, mode.id)
        const cart = await createCart(getContainer(), shop)
        const options = await headers()

        const { data } = await api.post(
          `/store/shipping-options/${option}/calculate`,
          { cart_id: cart },
          options
        )
        expect(data.shipping_option).toMatchObject({ amount: 9.9, is_tax_inclusive: true })

        shiplico.modes = [deliveryMode("Tracked delivery", 1290)]
        await receive("delivery_modes.updated")
        orderId = await placeOrder(getContainer(), { ...shop, shippingOptionId: option })
        await capture(getContainer(), orderId)
        await settle()
        expect(shiplico.calls.at(-1)!.body).toMatchObject({
          deliveryMode: "Tracked delivery",
          shippingPrice: 1290,
        })
      })

      it("refuses a cart that is too heavy, and leaves the cart usable", async () => {
        const mode = deliveryMode("Tracked delivery", 990)
        shiplico.modes = [mode]
        await receive("delivery_modes.updated")
        const option = await createCalculatedOption(getContainer(), shop, mode.id)
        const options = await headers()
        const heavy = await createCart(getContainer(), shop, 3)

        const { data } = await api.post(
          `/store/shipping-options/${option}/calculate`,
          { cart_id: heavy },
          options
        )
        expect(data.shipping_option.amount).toBeUndefined()
        const refusal = await api.post(
          `/store/carts/${heavy}/shipping-methods`,
          { option_id: option },
          options
        )
        expect(refusal.status).toBe(400)

        const cart = await createCart(getContainer(), shop)
        await api.post(`/store/carts/${cart}/shipping-methods`, { option_id: option }, options)
        const { data: added } = await api.post(
          `/store/carts/${cart}/line-items`,
          { variant_id: shop.variantId, quantity: 1 },
          options
        )
        expect(added.cart.items[0].quantity).toBe(3)
        expect(added.cart.shipping_methods).toEqual([])
      })
    })

    describe("the pickup points of the buyer", () => {
      const relay = {
        id: "066974",
        network: "mondial_relay",
        name: "Corner Shop",
        address: "8 Test Street",
        postalCode: "78701",
        city: "Austin",
        latitude: 30.27,
        longitude: -97.74,
      }

      it("shows the points, then sends the choice", async () => {
        const url = `/store/shiplico/orders/${orderId}/pickup-points`
        await capture(getContainer(), orderId)
        await settle()
        shiplico.reset()
        const options = await headers()

        shiplico.answers = [{ status: 200, body: { member: [relay], totalItems: 1 } }]
        const { data } = await api.get(url, options)
        expect(data).toMatchObject({ status: "choice", postalCode: "78701", chosen: null })
        expect(data.points[0].address).toBe("8 Test Street, 78701 Austin")
        expect(shiplico.calls[0].path).toContain("weight=800")

        shiplico.answers = [
          { status: 200, body: shiplicoOrder() },
          { status: 200, body: { member: [relay], totalItems: 1 } },
        ]
        const answer = await api.post(url, { point: relay.id }, options)
        await settle()
        expect(answer.data).toEqual({ chosen: "Corner Shop, 8 Test Street, 78701 Austin" })
        expect(shiplico.calls.at(-1)).toMatchObject({
          method: "PUT",
          body: { pickupPoint: "066974", pickupNetwork: "mondial_relay" },
        })
      })

      it("shows nothing for a home delivery", async () => {
        shiplico.answers = [{ status: 404 }]
        const { data } = await api.get(
          `/store/shiplico/orders/${orderId}/pickup-points`,
          await headers()
        )
        expect(data).toEqual({ status: "none" })
      })

      it("refuses an unknown point and a late choice", async () => {
        const url = `/store/shiplico/orders/${orderId}/pickup-points`
        const options = await headers()

        shiplico.answers = [{ status: 404 }, { status: 200, body: { member: [relay], totalItems: 1 } }]
        expect((await api.post(url, { point: "000001" }, options)).status).toBe(422)

        shiplico.answers = [{ status: 200, body: shiplicoOrder({ status: "labelled" }) }]
        expect((await api.post(url, { point: relay.id }, options)).status).toBe(409)
      })
    })

    it("accepts that the order already has a label in Shiplico", async () => {
      shiplico.answers = [{ status: 409 }]
      await capture(getContainer(), orderId)
      await settle()

      expect(shiplico.calls).toHaveLength(1)
    })

    it("ships the order with the tracking number, once", async () => {
      expect(await receive("label.created")).toBe(204)
      expect(await receive("label.created")).toBe(204)

      const { fulfillments } = await order()
      expect(fulfillments).toHaveLength(1)
      expect(fulfillments[0].shipped_at).toBeTruthy()
      expect(fulfillments[0].labels).toMatchObject([
        {
          tracking_number: NUMBER,
          tracking_url: `https://www.ups.com/track?tracknum=${NUMBER}`,
        },
      ])
    })

    it.each([
      ["a specimen", "label.created", { simulated: true }],
      ["a return", "return.created", { isReturn: true }],
      ["another shop", "label.created", { order: { id: "1", reference: "#1" } }],
      ["a test", "ping", {}],
    ])("does not ship the order for %s", async (_, type, data) => {
      expect(await receive(type, data)).toBe(204)

      expect((await order()).fulfillments).toEqual([])
    })

    it("refuses a wrong signature", async () => {
      expect(await receive("label.created", {}, "whsec_d3Jvbmc=")).toBe(401)

      expect((await order()).fulfillments).toEqual([])
    })

    it("gives the state of the order to the admin", async () => {
      const headers = await createAdmin(getContainer())
      const problem = {
        code: "phone_missing",
        field: "Phone",
        expected: "A number that works",
        action: "Ask the buyer for the number.",
        blocking: true,
      }
      shiplico.answers = [
        {
          status: 200,
          body: shiplicoOrder({ status: "blocked", problems: [problem] }),
        },
        { status: 404 },
      ]
      const path = `/admin/shiplico/orders/${orderId}`

      expect((await api.get(path, { headers })).data).toEqual({
        shiplico_order: { status: "blocked", problems: [problem] },
      })
      expect((await api.get(path, { headers })).data).toEqual({
        shiplico_order: null,
      })
    })

    it("sends the order again when the merchant asks", async () => {
      await capture(getContainer(), orderId)
      await settle()
      const headers = await createAdmin(getContainer())
      const response = await api.post(
        `/admin/shiplico/orders/${orderId}`,
        {},
        { headers }
      )
      await settle()

      expect(response.status).toBe(202)
      expect(shiplico.calls).toHaveLength(2)
    })

    it("refuses the admin routes without a user", async () => {
      const response = await api.get(`/admin/shiplico/orders/${orderId}`, {
        validateStatus: () => true,
      })

      expect(response.status).toBe(401)
    })
  },
})
