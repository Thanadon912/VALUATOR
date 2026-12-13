"use client";

import useSWR from "swr";

import { normalizeTicker } from "@/lib/validation/ticker";

async function fetchPreparedData(url: string) {
  const timeout = url.endsWith("/news") ? 30_000 : 90_000;
  const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (!response.ok) {
    if (url.endsWith("/news")) {
      throw new Error(`News provider returned HTTP ${response.status}.`);
    }
    let detail = `API error ${response.status}`;
    try {
      const body = await response.json();
      if (body?.detail) detail = `${detail}: ${body.detail}`;
    } catch {
      // Preserve the HTTP status when an upstream error has no JSON body.
    }
    throw new Error(detail);
  }
  return response.json();
}

function WarmRequest({ url }: { url: string }) {
  useSWR(url, fetchPreparedData, {
    revalidateOnFocus: false,
    shouldRetryOnError: !url.endsWith("/news"),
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
