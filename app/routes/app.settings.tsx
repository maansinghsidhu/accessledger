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
  Text,
  TextField,
} from "@shopify/polaris";
import { useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useActionData, useLoaderData, useNavigation, useSubmit } from "react-router";
import { db } from "~/db.server";
import { SsrfBlockedError, validateExternalHttpsWebhookUrl } from "~/engine/ssrfGuard";
import {
  PLAN_LIMITS,
  type PlanTier,
  getShopEntitlements,
  resolveBillingTestMode,
  syncSubscriptionTier,
} from "~/services/billing.server";
import { seedDemoDataset } from "~/services/demoSeeder.server";
import { resolvePublicOrigin } from "~/services/security.server";
import { PLAN_NAMES, authenticate } from "~/shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  const shop = session.shop;

  const url = new URL(request.url);
  if (url.searchParams.has("charge_id")) {
    try {
      await syncSubscriptionTier(shop, admin);
    } catch {
      // Non-fatal in local/test environments
    }
  }

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const [entitlements, aiLogs] = await Promise.all([
    getShopEntitlements(shop),
    db.aiUsageLog.findMany({
      where: { shop, createdAt: { gte: monthStart } },
    }),
  ]);

  let cacheHits = 0;
  let promptTokens = 0;
  let candidatesTokens = 0;
  let estimatedCostMicros = 0;
  for (const l of aiLogs) {
    if (l.cacheHit) cacheHits += 1;
    promptTokens += l.promptTokens;
    candidatesTokens += l.candidatesTokens;
    estimatedCostMicros += l.estimatedCostMicros;
  }

  const s = entitlements.settings;
  return {
    shop,
    tier: entitlements.tier,
    usage: entitlements.usage,
    plans: Object.values(PLAN_LIMITS),
    settings: {
      companyLegalName: s.companyLegalName ?? "",
      accessibilityContactEmail: s.accessibilityContactEmail ?? "",
      eaaResponseSlaDays: String(s.eaaResponseSlaDays ?? 14),
      driftWebhookUrl: s.driftWebhookUrl ?? "",
    },
    aiTelemetry: {
      totalCalls: aiLogs.length,
      cacheHits,
      promptTokens,
      candidatesTokens,
      estimatedCostUsd: (estimatedCostMicros / 1_000_000).toFixed(4),
    },
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, admin, billing } = await authenticate.admin(request);
  const shop = session.shop;
  const fd = await request.formData();
  const intent = String(fd.get("intent") ?? "");

  if (intent === "save_profile") {
    const companyLegalName = String(fd.get("companyLegalName") ?? "").trim() || null;
    const accessibilityContactEmail =
      String(fd.get("accessibilityContactEmail") ?? "").trim() || null;
    const slaRaw = Number(fd.get("eaaResponseSlaDays") ?? 14);
    const eaaResponseSlaDays = Number.isFinite(slaRaw)
      ? Math.max(1, Math.min(90, Math.round(slaRaw)))
      : 14;
    const driftWebhookUrl = String(fd.get("driftWebhookUrl") ?? "").trim() || null;

    if (driftWebhookUrl) {
      try {
        await validateExternalHttpsWebhookUrl(driftWebhookUrl);
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof SsrfBlockedError
              ? err.message
              : "Outbound Drift Alert Webhook URL must be a valid public HTTPS endpoint.",
        };
      }
    }

    await db.shopSettings.update({
      where: { shop },
      data: {
        companyLegalName,
        accessibilityContactEmail,
        eaaResponseSlaDays,
        driftWebhookUrl,
      },
    });
    return { ok: true, message: "Saved EAA Economic Operator profile & Drift Guard configuration." };
  }

  if (intent === "select_plan") {
    const targetTier = String(fd.get("targetTier") ?? "FREE").toUpperCase() as PlanTier;
    const current = await getShopEntitlements(shop);

    if (targetTier === "FREE") {
      if (current.settings.billingSubscriptionId) {
        try {
          await billing.cancel({
            subscriptionId: current.settings.billingSubscriptionId,
            isTest: await resolveBillingTestMode(admin),
            prorate: true,
          });
        } catch {
          // Proceed with local Free reset if subscription already inactive
        }
      }
      await db.shopSettings.update({
        where: { shop },
        data: { planTier: "FREE", billingSubscriptionId: null },
      });
      return { ok: true, message: "Downgraded subscription to Free plan." };
    }

    const planName =
      targetTier === "SCALE"
        ? PLAN_NAMES.SCALE
        : targetTier === "GROWTH"
          ? PLAN_NAMES.GROWTH
          : PLAN_NAMES.STARTER;

    const isTest = await resolveBillingTestMode(admin);
    const appUrl = resolvePublicOrigin(request);

    await billing.request({
      plan: planName,
      isTest,
      returnUrl: `${appUrl}/app/settings`,
    });
    return null;
  }

  if (intent === "seed_demo") {
    await seedDemoDataset(shop);
    return { ok: true, message: "Reloaded full AccessLedger Demo Dataset." };
  }

  return { ok: false, message: "Unknown action." };
};

export default function SettingsAndBillingRoute() {
  const data = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();
  const isBusy = navigation.state !== "idle";

  const [companyLegalName, setCompanyLegalName] = useState(data.settings.companyLegalName);
  const [contactEmail, setContactEmail] = useState(data.settings.accessibilityContactEmail);
  const [slaDays, setSlaDays] = useState(data.settings.eaaResponseSlaDays);
  const [driftWebhookUrl, setDriftWebhookUrl] = useState(data.settings.driftWebhookUrl);

  return (
    <Page
      title="Compliance Profile, AI Telemetry & Native Shopify Billing"
      subtitle="14-Day Free Trial · Auto Test Charges on Partner Dev Stores · >97% Margin SHA-256 AI Cache"
      secondaryActions={[
        {
          content: "Reload Demo Dataset",
          loading: isBusy,
          onAction: () => {
            const fd = new FormData();
            fd.set("intent", "seed_demo");
            submit(fd, { method: "post" });
          },
        },
      ]}
    >
      <BlockStack gap="400">
        {actionData?.message ? (
          <Banner tone={actionData.ok ? "success" : "critical"}>{actionData.message}</Banner>
        ) : null}

        <InlineGrid columns={{ xs: 1, md: 4 }} gap="400">
          {data.plans.map((p) => {
            const isCurrent = data.tier === p.tier;
            return (
              <Card key={p.tier}>
                <BlockStack gap="300">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text as="h2" variant="headingMd">
                      {p.name}
                    </Text>
                    {isCurrent ? <Badge tone="success">ACTIVE</Badge> : null}
                  </InlineStack>

                  <div>
                    <Text as="span" variant="headingXl">
                      ${p.priceUsdMonthly}
                    </Text>
                    <Text as="span" variant="bodySm" tone="subdued">
                      /mo {p.trialDays > 0 ? `· ${p.trialDays}-day trial` : ""}
                    </Text>
                  </div>

                  <Divider />
                  <BlockStack gap="100">
                    <Text as="p" variant="bodySm">
                      •{" "}
                      {p.tier === "FREE"
                        ? "10 live sample AI alt-text writes"
                        : `${p.aiAltWritesPerMonth.toLocaleString()} AI alt writes / mo`}
                    </Text>
                    <Text as="p" variant="bodySm">
                      •{" "}
                      {p.tier === "FREE"
                        ? "1 sample Liquid .diff preview"
                        : `${p.aiPatchesPerMonth} AI Liquid patches + .zip`}
                    </Text>
                    <Text as="p" variant="bodySm">
                      •{" "}
                      {p.liveEaaStorefrontSeal
                        ? "Live 24-Lang EAA Seal & VPAT PDF"
                        : "Full Audit + App Blame + Preview PDF"}
                    </Text>
                    <Text as="p" variant="bodySm">
                      •{" "}
                      {p.maxActivePortalLinks === null
                        ? "Unlimited Legal/Agency Portals"
                        : `${p.maxActivePortalLinks} Legal Verification Portal(s)`}
                    </Text>
                  </BlockStack>

                  <Button
                    variant={isCurrent ? "secondary" : "primary"}
                    disabled={isCurrent}
                    loading={isBusy}
                    onClick={() => {
                      const fd = new FormData();
                      fd.set("intent", "select_plan");
                      fd.set("targetTier", p.tier);
                      submit(fd, { method: "post" });
                    }}
                  >
                    {isCurrent
                      ? "Current Plan"
                      : p.tier === "FREE"
                        ? "Downgrade to Free"
                        : `Start ${p.name} (14d Trial)`}
                  </Button>
                </BlockStack>
              </Card>
            );
          })}
        </InlineGrid>

        <InlineGrid columns={{ xs: 1, md: 2 }} gap="400">
          <Card>
            <BlockStack gap="300">
              <Text as="h2" variant="headingMd">
                EAA Economic Operator &amp; Drift Alert Webhook
              </Text>
              <FormLayout>
                <TextField
                  label="Company Legal Entity Name (Appears on VPAT & EAA Statement)"
                  value={companyLegalName}
                  onChange={setCompanyLegalName}
                  placeholder="Nordic Atelier Copenhagen ApS"
                  autoComplete="organization"
                />
                <TextField
                  label="Designated Accessibility Compliance Contact Email"
                  type="email"
                  value={contactEmail}
                  onChange={setContactEmail}
                  placeholder="compliance@yourbrand.eu"
                  autoComplete="email"
                />
                <TextField
                  label="Consumer Barrier Triage SLA (Calendar Days)"
                  type="number"
                  value={slaDays}
                  onChange={setSlaDays}
                  autoComplete="off"
                />
                <TextField
                  label="Outbound HTTPS / Slack Regression Webhook URL (Scale Plan)"
                  value={driftWebhookUrl}
                  onChange={setDriftWebhookUrl}
                  placeholder="https://hooks.slack.com/services/..."
                  helpText="Receives real-time JSON alerts on themes/publish and products/* accessibility regressions."
                  autoComplete="off"
                />
                <Button
                  variant="primary"
                  loading={isBusy}
                  onClick={() => {
                    const fd = new FormData();
                    fd.set("intent", "save_profile");
                    fd.set("companyLegalName", companyLegalName);
                    fd.set("accessibilityContactEmail", contactEmail);
                    fd.set("eaaResponseSlaDays", slaDays);
                    fd.set("driftWebhookUrl", driftWebhookUrl);
                    submit(fd, { method: "post" });
                  }}
                >
                  Save Compliance Settings
                </Button>
              </FormLayout>
            </BlockStack>
          </Card>

          <Card>
            <BlockStack gap="300">
              <Text as="h2" variant="headingMd">
                Vertex AI Gemini Usage &amp; SHA-256 Cache Telemetry ({data.usage.usageMonth})
              </Text>
              <Text as="p" variant="bodySm" tone="subdued">
                Server-side Google Cloud Vertex AI via IAM Application Default Credentials — zero
                API keys in client bundles, and unchanged media/Liquid hashes never re-bill.
              </Text>
              <Divider />
              <InlineStack align="space-between">
                <Text as="span" variant="bodyMd">
                  Total AI Studio Operations
                </Text>
                <Text as="span" variant="bodyMd" fontWeight="bold">
                  {data.aiTelemetry.totalCalls}
                </Text>
              </InlineStack>
              <InlineStack align="space-between">
                <Text as="span" variant="bodyMd">
                  SHA-256 Zero-Cost Cache Hits
                </Text>
                <Badge tone="success">{`${data.aiTelemetry.cacheHits} Hits`}</Badge>
              </InlineStack>
              <InlineStack align="space-between">
                <Text as="span" variant="bodyMd">
                  Prompt / Candidate Tokens
                </Text>
                <Text as="span" variant="bodyMd">
                  {data.aiTelemetry.promptTokens.toLocaleString()} /{" "}
                  {data.aiTelemetry.candidatesTokens.toLocaleString()}
                </Text>
              </InlineStack>
              <InlineStack align="space-between">
                <Text as="span" variant="bodyMd">
                  Estimated Vertex AI Compute Spend
                </Text>
                <Text as="span" variant="bodyMd" fontWeight="bold">
                  ${data.aiTelemetry.estimatedCostUsd} USD
                </Text>
              </InlineStack>
            </BlockStack>
          </Card>
        </InlineGrid>
      </BlockStack>
    </Page>
  );
}
