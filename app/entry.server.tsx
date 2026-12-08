import { PassThrough } from "node:stream";
import { createReadableStreamFromReadable } from "@react-router/node";
import { isbot } from "isbot";
import { renderToPipeableStream } from "react-dom/server";
import type { EntryContext } from "react-router";
import { ServerRouter } from "react-router";
import { addDocumentResponseHeaders } from "~/shopify.server";

export const streamTimeout = 5000;

export default async function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  reactRouterContext: EntryContext,
) {
  const pathname = new URL(request.url).pathname;
  const isAdminEmbedded = pathname.startsWith("/app") && !pathname.startsWith("/apps/");

  if (isAdminEmbedded) {
    addDocumentResponseHeaders(request, responseHeaders);
  }

  if (!responseHeaders.has("Content-Security-Policy")) {
    if (isAdminEmbedded) {
      responseHeaders.set(
        "Content-Security-Policy",
        "frame-ancestors https://admin.shopify.com https://*.myshopify.com;",
      );
    } else {
      responseHeaders.set("Content-Security-Policy", "frame-ancestors 'none';");
    }
  }

  if (!responseHeaders.has("X-Content-Type-Options")) {
    responseHeaders.set("X-Content-Type-Options", "nosniff");
  }
  if (!responseHeaders.has("Referrer-Policy")) {
    responseHeaders.set("Referrer-Policy", "strict-origin-when-cross-origin");
  }

  const userAgent = request.headers.get("user-agent");
  const callbackName = isbot(userAgent ?? "") ? "onAllReady" : "onShellReady";

  return new Promise((resolve, reject) => {
    const { pipe, abort } = renderToPipeableStream(
      <ServerRouter context={reactRouterContext} url={request.url} />,
      {
        [callbackName]: () => {
          const body = new PassThrough();
          const stream = createReadableStreamFromReadable(body);

          responseHeaders.set("Content-Type", "text/html");
          resolve(
            new Response(stream, {
              headers: responseHeaders,
              status: responseStatusCode,
            }),
          );
          pipe(body);
        },
        onShellError(error: unknown) {
          reject(error);
        },
        onError(error: unknown) {
          responseStatusCode = 500;
          console.error(error);
        },
      },
    );

    setTimeout(abort, streamTimeout + 1000);
  });
}
