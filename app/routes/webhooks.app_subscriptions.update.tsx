import type { ActionFunctionArgs } from "react-router";
import { db } from "~/db.server";
import {
  getOrCreateShopSettings,
  mapSubscriptionNameToTier,
} from "~/services/billing.server";
import { authenticate } from "~/shopify.server";

interface AppSubscriptionWebhookPayload {
  app_subscription?: {
    admin_graphql_api_id?: string | number | null;
    id?: string | number | null;
    name?: string | null;
    status?: string | null;
  } | null;
}

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, payload } = await authenticate.webhook(request);
  if (!shop) return new Response(null, { status: 200 });

  const sub = (payload as AppSubscriptionWebhookPayload | undefined)?.app_subscription;
  if (!sub) return new Response(null, { status: 200 });

  await getOrCreateShopSettings(shop);

  const status = String(sub.status ?? "").trim().toUpperCase();
  const subscriptionId = sub.admin_graphql_api_id
    ? String(sub.admin_graphql_api_id)
    : sub.id != null
      ? `gid://shopify/AppSubscription/${sub.id}`
      : null;

  if (status === "ACTIVE") {
    const tier = mapSubscriptionNameToTier(sub.name);
    if (tier !== "FREE") {
      await db.shopSettings.update({
        where: { shop },
        data: { planTier: tier, billingSubscriptionId: subscriptionId },
      });
    }
    return new Response(null, { status: 200 });
  }

  if (["CANCELLED", "EXPIRED", "FROZEN", "DECLINED"].includes(status)) {
    await db.shopSettings.updateMany({
      where: { shop },
      data: { planTier: "FREE", billingSubscriptionId: null },
    });
  }

  return new Response(null, { status: 200 });
};
