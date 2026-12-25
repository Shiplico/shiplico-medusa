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
