import { defineConfig, Modules } from "@medusajs/framework/utils"

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    http: {
      storeCors: "http://localhost:8000",
      adminCors: "http://localhost:9000",
      authCors: "http://localhost:9000",
      jwtSecret: "test",
      cookieSecret: "test",
    },
  },
  admin: { disable: true },
  modules: [
    {
      key: Modules.FULFILLMENT,
      resolve: "@medusajs/medusa/fulfillment",
      options: {
        providers: [
          { resolve: "@medusajs/medusa/fulfillment-manual", id: "manual" },
          {
            resolve: "shiplico-medusa/providers/shiplico",
            id: "shiplico",
            options: {
              apiKey: "test-key",
              apiUrl: process.env.SHIPLICO_API,
              weightUnit: "g",
            },
          },
        ],
      },
    },
  ],
  plugins: [
    {
      resolve: "..",
      options: {
        apiKey: "test-key",
        apiUrl: process.env.SHIPLICO_API,
        webhookSecret: "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw",
        weightUnit: "g",
      },
    },
  ],
})
