import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import ShiplicoFulfillmentService from "./service"

export default ModuleProvider(Modules.FULFILLMENT, {
  services: [ShiplicoFulfillmentService],
})
