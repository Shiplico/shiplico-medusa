import type {
  CalculatedShippingOptionPrice,
  CreateFulfillmentResult,
  FulfillmentOption,
  Logger,
} from "@medusajs/framework/types"
import {
  AbstractFulfillmentProviderService,
  MedusaError,
} from "@medusajs/framework/utils"
import type { DeliveryMode, DeliveryModeCache } from "@shiplico/sdk"
import { deliveryModes, priceOfCart, type ShopCart } from "../../lib/delivery-modes"
import { GRAMS, type WeightUnit } from "../../lib/weight"

export type ShiplicoFulfillmentOptions = {
  /** The key of the shop. */
  apiKey: string
  /** The unit of the weights in Medusa. */
  weightUnit: WeightUnit
  /** Another address of the API, for your tests. */
  apiUrl?: string
}

/**
 * Shows the delivery modes of Shiplico at the checkout, with their price for the cart.
 */
export default class ShiplicoFulfillmentService extends AbstractFulfillmentProviderService {
  static identifier = "shiplico"

  private readonly logger: Logger
  private readonly options: ShiplicoFulfillmentOptions
  private readonly modes: DeliveryModeCache

  static validateOptions(options: Record<string, unknown>): void {
    if (!options.apiKey || !(String(options.weightUnit) in GRAMS)) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        'The Shiplico provider needs the options "apiKey" and "weightUnit" (kg, g, lb or oz).'
      )
    }
  }

  constructor({ logger }: { logger: Logger }, options: ShiplicoFulfillmentOptions) {
    super()
    this.logger = logger
    this.options = options
    this.modes = deliveryModes(options)
  }

  /** Each mode becomes a choice in the form that creates a shipping option. */
  async getFulfillmentOptions(): Promise<FulfillmentOption[]> {
    return (await this.modes.list()).map((mode) => ({
      id: mode.id,
      name: `${mode.name} (${mode.carrierName})`,
    }))
  }

  async validateOption(data: Record<string, unknown>): Promise<boolean> {
    return (await this.find(data)) !== undefined
  }

  async canCalculate(): Promise<boolean> {
    return true
  }

  /**
   * Medusa removes the shipping method from the cart when the amount is undefined. An error would block the cart.
   */
  async calculatePrice(
    optionData: Record<string, unknown>,
    _data: Record<string, unknown>,
    context: Record<string, unknown>
  ): Promise<CalculatedShippingOptionPrice> {
    let price: number | null = null
    try {
      price = await this.price(await this.find(optionData), context)
    } catch (error) {
      this.logger.error(`Shiplico does not give the delivery modes: ${(error as Error).message}`)
    }

    return {
      calculated_amount: (price === null ? undefined : price / 100) as number,
      is_calculated_price_tax_inclusive: true,
    }
  }

  /**
   * Keeps the name of the mode, because Shiplico finds the service of the contract with it.
   */
  async validateFulfillmentData(
    optionData: Record<string, unknown>,
    data: Record<string, unknown>,
    context: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const mode = await this.find(optionData)
    if (!mode || this.price(mode, context) === null) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "This delivery mode is not available for this cart."
      )
    }

    return { ...data, shiplico_delivery_mode: mode.name }
  }

  /** The label comes from Shiplico, so there is nothing to create here. */
  async createFulfillment(): Promise<CreateFulfillmentResult> {
    return { data: {}, labels: [] }
  }

  async cancelFulfillment(): Promise<Record<string, unknown>> {
    return {}
  }

  async createReturnFulfillment(): Promise<CreateFulfillmentResult> {
    return { data: {}, labels: [] }
  }

  private async find({ id }: Record<string, unknown>): Promise<DeliveryMode | undefined> {
    return (await this.modes.list()).find((mode) => mode.id === id)
  }

  private price(mode: DeliveryMode | undefined, context: Record<string, unknown>): number | null {
    return mode ? priceOfCart(mode, context as ShopCart, this.options.weightUnit) : null
  }
}
