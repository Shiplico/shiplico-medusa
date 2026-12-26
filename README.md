# Shiplico for Medusa

[![CI](https://github.com/Shiplico/shiplico-medusa/actions/workflows/ci.yml/badge.svg)](https://github.com/Shiplico/shiplico-medusa/actions/workflows/ci.yml)

This Medusa plugin sends the paid orders of your shop to [Shiplico](https://github.com/Shiplico) and writes the tracking numbers in them.

## Do I need this plugin?

Shiplico can read the orders of a Medusa shop without a plugin, with a secret API key. Use the plugin when you need one of these functions:

| | Without the plugin | With the plugin |
|---|---|---|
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

5. In Shiplico, open **Webhooks** and add the address `https://<your Medusa server>/hooks/shiplico` with the event **label.created**. Copy the secret into `SHIPLICO_WEBHOOK_SECRET`.

## Options

| Option | Content |
|---|---|
| `apiKey` | Required. The API key of the shop |
| `webhookSecret` | The secret of the webhook address. Without it, the plugin refuses every message |
| `weightUnit` | `kg`, `g`, `lb` or `oz`. Medusa has no unit of weight. Without this option, Shiplico uses the unit of its settings |

## How it works

1. An order is paid in full. The plugin sends it to Shiplico in the background, so the checkout never waits for Shiplico.
2. If Shiplico does not answer, the plugin tries again every 30 minutes, up to 12 times.
3. The page of the order in the admin shows the state of the order in Shiplico and what to correct. **Send again** sends the order after a correction.
4. You create the label in Shiplico. The plugin creates the fulfillment if the order has none, then its shipment with the tracking number.

An item that needs no delivery is not sent. If a variant and its product have no weight, the order goes without a weight: the plugin never invents a weight. The number of a specimen label never arrives in the shop. If an order leaves in several parcels, only the first number goes to Medusa.

For a parcel that needs a customs declaration, the plugin also sends the products and their prices without the taxes. It reads the `hs_code` and the `origin_country` of the variant, or the ones of the product.

The attempts survive a restart of the server only with the [Redis Workflow Engine](https://docs.medusajs.com/resources/infrastructure-modules/workflow-engine/redis), which Medusa recommends in production.

## Pickup points

Medusa has no field for a pickup point. If your project saves one, give it to the plugin with the `orderDescribed` hook, in a file of `src/workflows/hooks`:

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
