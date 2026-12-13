const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

export async function fetchValuationResponse(url: string) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(url, { signal: AbortSignal.timeout(90_000) });
    if (response.ok) return response.json();

    if (attempt < 2 && RETRYABLE_STATUSES.has(response.status)) {
      const retryAfter = Number(response.headers.get("Retry-After"));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1_000, 5_000)
        : 500 * (attempt + 1);
      // Keep the SWR request pending while a transient capacity error recovers.
      await new Promise((resolve) => setTimeout(resolve, delay));
      continue;
    }

    let detail = `API error ${response.status}`;
    try {
      const body = await response.json();
      const message = typeof body?.detail === "string"
        ? body.detail
        : typeof body?.detail?.message === "string" ? body.detail.message : null;
      if (message) detail = `${detail}: ${message}`;
    } catch {
      // Preserve the HTTP status when an upstream error has no JSON body.
    }
    throw new Error(detail);
  }
  throw new Error("Valuation request did not complete.");
}
