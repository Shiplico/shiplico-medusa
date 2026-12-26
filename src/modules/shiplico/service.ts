import { MedusaError } from "@medusajs/framework/utils"
import {
  constructEvent,
  Shiplico,
  type Order,
  type OrderParams,
  type PickupPoint,
  type PickupPointListParams,
  type WebhookEvent,
  type WebhookHeaders,
} from "@shiplico/sdk"
import { deliveryModes } from "../../lib/delivery-modes"
import type { WeightUnit } from "../../lib/weight"

export type ShiplicoPluginOptions = {
  /** The key of the shop. */
  apiKey: string
  /** The secret of the webhook address. It starts with "whsec_". */
  webhookSecret?: string
  /** Medusa has no unit of weight. Without this option, Shiplico uses the unit of its settings. */
  weightUnit?: WeightUnit
  /** Another address of the API, for your tests. */
  apiUrl?: string
}

export default class ShiplicoModuleService {
  protected readonly client: Shiplico
  protected readonly options: ShiplicoPluginOptions

  constructor(_: Record<string, unknown>, options: ShiplicoPluginOptions) {
    if (!options?.apiKey) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        'The Shiplico plugin needs the option "apiKey".'
      )
    }
    this.options = options
    this.client = new Shiplico({
      apiKey: options.apiKey,
      baseUrl: options.apiUrl,
    })
  }

  async sendOrder(id: string, order: OrderParams): Promise<Order> {
    return await this.client.orders.send(id, {
      weightUnit: this.options.weightUnit,
      ...order,
    })
  }

  async retrieveOrder(id: string): Promise<Order> {
    return await this.client.orders.retrieve(id)
  }

  get weightUnit(): ShiplicoPluginOptions["weightUnit"] {
    return this.options.weightUnit
  }

  async listPickupPoints(params: PickupPointListParams): Promise<PickupPoint[]> {
    return await this.client.pickupPoints.list(params)
  }

  /**
   * Reads the modes that the fulfillment provider shows at the checkout again.
   */
  async refreshDeliveryModes(): Promise<void> {
    await deliveryModes(this.options).refresh()
  }

  /**
   * Checks the signature of a message, then reads it.
   */
  readEvent(body: string | Buffer, headers: WebhookHeaders): WebhookEvent {
    return constructEvent(body, headers, this.options.webhookSecret ?? "")
  }
}
