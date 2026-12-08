import {
  Badge,
  Banner,
  BlockStack,
  Button,
  Card,
  Divider,
  FormLayout,
  InlineGrid,
  InlineStack,
  Page,
  Select,
  Text,
  TextField,
} from "@shopify/polaris";
import { useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useActionData, useLoaderData, useNavigation, useSubmit } from "react-router";
import { EaaSealPreview } from "~/components/EaaSealPreview";
import { db } from "~/db.server";
import { EAA_TRANSLATIONS, EU_OFFICIAL_LOCALES } from "~/engine/eaaTranslations";
import { BillingQuotaError, getShopEntitlements } from "~/services/billing.server";
import { createPublicPortalLink } from "~/services/portal.server";
import { resolvePublicOrigin } from "~/services/security.server";
import { authenticate } from "~/shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const origin = resolvePublicOrigin(request);

  const [entitlements, portalLinks, feedbackTickets] = await Promise.all([
    getShopEntitlements(shop),
    db.publicPortalLink.findMany({
      where: { shop },
      orderBy: { createdAt: "desc" },
    }),
    db.accessibilityFeedbackTicket.findMany({
      where: { shop },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  const s = entitlements.settings;
  return {
    shop,
    origin,
    tier: entitlements.tier,
    liveEaaUnlocked: entitlements.limits.liveEaaStorefrontSeal,
    companyLegalName: s.companyLegalName || shop,
    sealTone: (s.sealThemeTone as "EMERALD" | "COBALT" | "SLATE") || "EMERALD",
    overallScore: s.latestOverallScore,
    sha256Short: (s.latestAuditHash ?? "audit-pending").slice(0, 16),
    themeEditorDeepLink: `https://${shop}/admin/themes/current/editor?context=apps`,
    portalLinks: portalLinks.map((l) => ({
      id: l.id,
      portalType: l.portalType,
      label: l.label,
      recipientOrg: l.recipientOrg,
      expiresAt: l.expiresAt.toISOString().slice(0, 10),
      isRevoked: l.isRevoked,
      accessCount: l.accessCount,
    })),
    feedbackTickets: feedbackTickets.map((t) => ({
      id: t.id,
      referenceCode: t.referenceCode,
      locale: t.locale.toUpperCase(),
      pagePath: t.pagePath,
      barrierCategory: t.barrierCategory,
      assistiveTech: t.assistiveTech,
      sanitizedDescription: t.sanitizedDescription,
      status: t.status,
      slaDueAt: t.slaDueAt.toISOString().slice(0, 10),
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const origin = resolvePublicOrigin(request);
  const fd = await request.formData();
  const intent = String(fd.get("intent") ?? "");

  try {
    if (intent === "save_seal_tone") {
      const rawTone = String(fd.get("sealTone") ?? "EMERALD").toUpperCase();
      const tone = rawTone === "COBALT" || rawTone === "SLATE" ? rawTone : "EMERALD";
      await db.shopSettings.update({
        where: { shop },
        data: { sealThemeTone: tone },
      });
      return { ok: true, message: `Updated Storefront EAA Seal palette to ${tone}.`, generatedUrl: null };
    }

    if (intent === "create_portal_link") {
      const portalType =
        String(fd.get("portalType") ?? "LEGAL_VERIFICATION") === "BARRIER_FEEDBACK"
          ? "BARRIER_FEEDBACK"
          : "LEGAL_VERIFICATION";
      const label = String(fd.get("label") ?? "EU Authority Conformance Dossier");
      const recipientOrg = String(fd.get("recipientOrg") ?? "");

      const created = await createPublicPortalLink({
        shop,
        portalType,
        label,
        recipientOrg,
        expiresInDays: 60,
      });

      const routePrefix =
        portalType === "LEGAL_VERIFICATION" ? "/portal/verify/" : "/portal/submit-feedback/";
      return {
        ok: true,
        message: "Generated cryptographic SHA-256 portal link (copy now — raw bearer token is shown once).",
        generatedUrl: `${origin}${routePrefix}${created.rawToken}`,
      };
    }

    if (intent === "revoke_link") {
      const linkId = String(fd.get("linkId") ?? "");
      await db.publicPortalLink.updateMany({
        where: { id: linkId, shop },
        data: { isRevoked: true },
      });
      return { ok: true, message: "Portal token permanently revoked (now returns HTTP 410).", generatedUrl: null };
    }

    if (intent === "resolve_feedback") {
      const ticketId = String(fd.get("ticketId") ?? "");
      await db.accessibilityFeedbackTicket.updateMany({
        where: { id: ticketId, shop },
        data: {
          status: "REMEDIATED",
          resolvedAt: new Date(),
          merchantResolutionNote: "Remediated via AccessLedger Studio.",
        },
      });
      return { ok: true, message: "Consumer barrier ticket marked REMEDIATED.", generatedUrl: null };
    }
  } catch (err) {
    if (err instanceof BillingQuotaError) {
      return { ok: false, message: err.message, generatedUrl: null };
    }
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Unable to complete portal action.",
      generatedUrl: null,
    };
  }

  return { ok: false, message: "Unknown action.", generatedUrl: null };
};

export default function EaaStatementAndPortalsRoute() {
  const data = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();
  const isBusy = navigation.state !== "idle";

  const [previewLocale, setPreviewLocale] = useState<string>("de");
  const [tone, setTone] = useState<"EMERALD" | "COBALT" | "SLATE">(data.sealTone);
  const [portalType, setPortalType] = useState<string>("LEGAL_VERIFICATION");
  const [label, setLabel] = useState("EU Market Surveillance Verification Dossier");
  const [recipientOrg, setRecipientOrg] = useState("External Legal Counsel / EU Authority");

  const localeOptions = EU_OFFICIAL_LOCALES.map((code) => ({
    value: code,
    label: `${code.toUpperCase()} — ${EAA_TRANSLATIONS[code].languageName}`,
  }));

  return (
    <Page
      title="24-Language EU EAA Statement, Zero-JS Seal & Legal Portals"
      subtitle="Runtime Theme App Extension (0 KB JS) · App Proxy (/apps/accessledger/statement) · SHA-256 Tokenized Dossiers"
      primaryAction={{
        content: "Add EAA Seal in Shopify Theme Editor",
        url: data.themeEditorDeepLink,
        external: true,
      }}
    >
      <BlockStack gap="400">
        {actionData?.message ? (
          <Banner tone={actionData.ok ? "success" : "warning"}>
            <p>{actionData.message}</p>
            {actionData.generatedUrl ? (
              <p style={{ marginTop: 6 }}>
                <strong>Shareable Zero-Login URL:</strong>{" "}
                <a href={actionData.generatedUrl} target="_blank" rel="noopener noreferrer">
                  <code>{actionData.generatedUrl}</code>
                </a>
              </p>
            ) : null}
          </Banner>
        ) : null}

        {!data.liveEaaUnlocked ? (
          <Banner tone="info" title="Conversion Lock 2: Activate Live Storefront Conformance Seal">
            <p>
              Preview all 24 official European Union languages below. Upgrade to{" "}
              <strong>Starter ($29/mo, 14-day free trial)</strong> to activate the live SHA-256
              conformance seal on <code>https://{data.shop}/apps/accessledger/statement</code>.
            </p>
          </Banner>
        ) : null}

        <Card>
          <BlockStack gap="300">
            <InlineStack align="space-between" blockAlign="center">
              <Text as="h2" variant="headingMd">
                Live Zero-JavaScript Storefront Seal &amp; EU-24 Language Customizer
              </Text>
              <Badge tone="success">0 BYTES STOREFRONT JS · 100 LIGHTHOUSE SAFE</Badge>
            </InlineStack>

            <InlineGrid columns={{ xs: 1, sm: 3 }} gap="300">
              <Select
                label="Preview EU Official Language (24)"
                options={localeOptions}
                value={previewLocale}
                onChange={setPreviewLocale}
              />
              <Select
                label="Storefront Seal Palette"
                options={[
                  { label: "Emerald Compliance", value: "EMERALD" },
                  { label: "Cobalt Institutional", value: "COBALT" },
                  { label: "Minimalist Slate", value: "SLATE" },
                ]}
                value={tone}
                onChange={(v) => setTone(v as "EMERALD" | "COBALT" | "SLATE")}
              />
              <div style={{ display: "flex", alignItems: "flex-end" }}>
                <Button
                  variant="primary"
                  loading={isBusy}
                  onClick={() => {
                    const fd = new FormData();
                    fd.set("intent", "save_seal_tone");
                    fd.set("sealTone", tone);
                    submit(fd, { method: "post" });
                  }}
                >
                  Save Seal Palette
                </Button>
              </div>
            </InlineGrid>

            <EaaSealPreview
              locale={previewLocale}
              tone={tone}
              shopName={data.companyLegalName}
              overallScore={data.overallScore}
              sha256Short={data.sha256Short}
            />
          </BlockStack>
        </Card>

        <InlineGrid columns={{ xs: 1, md: 2 }} gap="400">
          <Card>
            <BlockStack gap="300">
              <Text as="h2" variant="headingMd">
                Issue Zero-Login Legal / Agency Verification Link
              </Text>
              <FormLayout>
                <Select
                  label="Portal Type"
                  options={[
                    {
                      label: "Legal & EU Authority Conformance Dossier (/portal/verify/:token)",
                      value: "LEGAL_VERIFICATION",
                    },
                    {
                      label: "Standalone Anonymous Barrier Intake (/portal/submit-feedback/:token)",
                      value: "BARRIER_FEEDBACK",
                    },
                  ]}
                  value={portalType}
                  onChange={setPortalType}
                />
                <TextField
                  label="Dossier Label"
                  value={label}
                  onChange={setLabel}
                  autoComplete="off"
                />
                <TextField
                  label="Recipient Organization / Counsel"
                  value={recipientOrg}
                  onChange={setRecipientOrg}
                  autoComplete="off"
                />
                <Button
                  variant="primary"
                  loading={isBusy}
                  onClick={() => {
                    const fd = new FormData();
                    fd.set("intent", "create_portal_link");
                    fd.set("portalType", portalType);
                    fd.set("label", label);
                    fd.set("recipientOrg", recipientOrg);
                    submit(fd, { method: "post" });
                  }}
                >
                  Generate Cryptographic Portal Token
                </Button>
              </FormLayout>

              <Divider />
              <Text as="h3" variant="headingSm">
                Issued SHA-256 Hashed Links ({data.portalLinks.length})
              </Text>
              {data.portalLinks.map((link) => (
                <div
                  key={link.id}
                  style={{
                    padding: "10px 12px",
                    border: "1px solid #e2e8f0",
                    borderRadius: 8,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <Text as="span" variant="bodySm" fontWeight="bold">
                      {link.label}
                    </Text>{" "}
                    <Badge tone={link.isRevoked ? "critical" : "success"}>
                      {link.isRevoked ? "REVOKED" : "ACTIVE"}
                    </Badge>
                    <div style={{ fontSize: 11.5, color: "#64748b" }}>
                      {link.portalType} · Views: {link.accessCount} · Expires: {link.expiresAt}
                    </div>
                  </div>
                  {!link.isRevoked ? (
                    <Button
                      size="micro"
                      tone="critical"
                      onClick={() => {
                        const fd = new FormData();
                        fd.set("intent", "revoke_link");
                        fd.set("linkId", link.id);
                        submit(fd, { method: "post" });
                      }}
                    >
                      Revoke
                    </Button>
                  ) : null}
                </div>
              ))}
            </BlockStack>
          </Card>

          <Card>
            <BlockStack gap="300">
              <Text as="h2" variant="headingMd">
                Anonymous Consumer Barrier Feedback Inbox ({data.feedbackTickets.length})
              </Text>
              {data.feedbackTickets.length === 0 ? (
                <Text as="p" variant="bodySm" tone="subdued">
                  Zero barrier reports submitted yet. Reports submitted via{" "}
                  <code>/apps/accessledger/statement</code> are automatically scrubbed for PII and
                  appear here with SLA countdowns.
                </Text>
              ) : (
                data.feedbackTickets.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      padding: 12,
                      border: "1px solid #cbd5e1",
                      borderRadius: 10,
                      background: t.status === "OPEN" ? "#fffbeb" : "#f8fafc",
                    }}
                  >
                    <InlineStack align="space-between" blockAlign="center">
                      <InlineStack gap="150">
                        <Text as="span" variant="bodySm" fontWeight="bold">
                          <code>{t.referenceCode}</code>
                        </Text>
                        <Badge tone={t.status === "OPEN" ? "warning" : "success"}>
                          {t.status}
                        </Badge>
                        <Badge>{t.locale}</Badge>
                        <Badge tone="info">{t.barrierCategory}</Badge>
                      </InlineStack>
                      {t.status === "OPEN" ? (
                        <Button
                          size="micro"
                          variant="primary"
                          onClick={() => {
                            const fd = new FormData();
                            fd.set("intent", "resolve_feedback");
                            fd.set("ticketId", t.id);
                            submit(fd, { method: "post" });
                          }}
                        >
                          Mark Remediated
                        </Button>
                      ) : null}
                    </InlineStack>
                    <p style={{ margin: "6px 0 4px", fontSize: 12.5 }}>{t.sanitizedDescription}</p>
                    <div style={{ fontSize: 11.5, color: "#64748b" }}>
                      Page: <code>{t.pagePath}</code> · Assistive Tech: {t.assistiveTech} · SLA Due:{" "}
                      {t.slaDueAt}
                    </div>
                  </div>
                ))
              )}
            </BlockStack>
          </Card>
        </InlineGrid>
      </BlockStack>
    </Page>
  );
}
