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
npm install https://github.com/Shiplico/shiplico-medusa/releases/download/v0.1.0/shiplico-medusa-0.1.0.tgz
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
        apiUrl: process.env.SHIPLICO_API,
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
| `apiUrl` | Required. The address of Shiplico with `api.` in front of its name |
| `webhookSecret` | The secret of the webhook address. Without it, the plugin refuses every message |
| `weightUnit` | `kg`, `g`, `lb` or `oz`. Medusa has no unit of weight. Without this option, Shiplico uses the unit of its settings |
