import type { ActionFunctionArgs } from "react-router";
import { db } from "~/db.server";
import { authenticate } from "~/shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { topic, shop } = await authenticate.webhook(request);
  const normalizedTopic = topic.toUpperCase().replace(/\//g, "_");

  switch (normalizedTopic) {
    case "CUSTOMERS_DATA_REQUEST":
      // AccessLedger requests zero customer/order scopes and collects zero shopper PII.
      return new Response(null, { status: 200 });

    case "CUSTOMERS_REDACT":
      // Zero shopper PII stored; acknowledge redaction immediately.
      return new Response(null, { status: 200 });

    case "SHOP_REDACT":
      // Cascade-purge all tenant records (ShopSettings cascades across all 12 compliance tables) and Sessions.
      await db.$transaction([
        db.session.deleteMany({ where: { shop } }),
        db.shopSettings.deleteMany({ where: { shop } }),
      ]);
      return new Response(null, { status: 200 });

    default:
      return new Response(null, { status: 200 });
  }
};
