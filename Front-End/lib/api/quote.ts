import type { LiveQuoteResponse } from "./types";

/** Client-side fetcher goes through the Next rewrite/proxy to avoid leaking a backend port into the browser. */
export const liveQuoteFetcher = (ticker: string): Promise<LiveQuoteResponse> =>
  fetch(`/api/stocks/${ticker}/quote`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(60000),
  }).then((res) => res.json() as Promise<LiveQuoteResponse>);
