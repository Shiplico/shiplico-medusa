import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminOrder, DetailWidgetProps } from "@medusajs/framework/types"
import { Button, Container, Heading, StatusBadge, Text, toast } from "@medusajs/ui"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"

type ShiplicoOrder = {
  status: string
  problems: { code: string; field: string; action: string; blocking: boolean }[]
}

declare const __BACKEND_URL__: string | undefined

async function call(id: string, method = "GET"): Promise<Response> {
  const response = await fetch(
    `${(__BACKEND_URL__ ?? "").replace(/\/$/, "")}/admin/shiplico/orders/${id}`,
    { method, credentials: "include" }
  )
  if (!response.ok) {
    throw new Error(response.statusText)
  }

  return response
}

const COLORS: Record<string, "green" | "red" | "blue"> = {
  ready: "green",
  labelled: "green",
  blocked: "red",
  processing: "blue",
}

const OrderShiplicoWidget = ({ data: order }: DetailWidgetProps<AdminOrder>) => {
  const { t } = useTranslation()
  const { data, isPending, isError } = useQuery<ShiplicoOrder | null>({
    queryKey: ["shiplico-order", order.id],
    queryFn: async () => (await (await call(order.id)).json()).shiplico_order,
    retry: false,
  })
  const send = () =>
    call(order.id, "POST").then(
      () => toast.success(t("shiplico.sent")),
      () => toast.error(t("shiplico.failed"))
    )

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <Heading level="h2">Shiplico</Heading>
        <div className="flex items-center gap-x-4">
          {data && (
            <StatusBadge color={COLORS[data.status] ?? "grey"}>
              {t(`shiplico.status.${data.status}`, data.status)}
            </StatusBadge>
          )}
          <Button size="small" variant="secondary" onClick={send}>
            {t("shiplico.send")}
          </Button>
        </div>
      </div>
      {!isPending && !data && (
        <Text size="small" className="text-ui-fg-subtle px-6 py-4">
          {t(isError ? "shiplico.failed" : "shiplico.absent")}
        </Text>
      )}
      {data?.problems.map((problem) => (
        <div key={problem.code + problem.field} className="px-6 py-4">
          <Text size="small" weight="plus">
            {problem.field}
          </Text>
          <Text size="small" className="text-ui-fg-subtle">
            {problem.action}
          </Text>
        </div>
      ))}
    </Container>
  )
}

export const config = defineWidgetConfig({
  zone: "order.details.side.after",
})

export default OrderShiplicoWidget
