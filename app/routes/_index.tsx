import {
  AppProvider as PolarisAppProvider,
  BlockStack,
  Button,
  Card,
  FormLayout,
  InlineGrid,
  InlineStack,
  Page,
  Text,
  TextField,
} from "@shopify/polaris";
import enTranslations from "@shopify/polaris/locales/en.json";
import { useState } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { Form, Link, redirect, useLoaderData } from "react-router";
import { login } from "~/shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }
  return { showForm: Boolean(login) };
};

export default function LandingIndexRoute() {
  const { showForm } = useLoaderData<typeof loader>();
  const [shop, setShop] = useState("");

  return (
    <PolarisAppProvider i18n={enTranslations}>
      <Page
        narrowWidth
        title="AccessLedger — WCAG 2.2 AA, EU Accessibility Act & 3rd-Party App Blame Suite"
      >
        <BlockStack gap="500">
          <div className="al-hero-studio">
            <BlockStack gap="300">
              <div>
                <span className="al-glass-pill">
                  ZERO JS OVERLAYS · ZERO CUSTOMER PII · ZERO WRITE_THEMES RISK
                </span>
              </div>
              <Text as="h2" variant="headingLg">
                Code-Level WCAG 2.2 AA &amp; EAA (EN 301 549) Studio for Shopify
              </Text>
              <p style={{ margin: 0, color: "#cbd5e1", lineHeight: 1.6 }}>
                Audit real Online Store 2.0 Liquid ASTs and live DOMs with Deque{" "}
                <code>axe-core</code>, isolate 3rd-party app violations from native theme code,
                remediate product media alt text with Vertex AI Gemini &amp; 1-click rollback,
                publish a zero-JS 24-language EU Accessibility Statement, and export SHA-256 VPAT
                2.5 defense dossiers.
              </p>
            </BlockStack>
          </div>

          {showForm ? (
            <Card>
              <Form method="post" action="/auth/login">
                <FormLayout>
                  <TextField
                    name="shop"
                    label="Shopify Store Domain"
                    value={shop}
                    onChange={setShop}
                    placeholder="your-brand.myshopify.com"
                    helpText="Enter your .myshopify.com domain to open AccessLedger inside Shopify Admin."
                    autoComplete="on"
                  />
                  <Button submit variant="primary">
                    Launch AccessLedger Studio
                  </Button>
                </FormLayout>
              </Form>
            </Card>
          ) : null}

          <InlineGrid columns={{ xs: 1, sm: 3 }} gap="400">
            <Card>
              <BlockStack gap="200">
                <Text as="h3" variant="headingSm">
                  3rd-Party App Blame Auditor
                </Text>
                <Text as="p" variant="bodySm" tone="subdued">
                  Separate theme Liquid defects from external review, popup, chat, and broken
                  overlay widgets with ready-to-send vendor escalation tickets.
                </Text>
              </BlockStack>
            </Card>
            <Card>
              <BlockStack gap="200">
                <Text as="h3" variant="headingSm">
                  AI Alt-Text &amp; Split Diff Lab
                </Text>
                <Text as="p" variant="bodySm" tone="subdued">
                  Sync non-stuffed WCAG 1.1.1 alt text with instant snapshot rollback and export
                  GitHub-grade unified Liquid/ARIA <code>.diff</code> &amp; <code>.zip</code> packs.
                </Text>
              </BlockStack>
            </Card>
            <Card>
              <BlockStack gap="200">
                <Text as="h3" variant="headingSm">
                  24-Language EAA Seal &amp; VPAT
                </Text>
                <Text as="p" variant="bodySm" tone="subdued">
                  Zero-JS EU Directive 2019/882 statement block, anonymous barrier intake, and
                  QR-verified SHA-256 VPAT / EN 301 549 PDFs.
                </Text>
              </BlockStack>
            </Card>
          </InlineGrid>

          <InlineStack gap="400" align="center">
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/terms">Terms of Service</Link>
            <Link to="/support">Support &amp; EAA FAQ</Link>
          </InlineStack>
        </BlockStack>
      </Page>
    </PolarisAppProvider>
  );
}
