import { NavMenu } from "@shopify/app-bridge-react";
import { AppProvider as PolarisAppProvider, Box, ProgressBar } from "@shopify/polaris";
import enTranslations from "@shopify/polaris/locales/en.json";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { type ComponentProps, useEffect, useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import {
  isRouteErrorResponse,
  Link,
  Outlet,
  redirect,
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
  const url = new URL(request.url);
  if (
    !request.headers.get("authorization") &&
    !url.searchParams.has("shop") &&
    !url.searchParams.has("id_token") &&
    !url.searchParams.has("hmac") &&
    !url.searchParams.has("host")
  ) {
    return redirect("/auth/login");
  }

  const { session, admin } = await authenticate.admin(request);
  await getOrCreateShopSettings(session.shop);

  const isInitialEntry =
    url.pathname === "/app" &&
    (url.searchParams.has("id_token") || url.searchParams.has("shop"));

  if (url.searchParams.has("charge_id") || isInitialEntry) {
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

function extractTrustedRedirectUrl(rawData: unknown): string | null {
  if (typeof rawData !== "string") return null;
  const match = rawData.match(/window\.open\(\s*"([^"]+)"/);
  if (!match?.[1]) return null;
  try {
    const parsed = new URL(match[1]);
    if (
      parsed.protocol === "https:" &&
      (parsed.hostname === "admin.shopify.com" ||
        parsed.hostname.endsWith(".myshopify.com") ||
        (typeof window !== "undefined" && parsed.origin === window.location.origin))
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function ErrorBoundary() {
  const error = useRouteError();
  const isAuthOrRouteResponse = isRouteErrorResponse(error);

  useEffect(() => {
    if (!isAuthOrRouteResponse) return;
    const redirectUrl = extractTrustedRedirectUrl(error.data);
    if (redirectUrl) {
      window.open(redirectUrl, "_top");
      return;
    }
    if (error.status === 200 || error.status === 401 || error.status === 302) {
      window.location.reload();
    }
  }, [isAuthOrRouteResponse, error]);

  if (isAuthOrRouteResponse) {
    return (
      <div
        style={{
          fontFamily: "Inter, system-ui, sans-serif",
          padding: "2rem",
          color: "#5c5f62",
        }}
      >
        Refreshing Shopify session…
      </div>
    );
  }

  return boundary.error(error);
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
