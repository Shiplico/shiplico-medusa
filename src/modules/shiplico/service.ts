import { MedusaError } from "@medusajs/framework/utils"
import {
  constructEvent,
  Shiplico,
  type Order,
  type OrderParams,
  type WebhookEvent,
  type WebhookHeaders,
} from "@shiplico/sdk"

export type ShiplicoPluginOptions = {
  /** The key of the shop. */
  apiKey: string
  /** The address of Shiplico, with "api." in front of its name. */
  apiUrl: string
  /** The secret of the webhook address. It starts with "whsec_". */
  webhookSecret?: string
  /** Medusa has no unit of weight. Without this option, Shiplico uses the unit of its settings. */
  weightUnit?: "kg" | "g" | "lb" | "oz"
}

export default class ShiplicoModuleService {
  protected readonly client: Shiplico
  protected readonly options: ShiplicoPluginOptions

  constructor(_: Record<string, unknown>, options: ShiplicoPluginOptions) {
    if (!options?.apiKey || !options.apiUrl) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        'The Shiplico plugin needs the options "apiKey" and "apiUrl".'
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

  /**
   * Checks the signature of a message, then reads it.
   */
  readEvent(body: string | Buffer, headers: WebhookHeaders): WebhookEvent {
    return constructEvent(body, headers, this.options.webhookSecret ?? "")
  }
}
