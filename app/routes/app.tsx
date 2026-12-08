import { NavMenu } from "@shopify/app-bridge-react";
import { AppProvider as PolarisAppProvider, Box, ProgressBar } from "@shopify/polaris";
import enTranslations from "@shopify/polaris/locales/en.json";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { type ComponentProps, useEffect, useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import {
  Link,
  Outlet,
  useNavigate,
  useNavigation,
  useRouteError,
} from "react-router";
import {
  getOrCreateShopSettings,
  syncSubscriptionTier,
} from "~/services/billing.server";
import { authenticate } from "~/shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  await getOrCreateShopSettings(session.shop);

  const url = new URL(request.url);
  if (url.searchParams.has("charge_id")) {
    try {
      await syncSubscriptionTier(session.shop, admin);
    } catch {
      // Non-fatal in dev/test environments
    }
  }

  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    shop: session.shop,
  };
};

type PolarisLinkProps = ComponentProps<"a"> & {
  url: string;
  external?: boolean;
};

function PolarisRouterLink({
  url,
  external,
  children,
  ...rest
}: PolarisLinkProps) {
  const isExternal =
    external ||
    /^(https?:\/\/|mailto:|tel:)/i.test(url) ||
    rest.target === "_blank";

  if (isExternal) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" {...rest}>
        {children}
      </a>
    );
  }

  return (
    <Link to={url} {...rest}>
      {children}
    </Link>
  );
}

export default function AccessLedgerAppLayout() {
  const navigate = useNavigate();
  const navigation = useNavigation();
  const isNavigating = navigation.state === "loading";
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const handleNavigate = (event: Event) => {
      const target = event.target as HTMLElement | null;
      const href = target?.getAttribute("href");
      if (href) {
        navigate(href);
      }
    };
    document.addEventListener("shopify:navigate", handleNavigate);
    return () => {
      document.removeEventListener("shopify:navigate", handleNavigate);
    };
  }, [navigate]);

  return (
    <PolarisAppProvider i18n={enTranslations} linkComponent={PolarisRouterLink}>
      {mounted ? (
        <NavMenu>
          <Link to="/app" rel="home">
            Command Center
          </Link>
          <Link to="/app/audit">Theme &amp; Store Audit</Link>
          <Link to="/app/blame">3rd-Party App Blame</Link>
          <Link to="/app/alt-studio">AI Alt-Text Studio</Link>
          <Link to="/app/patches">Liquid Patch Lab</Link>
          <Link to="/app/eaa-portal">EAA Statement &amp; Portals</Link>
          <Link to="/app/vault">Defense Vault &amp; Exports</Link>
          <Link to="/app/settings">Settings &amp; Billing</Link>
        </NavMenu>
      ) : null}
      {isNavigating ? (
        <Box paddingBlockEnd="100">
          <ProgressBar progress={75} size="small" tone="primary" />
        </Box>
      ) : null}
      <Outlet />
    </PolarisAppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
