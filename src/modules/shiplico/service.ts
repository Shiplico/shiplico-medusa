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

export type ShiplicoPluginOptions = {
  /** The key of the shop. */
  apiKey: string
  /** The secret of the webhook address. It starts with "whsec_". */
  webhookSecret?: string
  /** Medusa has no unit of weight. Without this option, Shiplico uses the unit of its settings. */
  weightUnit?: "kg" | "g" | "lb" | "oz"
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
   * Checks the signature of a message, then reads it.
   */
  readEvent(body: string | Buffer, headers: WebhookHeaders): WebhookEvent {
    return constructEvent(body, headers, this.options.webhookSecret ?? "")
  }
}
