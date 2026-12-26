# Shiplico for Medusa

[![CI](https://github.com/Shiplico/shiplico-medusa/actions/workflows/ci.yml/badge.svg)](https://github.com/Shiplico/shiplico-medusa/actions/workflows/ci.yml)

This plugin connects a Medusa shop to [Shiplico](https://github.com/Shiplico). It covers the two parts of a delivery:

- **At the checkout**: your buyers see the carriers of the shop, with the price for their address and the weight of their cart.
- **After the payment**: Shiplico gets the order, checks the address and makes the label. The tracking number arrives in the order.

## Do I need this plugin?

Shiplico can read the orders of a Medusa shop without a plugin, with a secret API key. Use the plugin when you need one of these functions:

| | Without the plugin | With the plugin |
|---|---|---|
| Checkout | You type the prices in Medusa | The carriers and the prices of Shiplico |
| Orders | You click **Read the orders** | They arrive when they are paid |
| Access to your shop | A key that opens the whole Admin API | None: your server calls Shiplico |
| Problems of an order | In Shiplico | In Shiplico and on the page of the order |
| Pickup points | Not read | Sent by a hook of your project |
| Tracking number | In the shipment | In the shipment |
| Plan | All the plans | Pro, Business or Scale, because the plugin uses the API |

Use one method only, or the orders arrive twice.

## Compatibility

The plugin works with Medusa 2.25 or later and Node.js 22 or later.

## Installation

1. In Shiplico, click **Add a shop** and choose the source **CSV file**. This source receives the orders of the plugin.
2. Open **API keys** and create a key.
3. Install the plugin in your Medusa project:

```bash
npm install shiplico-medusa
```

4. Add the plugin to `medusa-config.ts`:

```ts
module.exports = defineConfig({
  // ...
  plugins: [
    {
      resolve: "shiplico-medusa",
      options: {
        apiKey: process.env.SHIPLICO_KEY,
        webhookSecret: process.env.SHIPLICO_WEBHOOK_SECRET,
        weightUnit: "g",
      },
    },
  ],
})
```

5. In Shiplico, open **Webhooks** and add the address `https://<your Medusa server>/hooks/shiplico` with the events **label.created** and **delivery_modes.updated**. Copy the secret into `SHIPLICO_WEBHOOK_SECRET`.

## Options

| Option | Content |
|---|---|
| `apiKey` | Required. The API key of the shop |
| `webhookSecret` | The secret of the webhook address. Without it, the plugin refuses every message |
| `weightUnit` | `kg`, `g`, `lb` or `oz`. Medusa has no unit of weight. Without this option, Shiplico uses the unit of its settings |

## Checkout

You choose the carriers, the countries and the prices under **Delivery modes** in Shiplico. The fulfillment provider of the plugin shows them at the checkout.

1. Add the provider to `medusa-config.ts`. Keep the manual provider if your shop uses it:

```ts
module.exports = defineConfig({
  // ...
  modules: [
    {
      resolve: "@medusajs/medusa/fulfillment",
      options: {
        providers: [
          { resolve: "@medusajs/medusa/fulfillment-manual", id: "manual" },
          {
            resolve: "shiplico-medusa/providers/shiplico",
            id: "shiplico",
            options: {
              apiKey: process.env.SHIPLICO_KEY,
              weightUnit: "g",
            },
          },
        ],
      },
    },
  ],
})
```

2. In the admin of Medusa, open **Settings > Locations & Shipping** and add the provider **Shiplico** to your location.
3. In the service zone, create a shipping option for each delivery mode. Choose the price type **Calculated**, the provider **Shiplico**, then the mode.

The storefront reads the price of an option with `POST /store/shipping-options/{id}/calculate`, as for every calculated option of Medusa. The Next.js starter of Medusa already does it.

- The option has no price when the mode does not go to the country of the buyer, when the cart is too heavy, or when the currency is different. Medusa then refuses the option.
- The price includes the taxes.
- The amount that gives a free delivery is the one of the articles, before the discounts.
- An article without a weight counts for 0.
- The server keeps a copy of the modes for 10 minutes. The event `delivery_modes.updated` refreshes the copy at once, on the server that receives it.

You can give another name to the option. The plugin sends the name of the mode to Shiplico, which finds the service of your contract with it.

## How it works

1. An order is paid in full. The plugin sends it to Shiplico in the background, so the checkout never waits for Shiplico.
2. If Shiplico does not answer, the plugin tries again every 30 minutes, up to 12 times.
3. The page of the order in the admin shows the state of the order in Shiplico and what to correct. **Send again** sends the order after a correction.
4. You create the label in Shiplico. The plugin creates the fulfillment if the order has none, then its shipment with the tracking number.

An item that needs no delivery is not sent. If a variant and its product have no weight, the order goes without a weight: the plugin never invents a weight. The number of a specimen label never arrives in the shop. If an order leaves in several parcels, only the first number goes to Medusa.

For a parcel that needs a customs declaration, the plugin also sends the products and their prices without the taxes. It reads the `hs_code` and the `origin_country` of the variant, or the ones of the product.

The attempts survive a restart of the server only with the [Redis Workflow Engine](https://docs.medusajs.com/resources/infrastructure-modules/workflow-engine/redis), which Medusa recommends in production.

## Pickup points

The buyer chooses the point after the order, in your storefront. To use it:

1. In Shiplico, select a carrier with pickup points under **Carriers**: Mondial Relay, Chronopost or GLS.
2. In Shiplico, create a delivery mode with this service, then create its shipping option in Medusa. With a manual option, create a delivery rule in Shiplico that links the name of the option to the service.

The plugin adds two routes to the store API. Like the other routes of the store, they need the header `x-publishable-api-key`:

| Route | Content |
|---|---|
| `GET /store/shiplico/orders/{id}/pickup-points?postalCode=` | `status`, `points`, `postalCode` and `chosen`. The status is `none` when the order does not go to a pickup point |
| `POST /store/shiplico/orders/{id}/pickup-points` | Send `point` and `postalCode`. The status 409 means that the parcel is already being prepared |

The buyer can change the point until you create the label or put the order in a batch. The plugin saves the point in the metadata of the order, with the key `shiplico_pickup_point`.

### Map

The folder `storefront` of the package has a ready block with a list and a map. Copy its two files into the `public` folder of your storefront, and install the library of the map:

```bash
npm install leaflet
```

Then show this component in the page that confirms the order:

```tsx
"use client"

import { useEffect } from "react"
import "leaflet/dist/leaflet.css"

const TEXTS = {
  title: "Your pickup point",
  explanation: "Choose where you want to collect your parcel.",
  postalCode: "Postal code",
  search: "Search",
  map: "Map of the pickup points",
  points: "Pickup points",
  empty: "No pickup point is open here. Try another postal code.",
  save: "Use this point",
  saved: "Your parcel goes to this point",
  change: "Change the point",
  late: "Your parcel is already being prepared, so the point cannot change. Contact the shop.",
  failure: "The pickup points are not available. Try again in a few minutes.",
}

export function PickupPoint({ orderId }: { orderId: string }) {
  useEffect(() => {
    async function load() {
      const leaflet = await import("leaflet")
      Object.assign(window, { L: leaflet.default ?? leaflet })
      const script = document.createElement("script")
      script.src = "/pickup-point.js"
      script.onload = () => (window as any).ShiplicoPickupPoint.mountAll()
      document.body.append(script)
    }
    load()
  }, [])

  return (
    <div>
      <link rel="stylesheet" href="/pickup-point.css" />
      <div
        hidden
        suppressHydrationWarning
        data-shiplico-pickup-point={`${process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL}/store/shiplico/orders/${orderId}/pickup-points`}
        data-texts={JSON.stringify(TEXTS)}
        data-headers={JSON.stringify({
          "x-publishable-api-key": process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY,
        })}
      />
    </div>
  )
}
```

The map comes from [OpenStreetMap](https://www.openstreetmap.org/copyright) and needs no key. OpenStreetMap receives the IP address of the buyer, so name it in the privacy policy of the shop. OpenStreetMap can block a shop with a lot of visits: such a shop gives the address of another provider in `data-tiles`, and its text in `data-attribution`.

### Your own points

If your project already saves a pickup point, give it to the plugin with the `orderDescribed` hook, in a file of `src/workflows/hooks`:

```ts
import { StepResponse } from "@medusajs/framework/workflows-sdk"
import { sendOrderToShiplicoWorkflow } from "shiplico-medusa/workflows"

sendOrderToShiplicoWorkflow.hooks.orderDescribed(async ({ order }) => {
  return new StepResponse({
    pickupPoint: order.metadata?.pickup_point,
    pickupNetwork: "mondial_relay",
  })
})
```

`pickupPoint` is the complete number, with its letters and leading zeros. `pickupNetwork` is `colissimo`, `mondial_relay`, `gls`, `dpd` or `chronopost`. The hook can change every field of the order. The page "API" of the Shiplico documentation lists the fields.

## Events

The plugin puts each message of Shiplico on the event bus of Medusa, with `shiplico.` in front of its name. A subscriber of your project can listen to them, for example to `shiplico.label.refused`:

```ts
import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"

export default async function labelRefused({ event: { data } }: SubscriberArgs<{ order: { id: string } }>) {
  // Tell your team.
}

export const config: SubscriberConfig = {
  event: "shiplico.label.refused",
}
```

Shiplico only sends the events that you chose for the address. The page "Webhooks" of the documentation lists them.

## Development

```bash
npm install
npm run typecheck
npm run build
```

The tests start a real Medusa server. They need PostgreSQL and use the build of the plugin:

```bash
docker run -d --name shiplico-tests -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:16
DB_USERNAME=postgres DB_PASSWORD=postgres npm test
```

### Release

The commits follow [Conventional Commits](https://www.conventionalcommits.org/). To publish a version, merge `main` into `stable`:

```bash
git switch stable
git merge main
git push
```

GitHub runs the tests, then chooses the number from the commits: `fix` changes `0.0.1`, `feat` changes `0.1.0`, and `feat!` changes `1.0.0`. It writes the changelog, creates the release and publishes the package on npm.

## License

This plugin is released under the [MIT license](LICENSE).
