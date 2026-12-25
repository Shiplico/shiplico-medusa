import { defineMiddlewares } from "@medusajs/framework/http"

export default defineMiddlewares({
  routes: [
    {
      matcher: "/hooks/shiplico",
      methods: ["POST"],
      // The signature covers the exact bytes of the message.
      bodyParser: { preserveRawBody: true },
    },
  ],
})
