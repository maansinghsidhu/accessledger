import {
  AppProvider as PolarisAppProvider,
  Banner,
  BlockStack,
  Button,
  Card,
  FormLayout,
  Page,
  Text,
  TextField,
} from "@shopify/polaris";
import enTranslations from "@shopify/polaris/locales/en.json";
import {
  LoginErrorType,
  type LoginError,
} from "@shopify/shopify-app-react-router/server";
import { useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { login } from "~/shopify.server";

interface LoginErrorMessage {
  shop?: string;
}

function mapLoginError(loginErrors: LoginError): LoginErrorMessage {
  if (loginErrors?.shop === LoginErrorType.MissingShop) {
    return { shop: "Please enter your Shopify store domain to sign in." };
  }
  if (loginErrors?.shop === LoginErrorType.InvalidShop) {
    return {
      shop: "Please enter a valid Shopify domain (for example, your-store.myshopify.com).",
    };
  }
  return {};
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  if (!url.searchParams.has("shop")) {
    return { errors: {} as LoginErrorMessage };
  }
  const errors = mapLoginError(await login(request));
  return { errors };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const errors = mapLoginError(await login(request));
  return { errors };
};

export default function AuthLoginRoute() {
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [shop, setShop] = useState("");

  const errors = actionData?.errors ?? loaderData.errors;
  const isSubmitting = navigation.state === "submitting";

  return (
    <PolarisAppProvider i18n={enTranslations}>
      <Page narrowWidth title="Sign in to AccessLedger">
        <BlockStack gap="400">
          {errors.shop ? (
            <Banner tone="critical" title="Sign-in error">
              <p>{errors.shop}</p>
            </Banner>
          ) : null}

          <Card>
            <Form method="post">
              <FormLayout>
                <Text as="h2" variant="headingMd">
                  Connect your Shopify store
                </Text>
                <TextField
                  type="text"
                  name="shop"
                  label="Shop domain"
                  helpText="your-brand.myshopify.com"
                  value={shop}
                  onChange={setShop}
                  autoComplete="on"
                  error={errors.shop}
                />
                <Button submit variant="primary" loading={isSubmitting}>
                  Open AccessLedger Studio
                </Button>
              </FormLayout>
            </Form>
          </Card>
        </BlockStack>
      </Page>
    </PolarisAppProvider>
  );
}
