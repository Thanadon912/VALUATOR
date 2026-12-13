"use client";

import useSWR from "swr";

import { fetchValuationResponse } from "@/lib/api/valuation";
import { normalizeTicker } from "@/lib/validation/ticker";

async function fetchPreparedData(url: string) {
  if (!url.endsWith("/news")) return fetchValuationResponse(url);
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`News provider returned HTTP ${response.status}.`);
  return response.json();
}

function WarmRequest({ url }: { url: string }) {
  useSWR(url, fetchPreparedData, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
    dedupingInterval: 30_000,
  });
  return null;
}

export function StockDataWarmup({ ticker }: { ticker: string }) {
  const normalized = normalizeTicker(ticker);
  if (!normalized) return null;

  // Each request has its own SWR key so News and all five engines begin together.
  // The visible page shares these responses instead of starting a second fetch.
  const urls = [
    `/api/stocks/${normalized}/news`,
    ...["asset-based", "dcf", "ddm", "relative", "residual-income"].map(
      (engine) => `/api/v1/valuation/${engine}?ticker=${normalized}`,
    ),
  ];

  return <>{urls.map((url) => <WarmRequest key={url} url={url} />)}</>;
}
