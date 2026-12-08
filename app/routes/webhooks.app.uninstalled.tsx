import type { ActionFunctionArgs } from "react-router";
import { db } from "~/db.server";
import { authenticate } from "~/shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop } = await authenticate.webhook(request);
  if (shop) {
    await db.session.deleteMany({ where: { shop } });
    await db.shopSettings.updateMany({
      where: { shop },
      data: {
        planTier: "FREE",
        billingSubscriptionId: null,
        sealEnabled: false,
      },
    });
  }
  return new Response(null, { status: 200 });
};
