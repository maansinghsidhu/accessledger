import type { LoaderFunctionArgs } from "react-router";
import { BillingQuotaError, type ExportFormat } from "~/services/billing.server";
import { resolvePublicOrigin } from "~/services/security.server";
import { handleVaultBinaryDownload } from "~/services/vaultExport.server";
import { authenticate } from "~/shopify.server";

/**
 * Pure React Router resource route for authenticated binary/CSV/ZIP/JSON vault exports.
 * Keeping this separate from app.vault.tsx prevents React Router SSR from rendering the UI page on raw Response returns.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const downloadFormat = url.searchParams.get("download")?.trim() as ExportFormat | undefined;

  if (!downloadFormat) {
    return new Response("Missing download format.", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  try {
    return await handleVaultBinaryDownload(
      session.shop,
      downloadFormat,
      resolvePublicOrigin(request),
    );
  } catch (err) {
    if (err instanceof BillingQuotaError) {
      return new Response(err.message, {
        status: err.status,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    console.error("[api.vault-export] Export generation failed:", err);
    return new Response("Export generation failed.", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
};
