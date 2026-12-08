import {
  AppProvider as PolarisAppProvider,
  BlockStack,
  Card,
  List,
  Page,
  Text,
} from "@shopify/polaris";
import enTranslations from "@shopify/polaris/locales/en.json";

export default function SupportRoute() {
  return (
    <PolarisAppProvider i18n={enTranslations}>
      <Page
        narrowWidth
        title="AccessLedger Support & Compliance FAQ"
        subtitle="Northfield Software LTD · Response SLA < 24 Business Hours"
        backAction={{ content: "Home", url: "/" }}
      >
        <BlockStack gap="400">
          <Card>
            <BlockStack gap="200">
              <Text as="h2" variant="headingMd">
                Direct Merchant &amp; Agency Support
              </Text>
              <Text as="p" variant="bodyMd">
                Email:{" "}
                <a href="mailto:maanindersinghsidhu@gmail.com">maanindersinghsidhu@gmail.com</a>
              </Text>
              <Text as="p" variant="bodySm" tone="subdued">
                Include your <code>.myshopify.com</code> store domain and, if applicable, the
                relevant VPAT SHA-256 digest or 3rd-party app escalation slug.
              </Text>
            </BlockStack>
          </Card>

          <Card>
            <BlockStack gap="300">
              <Text as="h2" variant="headingMd">
                Frequently Asked Questions
              </Text>
              <List type="number">
                <List.Item>
                  <strong>Why doesn&apos;t AccessLedger inject a JavaScript accessibility toolbar?</strong>{" "}
                  European Disability Forum (EDF) guidance and US ADA settlements repeatedly cite
                  runtime JS overlays as non-compliant. AccessLedger fixes real product alt text via
                  GraphQL and exports deterministic Liquid/ARIA <code>.diff</code> patches with 0 KB
                  of storefront JavaScript.
                </List.Item>
                <List.Item>
                  <strong>How do I roll back an AI alt-text update?</strong> Open{" "}
                  <strong>AI Alt-Text Studio</strong> inside Shopify Admin and click{" "}
                  <strong>Rollback</strong> on any synced media card to restore its pre-mutation
                  snapshot instantly.
                </List.Item>
                <List.Item>
                  <strong>How do I enable the 24-language EAA Accessibility Statement?</strong>{" "}
                  Upgrade to Starter ($29/mo) or higher, open <strong>EAA Statement &amp; Portals</strong>,
                  and click <strong>Add EAA Seal in Theme Editor</strong> to place the zero-JS block
                  in your footer.
                </List.Item>
              </List>
            </BlockStack>
          </Card>
        </BlockStack>
      </Page>
    </PolarisAppProvider>
  );
}
