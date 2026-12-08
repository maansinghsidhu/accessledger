export async function triggerAuthenticatedDownload(
  endpointUrl: string,
  fallbackFilename: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const response = await fetch(endpointUrl, {
      method: "GET",
      credentials: "same-origin",
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      return {
        ok: false,
        error: errText || `Download failed with HTTP ${response.status}`,
      };
    }

    const disposition = response.headers.get("content-disposition") ?? "";
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const filename = match?.[1] ?? fallbackFilename;

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to download export.",
    };
  }
}
