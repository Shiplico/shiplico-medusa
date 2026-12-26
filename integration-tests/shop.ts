import jwt from "jsonwebtoken"
import type { MedusaContainer } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  Modules,
  ProductStatus,
} from "@medusajs/framework/utils"
import {
  addShippingMethodToCartWorkflow,
  capturePaymentWorkflow,
  completeCartWorkflow,
  createCartWorkflow,
  createPaymentCollectionForCartWorkflow,
  createPaymentSessionsWorkflow,
  createProductsWorkflow,
  createRegionsWorkflow,
  createSalesChannelsWorkflow,
  createShippingOptionsWorkflow,
  createShippingProfilesWorkflow,
  createStockLocationsWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
} from "@medusajs/medusa/core-flows"

export type Shop = {
  regionId: string
  salesChannelId: string
  serviceZoneId: string
  shippingProfileId: string
  shippingOptionId: string
  variantId: string
}

export async function createShop(container: MedusaContainer): Promise<Shop> {
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const fulfillment = container.resolve(Modules.FULFILLMENT)

  const { result: [region] } = await createRegionsWorkflow(container).run({
    input: {
      regions: [
        {
          name: "United States",
          currency_code: "usd",
          countries: ["us"],
          payment_providers: ["pp_system_default"],
        },
      ],
    },
  })
  const { result: [channel] } = await createSalesChannelsWorkflow(container).run({
    input: { salesChannelsData: [{ name: "Shop" }] },
  })
  const { result: [location] } = await createStockLocationsWorkflow(container).run({
    input: { locations: [{ name: "Warehouse" }] },
  })
  const { result: [profile] } = await createShippingProfilesWorkflow(container).run({
    input: { data: [{ name: "Default", type: "default" }] },
  })
  const set = await fulfillment.createFulfillmentSets({
    name: "Delivery",
    type: "shipping",
    service_zones: [
      {
        name: "United States",
        geo_zones: [{ country_code: "us", type: "country" }],
      },
    ],
  })
  await link.create([
    {
      [Modules.STOCK_LOCATION]: { stock_location_id: location.id },
      [Modules.FULFILLMENT]: { fulfillment_provider_id: "manual_manual" },
    },
    {
      [Modules.STOCK_LOCATION]: { stock_location_id: location.id },
      [Modules.FULFILLMENT]: { fulfillment_provider_id: "shiplico_shiplico" },
    },
    {
      [Modules.STOCK_LOCATION]: { stock_location_id: location.id },
      [Modules.FULFILLMENT]: { fulfillment_set_id: set.id },
    },
  ])
  await linkSalesChannelsToStockLocationWorkflow(container).run({
    input: { id: location.id, add: [channel.id] },
  })
  const { result: [option] } = await createShippingOptionsWorkflow(container).run({
    input: [
      {
        name: "Express delivery",
        price_type: "flat",
        provider_id: "manual_manual",
        service_zone_id: set.service_zones[0].id,
        shipping_profile_id: profile.id,
        type: { label: "Express", description: "In 24 hours", code: "express" },
        prices: [{ currency_code: "usd", amount: 10 }],
        rules: [
          { attribute: "enabled_in_store", value: "true", operator: "eq" },
          { attribute: "is_return", value: "false", operator: "eq" },
        ],
      },
    ],
  })
  const { result: [product] } = await createProductsWorkflow(container).run({
    input: {
      products: [
        {
          title: "Mug",
          status: ProductStatus.PUBLISHED,
          shipping_profile_id: profile.id,
          weight: 400,
          options: [{ title: "Size", values: ["One"] }],
          variants: [
            {
              title: "One",
              options: { Size: "One" },
              manage_inventory: false,
              prices: [{ currency_code: "usd", amount: 20 }],
            },
          ],
          sales_channels: [{ id: channel.id }],
        },
      ],
    },
  })

  return {
    regionId: region.id,
    salesChannelId: channel.id,
    serviceZoneId: set.service_zones[0].id,
    shippingProfileId: profile.id,
    shippingOptionId: option.id,
    variantId: product.variants[0].id,
  }
}

/**
 * Creates the shipping option of a delivery mode, as the admin does.
 */
export async function createCalculatedOption(
  container: MedusaContainer,
  shop: Shop,
  modeId: string
): Promise<string> {
  const { result: [option] } = await createShippingOptionsWorkflow(container).run({
    input: [
      {
        name: "UPS at home",
        price_type: "calculated",
        provider_id: "shiplico_shiplico",
        service_zone_id: shop.serviceZoneId,
        shipping_profile_id: shop.shippingProfileId,
        type: { label: "Tracked", description: "2 working days", code: "tracked" },
        data: { id: modeId },
        rules: [
          { attribute: "enabled_in_store", value: "true", operator: "eq" },
          { attribute: "is_return", value: "false", operator: "eq" },
        ],
      },
    ],
  })

  return option.id
}

export async function createCart(
  container: MedusaContainer,
  shop: Shop,
  quantity = 2
): Promise<string> {
  const { result: cart } = await createCartWorkflow(container).run({
    input: {
      region_id: shop.regionId,
      sales_channel_id: shop.salesChannelId,
      email: "buyer@example.com",
      items: [{ variant_id: shop.variantId, quantity }],
      shipping_address: {
        first_name: "Alix",
        last_name: "Example",
        address_1: "1 Test Street",
        city: "Austin",
        province: "us-tx",
        postal_code: "78701",
        country_code: "us",
        phone: "+15125550100",
      },
    },
  })

  return cart.id
}

export async function placeOrder(
  container: MedusaContainer,
  shop: Shop
): Promise<string> {
  const cartId = await createCart(container, shop)
  await addShippingMethodToCartWorkflow(container).run({
    input: { cart_id: cartId, options: [{ id: shop.shippingOptionId }] },
  })
  const { result: collection } =
    await createPaymentCollectionForCartWorkflow(container).run({
      input: { cart_id: cartId },
    })
  await createPaymentSessionsWorkflow(container).run({
    input: {
      payment_collection_id: collection.id,
      provider_id: "pp_system_default",
    },
  })
  const { result: order } = await completeCartWorkflow(container).run({
    input: { id: cartId },
  })

  return order.id
}

export async function capture(
  container: MedusaContainer,
  orderId: string
): Promise<void> {
  const { data: [order] } = await container
    .resolve(ContainerRegistrationKeys.QUERY)
    .graph({
      entity: "order",
      fields: ["payment_collections.payments.id"],
      filters: { id: orderId },
    })
  await capturePaymentWorkflow(container).run({
    input: { payment_id: order.payment_collections![0]!.payments![0]!.id },
  })
}

/**
 * Gives the headers of a user of the admin.
 */
export async function createAdmin(
  container: MedusaContainer
): Promise<Record<string, string>> {
  const user = await container
    .resolve(Modules.USER)
    .createUsers({ email: "admin@example.com" })
  const identity = await container.resolve(Modules.AUTH).createAuthIdentities({
    provider_identities: [
      { provider: "emailpass", entity_id: "admin@example.com" },
    ],
    app_metadata: { user_id: user.id },
  })
  const token = jwt.sign(
    {
      actor_id: user.id,
      actor_type: "user",
      auth_identity_id: identity.id,
    },
    "test",
    { expiresIn: "1d" }
  )

  return { authorization: `Bearer ${token}` }
}
