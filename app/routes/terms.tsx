import {
  AppProvider as PolarisAppProvider,
  BlockStack,
  Card,
  List,
  Page,
  Text,
} from "@shopify/polaris";
import enTranslations from "@shopify/polaris/locales/en.json";

export default function TermsOfServiceRoute() {
  return (
    <PolarisAppProvider i18n={enTranslations}>
      <Page
        narrowWidth
        title="AccessLedger Terms of Service"
        subtitle="Effective December 2026 · Northfield Software LTD"
        backAction={{ content: "Home", url: "/" }}
      >
        <BlockStack gap="400">
          <Card>
            <BlockStack gap="300">
              <Text as="h2" variant="headingMd">
                1. Scope of Service &amp; Non-Legal-Advice Disclaimer
              </Text>
              <Text as="p" variant="bodyMd">
                AccessLedger provides automated technical accessibility scanning (Deque{" "}
                <code>axe-core</code>, Shopify Liquid AST analysis, W3C contrast calculation),
                3rd-party app attribution, AI-assisted product alt-text generation, unified{" "}
                <code>.diff</code> patch generation, and VPAT 2.5 / EN 301 549 documentation tools.
                Automated tools accelerate technical remediation and evidentiary documentation but
                do not constitute formal legal representation or guarantee immunity from third-party
                claims; merchants remain responsible for final human assistive-technology review and
                applying exported Liquid patches.
              </Text>
            </BlockStack>
          </Card>

          <Card>
            <BlockStack gap="300">
              <Text as="h2" variant="headingMd">
                2. Native Shopify Billing, Free Trial &amp; Plan Quotas
              </Text>
              <List type="bullet">
                <List.Item>
                  Paid subscriptions (<strong>Starter $29/mo</strong>,{" "}
                  <strong>Growth $79/mo</strong>, <strong>Scale $179/mo</strong>) are billed
                  exclusively via the native Shopify Billing API with a 14-day free trial.
                </List.Item>
                <List.Item>
                  Shopify Partner development stores automatically execute test charges (
                  <code>isTest: true</code>) at zero cost.
                </List.Item>
                <List.Item>
                  Merchants may downgrade to the Free plan or uninstall at any time directly within
                  Shopify Admin.
                </List.Item>
              </List>
            </BlockStack>
          </Card>
        </BlockStack>
      </Page>
    </PolarisAppProvider>
  );
}
