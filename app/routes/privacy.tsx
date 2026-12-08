import {
  AppProvider as PolarisAppProvider,
  BlockStack,
  Card,
  Divider,
  List,
  Page,
  Text,
} from "@shopify/polaris";
import enTranslations from "@shopify/polaris/locales/en.json";

export default function PrivacyPolicyRoute() {
  return (
    <PolarisAppProvider i18n={enTranslations}>
      <Page
        narrowWidth
        title="AccessLedger Privacy Policy"
        subtitle="Effective December 2026 · Zero Customer PII & Zero write_themes Architecture"
        backAction={{ content: "Home", url: "/" }}
      >
        <BlockStack gap="400">
          <Card>
            <BlockStack gap="300">
              <Text as="h2" variant="headingMd">
                1. Zero Customer PII Principle &amp; Strict Minimal OAuth Scopes
              </Text>
              <Text as="p" variant="bodyMd">
                AccessLedger is operated by Northfield Software LTD exclusively for storefront
                WCAG 2.2 Level AA &amp; European Accessibility Act (Directive (EU) 2019/882 / EN
                301 549) auditing, product media alternative-text governance, and code-level patch
                generation. We never collect, query, or store shopper Personally Identifiable
                Information (PII).
              </Text>
              <List type="bullet">
                <List.Item>
                  <strong>Minimal Shopify Scopes:</strong> AccessLedger requests strictly{" "}
                  <code>read_products</code>, <code>write_products</code>,{" "}
                  <code>read_themes</code>, and <code>read_content</code>. We request{" "}
                  <strong>zero</strong> <code>read_orders</code>, <strong>zero</strong>{" "}
                  <code>read_customers</code>, and <strong>zero</strong> <code>write_themes</code>{" "}
                  permissions.
                </List.Item>
                <List.Item>
                  <strong>Anonymous Consumer Barrier Intake:</strong> Our EAA Article 13 storefront
                  barrier feedback form collects zero shopper names, emails, phone numbers, or
                  order IDs, and enforces automated server-side regex PII redaction before storage.
                </List.Item>
              </List>
            </BlockStack>
          </Card>

          <Card>
            <BlockStack gap="300">
              <Text as="h2" variant="headingMd">
                2. Server-Side Vertex AI, SSRF Isolation &amp; Cryptographic Portal Tokens
              </Text>
              <List type="bullet">
                <List.Item>
                  <strong>Google Cloud Vertex AI:</strong> AI alt-text and Liquid patch refinement
                  execute strictly server-side using Workload Identity / IAM Application Default
                  Credentials. Merchant product titles and theme snippets are never used to train
                  foundation models.
                </List.Item>
                <List.Item>
                  <strong>SHA-256 Hashed Verification Links:</strong> Public legal and authority
                  verification links are stored strictly as one-way SHA-256 hashes (
                  <code>tokenHash</code>), support expiration and instant revocation, and expose
                  zero shopper data.
                </List.Item>
              </List>
            </BlockStack>
          </Card>

          <Card>
            <BlockStack gap="300">
              <Text as="h2" variant="headingMd">
                3. GDPR, UK GDPR, CCPA &amp; Shopify Mandatory Redaction Webhooks
              </Text>
              <List type="bullet">
                <List.Item>
                  <code>customers/data_request</code> &amp; <code>customers/redact</code>:
                  HMAC-verified and acknowledged immediately (zero shopper PII held).
                </List.Item>
                <List.Item>
                  <code>app/uninstalled</code> &amp; <code>shop/redact</code>: Permanently
                  cascade-deletes all shop sessions, audit runs, findings, patches, media alt
                  snapshots, portal hashes, and AI usage logs.
                </List.Item>
              </List>
              <Divider />
              <Text as="p" variant="bodySm" tone="subdued">
                Data Protection Contact:{" "}
                <a href="mailto:maanindersinghsidhu@gmail.com">maanindersinghsidhu@gmail.com</a> ·
                Northfield Software LTD
              </Text>
            </BlockStack>
          </Card>
        </BlockStack>
      </Page>
    </PolarisAppProvider>
  );
}
