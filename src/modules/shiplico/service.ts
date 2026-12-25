import { MedusaError } from "@medusajs/framework/utils"
import {
  Shiplico,
  type Order,
  type OrderParams,
} from "@shiplico/sdk"

export type ShiplicoPluginOptions = {
  /** The key of the shop. */
  apiKey: string
  /** The address of Shiplico, with "api." in front of its name. */
  apiUrl: string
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
}
