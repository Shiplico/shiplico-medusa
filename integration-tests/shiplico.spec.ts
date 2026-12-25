import { createHmac } from "node:crypto"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import { sendOrderToShiplicoWorkflow } from "../.medusa/server/src/workflows"
import { FakeShiplico, shiplicoOrder } from "./fake-shiplico"
import { capture, createAdmin, createShop, placeOrder, type Shop } from "./shop"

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
