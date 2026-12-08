import type { ActionFunctionArgs } from "react-router";
import { handleProductDriftWebhook } from "~/services/auditOrchestrator.server";
import { authenticate } from "~/shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, payload } = await authenticate.webhook(request);
  if (shop && payload) {
    await handleProductDriftWebhook(
      shop,
      payload as Parameters<typeof handleProductDriftWebhook>[1],
    );
  }
  return new Response(null, { status: 200 });
};
