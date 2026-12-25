import { Module } from "@medusajs/framework/utils"
import ShiplicoModuleService from "./service"

export const SHIPLICO_MODULE = "shiplico"

declare module "@medusajs/framework/types" {
  interface ModuleImplementations {
    [SHIPLICO_MODULE]: ShiplicoModuleService
  }
}

export default Module(SHIPLICO_MODULE, {
  service: ShiplicoModuleService,
})
