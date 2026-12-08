import {
  Badge,
  Banner,
  BlockStack,
  Button,
  Card,
  EmptyState,
  InlineStack,
  Page,
  Text,
} from "@shopify/polaris";
import { useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useActionData, useLoaderData, useSubmit } from "react-router";
import { BlameStackedBar } from "~/components/BlameStackedBar";
import { triggerAuthenticatedDownload } from "~/components/downloadHelper.client";
import { db } from "~/db.server";
import { seedDemoDataset } from "~/services/demoSeeder.server";
import { authenticate } from "~/shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;

  const [settings, tickets] = await Promise.all([
    db.shopSettings.findUnique({ where: { shop } }),
    db.vendorEscalationTicket.findMany({
      where: { shop },
      orderBy: { scoreImpactPoints: "desc" },
    }),
  ]);

  return {
    overallScore: settings?.latestOverallScore ?? 0,
    themeNativeScore: settings?.latestThemeScore ?? 0,
    appAdjustedDrag: settings?.latestAppDragPoints ?? 0,
    tickets: tickets.map((t) => ({
      id: t.id,
      appSlug: t.appSlug,
      appName: t.appName,
      appCategory: t.appCategory,
      isOverlayWidget: t.isOverlayWidget,
      violationCount: t.violationCount,
      scoreImpactPoints: t.scoreImpactPoints,
      vendorSupportEmail: t.vendorSupportEmail,
      ticketSubject: t.ticketSubject,
      ticketMarkdownBody: t.ticketMarkdownBody,
      status: t.status,
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const fd = await request.formData();
  const intent = String(fd.get("intent") ?? "");

  if (intent === "mark_sent") {
    const ticketId = String(fd.get("ticketId") ?? "");
    await db.vendorEscalationTicket.updateMany({
      where: { id: ticketId, shop },
      data: { status: "SENT" },
    });
    return { ok: true, message: "Vendor escalation ticket marked as sent for EAA audit trail." };
  }

  if (intent === "seed_demo") {
    await seedDemoDataset(shop);
    return { ok: true, message: "Seeded 3rd-party app blame & broken overlay tickets." };
  }

  return { ok: false, message: "Unknown action." };
};

export default function ThirdPartyAppBlameRoute() {
  const data = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadErr, setDownloadErr] = useState<string | null>(null);

  const overlayTickets = data.tickets.filter((t) => t.isOverlayWidget);

  const copyMarkdown = (id: string, md: string) => {
    setCopiedId(id);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(md).catch(() => {});
    }
  };

  const handleDownloadPack = async (fmt: "VENDOR_ESCALATION_PACK_CSV" | "VENDOR_ESCALATION_MARKDOWN") => {
    setDownloadErr(null);
    const ext = fmt === "VENDOR_ESCALATION_PACK_CSV" ? "csv" : "md";
    const res = await triggerAuthenticatedDownload(
      `/api/vault-export?download=${fmt}`,
      `AccessLedger-Vendor-Escalation-Pack.${ext}`,
    );
    if (!res.ok) {
      setDownloadErr(res.error ?? "Upgrade to Growth ($79/mo) to export bulk Vendor Escalation Packs.");
    }
  };

  return (
    <Page
      title="3rd-Party App Blame & Vendor Escalation Center"
      subtitle="Forensic Isolation of External App Widgets vs. Native Online Store 2.0 Theme Code"
      primaryAction={{
        content: "Export Vendor Escalation Markdown Pack",
        onAction: () => handleDownloadPack("VENDOR_ESCALATION_MARKDOWN"),
      }}
      secondaryActions={[
        {
          content: "Export Vendor Blame CSV",
          onAction: () => handleDownloadPack("VENDOR_ESCALATION_PACK_CSV"),
        },
      ]}
    >
      <BlockStack gap="400">
        {actionData?.message ? (
          <Banner tone="success">{actionData.message}</Banner>
        ) : null}
        {downloadErr ? (
          <Banner tone="warning" title="Plan Entitlement Notice">
            <p>{downloadErr}</p>
          </Banner>
        ) : null}

        {overlayTickets.map((ov) => (
          <div key={ov.id} className="al-overlay-alert">
            <BlockStack gap="200">
              <InlineStack align="space-between" blockAlign="center">
                <Text as="h2" variant="headingMd">
                  Ironic Broken Overlay Detector: {ov.appName} (-{ov.scoreImpactPoints} pts)
                </Text>
                <Badge tone="critical">IMMEDIATE REMOVAL RECOMMENDED</Badge>
              </InlineStack>
              <Text as="p" variant="bodySm">
                Runtime JavaScript overlay toolbars mutate ARIA roles after page paint, clash with
                native screen readers (NVDA, JAWS, VoiceOver), and are explicitly rejected under EU
                EN 301 549 guidance. Disable this App Embed in Shopify Theme Editor and copy the
                decommissioning record below for your legal file.
              </Text>
            </BlockStack>
          </div>
        ))}

        {data.tickets.length === 0 ? (
          <Card>
            <EmptyState
              heading="No 3rd-Party App Violations Isolated Yet"
              action={{
                content: "Load Demo App Blame Dataset",
                onAction: () => {
                  const fd = new FormData();
                  fd.set("intent", "seed_demo");
                  submit(fd, { method: "post" });
                },
              }}
              image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
            >
              <p>
                AccessLedger parses script tags, DOM widget selectors, and{" "}
                <code>settings_data.json</code> App Embeds across 25+ Shopify apps.
              </p>
            </EmptyState>
          </Card>
        ) : (
          <>
            <Card>
              <BlockStack gap="200">
                <InlineStack align="space-between">
                  <Text as="h2" variant="headingMd">
                    Per-Vendor Compliance Score Drag (Native Theme {data.themeNativeScore}/100 → Live{" "}
                    {data.overallScore}/100)
                  </Text>
                  <Badge tone="critical">{`Total 3rd-Party Drag: -${data.appAdjustedDrag} pts`}</Badge>
                </InlineStack>
                <BlameStackedBar
                  items={data.tickets.map((t) => ({
                    name: t.appName.slice(0, 32),
                    dragPoints: t.scoreImpactPoints,
                    violations: t.violationCount,
                    isOverlay: t.isOverlayWidget,
                  }))}
                />
              </BlockStack>
            </Card>

            {data.tickets.map((ticket) => (
              <Card key={ticket.id}>
                <BlockStack gap="300">
                  <InlineStack align="space-between" blockAlign="center">
                    <BlockStack gap="050">
                      <InlineStack gap="200" blockAlign="center">
                        <Text as="h3" variant="headingMd">
                          {ticket.appName}
                        </Text>
                        <Badge tone={ticket.isOverlayWidget ? "critical" : "info"}>
                          {ticket.appCategory}
                        </Badge>
                        <Badge tone="critical">{`-${ticket.scoreImpactPoints} pts (${ticket.violationCount} issue${ticket.violationCount > 1 ? "s" : ""})`}</Badge>
                        <Badge tone={ticket.status === "SENT" ? "success" : "attention"}>
                          {ticket.status}
                        </Badge>
                      </InlineStack>
                      <Text as="p" variant="bodySm" tone="subdued">
                        Subject: <strong>{ticket.ticketSubject}</strong>{" "}
                        {ticket.vendorSupportEmail ? `· Support: ${ticket.vendorSupportEmail}` : ""}
                      </Text>
                    </BlockStack>

                    <InlineStack gap="200">
                      <Button
                        size="slim"
                        variant="primary"
                        onClick={() => copyMarkdown(ticket.id, ticket.ticketMarkdownBody)}
                      >
                        {copiedId === ticket.id ? "Copied Ticket Markdown" : "Copy Escalation Ticket"}
                      </Button>
                      {ticket.vendorSupportEmail ? (
                        <Button
                          size="slim"
                          url={`mailto:${ticket.vendorSupportEmail}?subject=${encodeURIComponent(ticket.ticketSubject)}&body=${encodeURIComponent(ticket.ticketMarkdownBody.slice(0, 1600))}`}
                          external
                        >
                          Email Vendor
                        </Button>
                      ) : null}
                      {ticket.status !== "SENT" ? (
                        <Button
                          size="slim"
                          onClick={() => {
                            const fd = new FormData();
                            fd.set("intent", "mark_sent");
                            fd.set("ticketId", ticket.id);
                            submit(fd, { method: "post" });
                          }}
                        >
                          Log as Escalated
                        </Button>
                      ) : null}
                    </InlineStack>
                  </InlineStack>

                  <div className="al-code-terminal">
                    <div className="al-code-terminal-bar">
                      <span>Ready-to-Send Engineering Escalation Evidence ({ticket.appSlug}.md)</span>
                      <span>WCAG 2.2 AA &amp; EN 301 549 Chapter 9</span>
                    </div>
                    <div className="al-code-terminal-body" style={{ maxHeight: 220, overflowY: "auto" }}>
                      {ticket.ticketMarkdownBody}
                    </div>
                  </div>
                </BlockStack>
              </Card>
            ))}
          </>
        )}
      </BlockStack>
    </Page>
  );
}
