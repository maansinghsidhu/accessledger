import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData } from "react-router";
import { db } from "~/db.server";
import {
  PortalTokenError,
  submitAnonymousBarrierFeedback,
  verifyPublicPortalToken,
} from "~/services/portal.server";

export const loader = async ({ params }: LoaderFunctionArgs) => {
  const rawToken = params.token?.trim() ?? "";
  try {
    const verified = await verifyPublicPortalToken(rawToken, "BARRIER_FEEDBACK");
    const settings = await db.shopSettings.findUnique({ where: { shop: verified.shop } });
    return {
      shopDomain: verified.shop,
      companyLegalName: settings?.companyLegalName || verified.shop,
      portalLabel: verified.link.label,
      slaDays: settings?.eaaResponseSlaDays ?? 14,
    };
  } catch (err) {
    if (err instanceof PortalTokenError) {
      throw new Response(err.message, { status: err.status });
    }
    throw new Response("Unable to load barrier feedback portal.", { status: 500 });
  }
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const rawToken = params.token?.trim() ?? "";
  try {
    const verified = await verifyPublicPortalToken(rawToken, "BARRIER_FEEDBACK");
    const formData = await request.formData();
    const clientIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "public-portal-client";

    const ticket = await submitAnonymousBarrierFeedback({
      shop: verified.shop,
      intakeChannel: "PUBLIC_PORTAL",
      locale: String(formData.get("locale") ?? "en"),
      pagePath: String(formData.get("pagePath") ?? "/"),
      barrierCategory: String(formData.get("barrierCategory") ?? "OTHER"),
      assistiveTech: String(formData.get("assistiveTech") ?? ""),
      rawDescription: String(formData.get("description") ?? ""),
      honeypotValue: String(formData.get("website_hp") ?? ""),
      rateLimitKey: clientIp,
    });

    return {
      ok: true,
      referenceCode: ticket.referenceCode,
      error: null as string | null,
    };
  } catch (err) {
    return {
      ok: false,
      referenceCode: null as string | null,
      error: err instanceof PortalTokenError ? err.message : "Unable to submit barrier report.",
    };
  }
};

export default function PublicBarrierFeedbackPortal() {
  const data = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <div className="al-legal-dossier" style={{ paddingTop: 40 }}>
      <main style={{ maxWidth: 680, margin: "0 auto", padding: "0 20px" }}>
        <div style={{ background: "#ffffff", borderRadius: 14, padding: 28, border: "1px solid #cbd5e1" }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#047857", textTransform: "uppercase" }}>
            Directive (EU) 2019/882 · Anonymous Consumer Accessibility Barrier Intake
          </span>
          <h1 style={{ margin: "6px 0 8px", fontSize: 22 }}>
            {data.companyLegalName} — {data.portalLabel}
          </h1>
          <p style={{ fontSize: 13.5, color: "#475569" }}>
            Reported barriers are triaged within <strong>{data.slaDays} calendar days</strong>. Zero personal
            information is collected.
          </p>

          {actionData?.ok && actionData.referenceCode ? (
            <div style={{ background: "#dcfce7", border: "2px solid #047857", padding: 16, borderRadius: 10, margin: "16px 0", color: "#064e3b" }}>
              <strong>✓ Barrier Report Logged — Reference ID: <code>{actionData.referenceCode}</code></strong>
            </div>
          ) : null}

          {actionData?.error ? (
            <div style={{ background: "#ffe4e6", border: "1px solid #be123c", padding: 14, borderRadius: 10, margin: "16px 0", color: "#881337" }}>
              {actionData.error}
            </div>
          ) : null}

          <div style={{ background: "#fef3c7", border: "1px solid #b45309", padding: 12, borderRadius: 8, fontSize: 13, color: "#78350f", marginBottom: 16 }}>
            <strong>Zero-PII Notice:</strong> Do NOT enter your name, email address, phone number, or order number.
          </div>

          <Form method="post">
            <div style={{ position: "absolute", left: -10000 }} aria-hidden="true">
              <label htmlFor="website_hp">Leave blank</label>
              <input id="website_hp" name="website_hp" type="text" tabIndex={-1} autoComplete="off" />
            </div>

            <div style={{ marginBottom: 14 }}>
              <label htmlFor="pagePath" style={{ display: "block", fontWeight: 600, marginBottom: 5 }}>
                Affected Storefront Page Path or URL
              </label>
              <input
                id="pagePath"
                name="pagePath"
                type="text"
                required
                placeholder="/products/example"
                style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "2px solid #475569", boxSizing: "border-box" }}
              />
            </div>

            <div style={{ marginBottom: 14 }}>
              <label htmlFor="barrierCategory" style={{ display: "block", fontWeight: 600, marginBottom: 5 }}>
                Barrier Category
              </label>
              <select
                id="barrierCategory"
                name="barrierCategory"
                style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "2px solid #475569", boxSizing: "border-box" }}
              >
                <option value="SCREEN_READER">Screen Reader / ARIA</option>
                <option value="KEYBOARD_NAV">Keyboard Navigation / Focus Trap</option>
                <option value="COLOR_CONTRAST">Color Contrast</option>
                <option value="ZOOM_LAYOUT">200% Zoom / Layout Reflow</option>
                <option value="CAPTIONS_MEDIA">Video Captions / Autoplay</option>
                <option value="CHECKOUT_CART">Cart Drawer / Checkout Flow</option>
                <option value="OTHER">Other Accessibility Barrier</option>
              </select>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label htmlFor="assistiveTech" style={{ display: "block", fontWeight: 600, marginBottom: 5 }}>
                Assistive Technology &amp; Browser (Optional)
              </label>
              <input
                id="assistiveTech"
                name="assistiveTech"
                type="text"
                placeholder="e.g. NVDA + Firefox"
                style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "2px solid #475569", boxSizing: "border-box" }}
              />
            </div>

            <div style={{ marginBottom: 18 }}>
              <label htmlFor="description" style={{ display: "block", fontWeight: 600, marginBottom: 5 }}>
                Barrier Description
              </label>
              <textarea
                id="description"
                name="description"
                rows={4}
                required
                style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "2px solid #475569", boxSizing: "border-box" }}
              />
            </div>

            <button
              type="submit"
              style={{ background: "#047857", color: "#ffffff", border: "none", padding: "12px 22px", borderRadius: 8, fontWeight: 700, fontSize: 15, cursor: "pointer" }}
            >
              Submit Anonymous Barrier Report
            </button>
          </Form>
        </div>
      </main>
    </div>
  );
}
