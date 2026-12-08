import polarisStyles from "@shopify/polaris/build/esm/styles.css?url";
import diff2htmlStyles from "diff2html/bundles/css/diff2html.min.css?url";
import type { LinksFunction, LoaderFunctionArgs } from "react-router";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLoaderData,
  useRouteError,
} from "react-router";
import studioStyles from "~/styles/studio.css?url";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const pathname = new URL(request.url).pathname;
  const isEmbeddedRoute = pathname.startsWith("/app") && !pathname.startsWith("/apps/");
  return {
    apiKey: isEmbeddedRoute ? process.env.SHOPIFY_API_KEY || "" : "",
    isEmbeddedRoute,
  };
};

export const links: LinksFunction = () => [
  { rel: "preconnect", href: "https://cdn.shopify.com/" },
  {
    rel: "stylesheet",
    href: "https://cdn.shopify.com/static/fonts/inter/v4/styles.css",
  },
  { rel: "stylesheet", href: polarisStyles },
  { rel: "stylesheet", href: diff2htmlStyles },
  { rel: "stylesheet", href: studioStyles },
];

export default function Root() {
  const { apiKey, isEmbeddedRoute } = useLoaderData<typeof loader>();

  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        {isEmbeddedRoute && apiKey ? (
          <>
            <meta name="shopify-api-key" content={apiKey} />
            <script src="https://cdn.shopify.com/shopifycloud/app-bridge.js" />
          </>
        ) : null}
        <Meta />
        <Links />
      </head>
      <body>
        <Outlet />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const isProd = process.env.NODE_ENV === "production";
  const title = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : "Unexpected Application Error";
  const detail = isRouteErrorResponse(error)
    ? typeof error.data === "string"
      ? error.data
      : "An error occurred while loading this page."
    : !isProd && error instanceof Error
      ? error.message
      : "Something went wrong. Please reload the page or contact support.";

  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>{title} — AccessLedger</title>
        <Meta />
        <Links />
      </head>
      <body style={{ fontFamily: "Inter, system-ui, sans-serif", padding: "2rem" }}>
        <main style={{ maxWidth: 580, margin: "0 auto" }}>
          <h1 style={{ fontSize: "1.25rem", fontWeight: 600, marginBottom: "0.5rem" }}>
            {title}
          </h1>
          <p style={{ color: "#4a5568", lineHeight: 1.5 }}>{detail}</p>
        </main>
        <Scripts />
      </body>
    </html>
  );
}
