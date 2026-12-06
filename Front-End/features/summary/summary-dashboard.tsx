"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight, CircleDollarSign, FileQuestion, Landmark, ShieldAlert, WalletCards } from "lucide-react";

import { ModuleState } from "@/components/states/module-state";
import { useLiveQuote } from "@/components/workspace/live-quote-provider";
import type {
  CompanyOverviewData,
  CustomerMixData,
  EpsTrendData,
  FinancialHighlightsData,
  KeyFactsData,
  PriceHistoryData,
  QuoteData,
  RevenueEarningsData,
  RevenueMixData,
  RevenueMixDimension,
  SummaryModule,
  SummaryResponse,
  SupplyChainData,
  ValuationMeasuresData,
} from "@/lib/api/types";
import { formatTimestamp } from "@/lib/formatting";
import { useLocale } from "@/lib/i18n/locale-provider";

import { EpsTrendChart, PriceHistoryChart, RevenueEarningsChart } from "./illustrative-charts";

type MetricItem = { label: string; value: string; basis?: string };
type SourceAttribution = { label: string; url: string | null };
type PriceRange = "1D" | "5D" | "1M" | "6M" | "YTD" | "1Y" | "5Y" | "All";

const primaryPriceRanges: PriceRange[] = ["1M", "6M", "1Y", "5Y"];
const secondaryPriceRanges: PriceRange[] = ["1D", "5D", "YTD", "All"];
const revenueDimensionLabels: Record<RevenueMixDimension, string> = {
  business_segments: "Segments",
  products: "Products",
  geography: "Geography",
  end_markets: "End markets",
};
const revenueCategoryColors = ["#A78BFA", "#FFFFFF", "#B8B8C2", "#38BDF8", "#C6F432", "#22D3EE"] as const;

function moduleData<T>(module: SummaryModule | undefined | null): T | null {
  if (!module || !module.data) return null;
  return module.data as T;
}

function formatNumber(value: number | null | undefined, digits = 2, keepTrailingZeros = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const fixed = value.toFixed(digits);
  const formatted = keepTrailingZeros ? fixed : fixed.replace(/\.?0+$/, "");
  const [integer, decimal] = formatted.split(".");
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decimal ? `${grouped}.${decimal}` : grouped;
}

function formatCurrency(value: number | null | undefined, currency = "USD", alwaysShowSign = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const symbols: Record<string, string> = { USD: "$", TWD: "NT$" };
  const prefix = symbols[currency] ?? `${currency} `;
  const absolute = Math.abs(value);
  const sign = value < 0 ? "-" : alwaysShowSign && value > 0 ? "+" : "";
  const compact: [number, string] | null =
    absolute >= 1_000_000_000_000
      ? [absolute / 1_000_000_000_000, "T"]
      : absolute >= 1_000_000_000
        ? [absolute / 1_000_000_000, "B"]
        : absolute >= 1_000_000
          ? [absolute / 1_000_000, "M"]
          : null;
  if (compact) return `${sign}${prefix}${formatNumber(compact[0], 2, false)}${compact[1]}`;
  return `${sign}${prefix}${formatNumber(absolute, 2, true)}`;
}

function formatChange(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}${formatNumber(Math.abs(value))}`;
}

function formatPercent(value: number | null | undefined, alreadyPercent = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const percent = alreadyPercent ? value : value * 100;
  return `${percent >= 0 ? "+" : ""}${formatNumber(percent)}%`;
}

function formatRange(low: number | null | undefined, high: number | null | undefined, currency = "USD") {
  if (low == null || high == null) return "—";
  return `${formatCurrency(low, currency)} - ${formatCurrency(high, currency)}`;
}

function formatProviderDate(value: string | number | null | undefined): string {
  if (value == null || value === "") return dataUnavailableText;
  const date = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00Z`)
    : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function formatConfidence(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "Confidence unavailable";
  const percent = value <= 1 ? value * 100 : value;
  return `${formatNumber(percent, 0)}% extraction confidence`;
}

function sentenceCase(value: string): string {
  const normalized = value.replaceAll("_", " ").trim().toLowerCase();
  return normalized ? normalized[0].toUpperCase() + normalized.slice(1) : normalized;
}

function uniqueLabels(values: string[]): string[] {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.trim().toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function uniqueCustomerTypes(values: string[]): string[] {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.trim().toLocaleLowerCase().replace(/s$/, "");
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function filterPricePoints(points: PriceHistoryData["points"], range: PriceRange): PriceHistoryData["points"] {
  if (range === "All" || !points.length) return points;
  const latest = new Date(`${points.at(-1)?.date}T00:00:00Z`);
  const start = new Date(latest);
  if (range === "YTD") {
    start.setUTCMonth(0, 1);
  } else {
    const days = { "1D": 1, "5D": 7, "1M": 35, "6M": 190, "1Y": 370, "5Y": 365 * 5 + 7 }[range];
    start.setUTCDate(start.getUTCDate() - days);
  }
  return points.filter((point) => new Date(`${point.date}T00:00:00Z`) >= start);
}

function WorkspaceCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-white/10 bg-[#121214] p-4 sm:p-5 ${className}`}>
      {children}
    </section>
  );
}

function CardTitle({
  title,
  subtitle,
  source,
  action,
}: {
  title: string;
  subtitle?: string;
  source?: SourceAttribution | null;
  action?: ReactNode;
}) {
  const headerAction = action ?? (source ? <SourcePill source={source} /> : null);

  return (
    <div className="mb-5 flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <h2 className="text-base font-semibold tracking-tight text-[#FFFFFF]">{title}</h2>
        {subtitle ? <p className="mt-1 text-[13px] leading-5 text-[#8E8E99]">{subtitle}</p> : null}
      </div>
      {headerAction ? <div className="min-w-0 w-full sm:w-auto sm:max-w-[54%] sm:shrink">{headerAction}</div> : null}
    </div>
  );
}

function SourcePill({ source }: { source: SourceAttribution }) {
  const { t } = useLocale();
  return (
    <details className="group relative w-full max-w-full sm:w-auto">
      <summary className="summary-trust-control inline-flex min-h-11 max-w-full cursor-pointer list-none items-center justify-start gap-1.5 rounded-md px-1 text-left font-mono text-xs leading-5 text-[#8E8E99] transition-colors hover:text-[#C6F432] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6F432] sm:justify-end sm:text-right [&::-webkit-details-marker]:hidden">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#C6F432]" aria-hidden />
        <span className="min-w-0 whitespace-normal">{source.label}</span>
        <span className="sr-only">{t("openSourceDetails")}</span>
      </summary>
      <div className="summary-disclosure-panel absolute left-0 z-20 mt-2 w-72 max-w-[80vw] rounded-lg border border-white/10 bg-[#0B0B0C] p-3 text-left text-[13px] leading-5 text-[#B8B8C2] shadow-md sm:left-auto sm:right-0">
        <p className="break-words">{source.label}</p>
        {source.url ? (
          <a
            className="summary-trust-control mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-[#C6F432] hover:text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6F432]"
            href={source.url}
            rel="noreferrer"
            target="_blank"
          >
            {t("openRecord")}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </a>
        ) : (
          <p className="mt-2 text-[#8E8E99]">{t("providerLinkUnavailable")}</p>
        )}
      </div>
    </details>
  );
}

function SourceCoverage({ sources }: { sources: SummaryResponse["sources"] }) {
  const { t } = useLocale();
  const providers = [...new Map(sources.map((source) => [source.provider, source])).values()];

  const sourceLine = (source: SummaryResponse["sources"][number], key: string) => (
    <li className="min-w-0 text-[13px] leading-5 text-[#8E8E99]" key={key}>
      {source.source_url ? (
        <a className="summary-trust-control inline-flex min-h-11 items-center font-semibold text-[#FFFFFF] hover:text-[#C6F432] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C6F432]" href={source.source_url} target="_blank" rel="noreferrer">
          {source.provider}
        </a>
      ) : (
        <span className="font-semibold text-[#FFFFFF]">{source.provider}</span>
      )}
      <span> · {source.source_timestamp || source.fetched_at.slice(0, 10)}</span>
    </li>
  );

  return (
    <>
      <details className="mt-4 border-y border-white/10 py-1 md:hidden">
        <summary className="summary-trust-control flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-xs font-semibold text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C6F432] [&::-webkit-details-marker]:hidden">
          <span>{t("sourceCoverage")}</span>
          <span className="font-mono font-normal text-[#8E8E99]">{sources.length} source records</span>
        </summary>
        <ul className="summary-disclosure-panel grid gap-1 border-t border-white/10 py-2">{sources.map((source, index) => sourceLine(source, `${source.provider}-mobile-${index}`))}</ul>
      </details>

      <div className="mt-5 hidden items-center gap-3 border-y border-white/10 py-1 md:flex">
        <span className="font-mono text-xs font-semibold text-[#FFFFFF]">{t("sourceCoverage")}</span>
        <span className="font-mono text-xs text-[#8E8E99]">
          {providers.slice(0, 3).map((source) => source.provider).join(" · ")}
          {providers.length > 3 ? ` · +${providers.length - 3} providers` : ""}
          {` · ${sources.length} timestamped records`}
        </span>
        <details className="relative ml-auto">
          <summary className="summary-trust-control inline-flex min-h-11 cursor-pointer list-none items-center rounded-md px-2 text-xs font-semibold text-[#C6F432] hover:bg-[#C6F432]/[0.06] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C6F432] [&::-webkit-details-marker]:hidden">
            {t("reviewSources")}
          </summary>
          <ul className="summary-disclosure-panel absolute right-0 top-full z-20 mt-2 grid w-[min(760px,80vw)] gap-1 rounded-lg border border-white/10 bg-[#0B0B0C] p-3 shadow-md sm:grid-cols-2">{sources.map((source, index) => sourceLine(source, `${source.provider}-register-${index}`))}</ul>
        </details>
      </div>
    </>
  );
}

function BasisDisclosure({ basis, label }: { basis?: string; label: string }) {
  const { t } = useLocale();
  if (!basis) return null;

  return (
    <details className="mt-1.5 text-left">
      <summary className="summary-trust-control inline-flex min-h-8 cursor-pointer list-none items-center rounded-md px-2 font-sans text-xs font-semibold text-[#C6F432] hover:bg-[#C6F432]/[0.06] hover:text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C6F432] [&::-webkit-details-marker]:hidden">
        {t("calculationBasis")}
        <span className="sr-only">: calculation details for {label}</span>
      </summary>
      <p className="summary-disclosure-panel mt-1 text-xs font-normal leading-5 text-[#B8B8C2]">{basis}</p>
    </details>
  );
}

function FactGrid({ items, module }: { items: MetricItem[]; module: SummaryModule }) {
  return (
    <>
      <dl className="grid grid-cols-2 gap-x-5">
        {items.map((item) => (
          <div key={item.label} className="min-w-0 border-b border-white/10 py-3">
            <dt className="text-[13px] leading-tight text-[#8E8E99]">{item.label}</dt>
            <dd className="mt-1 break-words font-mono text-sm tabular-nums text-[#FFFFFF]">
              {item.value}
              <BasisDisclosure basis={item.basis} label={item.label} />
            </dd>
          </div>
        ))}
        {items.length % 2 ? <div className="border-b border-white/10 py-3" aria-hidden /> : null}
      </dl>
      <ModuleState module={module} compact />
    </>
  );
}

function StatList({
  label,
  rows,
  defaultOpen = false,
  id,
}: {
  label: string;
  rows: MetricItem[];
  defaultOpen?: boolean;
  id?: string;
}) {
  const { t } = useLocale();
  return (
    <details id={id} open={defaultOpen ? true : undefined} className="scroll-mt-28 border-t border-white/10 pt-2">
      <summary className="summary-trust-control flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-2 text-sm font-semibold text-[#FFFFFF] hover:bg-white/[0.03] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C6F432] [&::-webkit-details-marker]:hidden">
        <span>{label}</span>
        <span className="font-mono text-xs font-normal text-[#8E8E99]">{rows.length} {t("metricsCount")}</span>
      </summary>
      <dl className="summary-disclosure-panel mt-2 flex flex-col px-2 pb-2">
        {rows.map((row) => (
          <div key={row.label} className="flex items-start justify-between gap-4 border-b border-[#242429]/60 py-2 last:border-b-0">
            <dt className="min-w-0 text-sm text-[#8E8E99]">
              {row.label}
              <BasisDisclosure basis={row.basis} label={row.label} />
            </dt>
            <dd className="text-right font-mono text-sm tabular-nums text-[#FFFFFF]">{row.value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function BusinessHeading() {
  const { t } = useLocale();
  return (
    <div id="business-economics" className="mb-1 flex items-center gap-4 scroll-mt-24 py-1">
      <h2 className="text-lg font-semibold tracking-tight text-[#FFFFFF]">{t("businessEconomics")}</h2>
      <span className="h-px flex-1 bg-white/10" aria-hidden />
      <span className="font-mono text-xs text-[#8E8E99]">
        {t("filingEvidence")}
      </span>
    </div>
  );
}

function sourceCaption(summary: SummaryResponse, module: SummaryModule): SourceAttribution | null {
  const records = module.source_refs.map((index) => summary.sources[index]).filter(Boolean);
  if (!records.length) return null;
  const source = records[0];
  return {
    label: `${source.provider} • as of ${source.source_timestamp || source.fetched_at.slice(0, 10)}`,
    url: source.source_url,
  };
}

type SnapshotSignal = {
  label: string;
  value: string;
  detail: string;
  href: string;
  provenance: string;
  icon: ReactNode;
};

type EvidenceNotice = {
  title: string;
  detail: string;
  href: string;
};

function InvestmentSnapshot({
  ticker,
  signals,
  evidenceNotice,
}: {
  ticker: string;
  signals: SnapshotSignal[];
  evidenceNotice?: EvidenceNotice;
}) {
  const { t } = useLocale();
  const gridColumns = signals.length >= 4 ? "xl:grid-cols-4" : "xl:grid-cols-3";

  return (
    <section id="investment-snapshot" aria-labelledby="investment-snapshot-title" className="scroll-mt-28 border-b border-white/10 px-4 py-7 md:px-6 md:py-8">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <h2 id="investment-snapshot-title" className="text-xl font-bold tracking-tight text-[#FFFFFF]">
            {ticker} · {t("snapshot")}
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[#8E8E99]">
            {signals.length} {t("sourcedSignals")}
          </p>
        </div>
        <span className="font-mono text-xs text-[#8E8E99]">{t("noRating")}</span>
      </div>

      <div className={`mt-5 grid border-y border-white/10 ${gridColumns}`}>
        {signals.map((signal, index) => (
          <a
            key={signal.label}
            href={signal.href}
            className={`group min-w-0 py-5 transition-colors hover:bg-white/[0.025] focus-visible:relative focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#C6F432] ${index > 0 ? "border-t border-white/10 xl:border-l xl:border-t-0 xl:pl-5" : ""} ${index < signals.length - 1 ? "xl:pr-5" : ""}`}
          >
            <span className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-semibold text-[#B8B8C2]">
                <span className="text-[#C6F432]">{signal.icon}</span>
                {signal.label}
              </span>
              <span className="font-mono text-xs text-[#8E8E99]">{signal.provenance}</span>
            </span>
            <strong className={`mt-4 block break-words font-mono font-semibold tabular-nums text-[#FFFFFF] ${index === 0 ? "text-2xl" : "text-xl"}`}>
              {signal.value}
            </strong>
            <span className="mt-1.5 block text-[13px] leading-5 text-[#8E8E99]">{signal.detail}</span>
            <span className="summary-trust-control mt-3 inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-[#C6F432] group-hover:text-[#FFFFFF]">
              {t("viewEvidence")}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </span>
          </a>
        ))}
      </div>
      {evidenceNotice ? (
        <a
          className="mt-3 flex min-h-11 flex-col justify-center border-b border-amber-400/20 px-1 py-2 text-amber-100 transition-colors hover:border-amber-300/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6F432] sm:flex-row sm:items-center sm:justify-between sm:gap-4"
          href={evidenceNotice.href}
        >
          <span>
            <strong className="text-sm font-semibold text-amber-200">{evidenceNotice.title}</strong>
            <span className="mt-0.5 block text-[13px] leading-5 text-amber-100/80">{evidenceNotice.detail}</span>
          </span>
          <span className="mt-2 inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-200 sm:mt-0">
            Review evidence <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </span>
        </a>
      ) : null}
    </section>
  );
}

function SummarySectionNav() {
  const { t } = useLocale();
  const sections = [
    [t("snapshot"), "#investment-snapshot"],
    [t("price"), "#price-history"],
    [t("business"), "#business-economics"],
    [t("metrics"), "#deep-statistics"],
  ] as const;

  return (
    <nav className="summary-section-nav" aria-label="Summary sections">
      <span className="summary-section-nav__label">{t("jumpTo")}</span>
      {sections.map(([label, href]) => (
        <a href={href} key={href}>{label}</a>
      ))}
    </nav>
  );
}

function SummaryHeader({
  summary,
  companyName,
  company,
  quote,
  currency,
  liveQuoteActive,
}: {
  summary: SummaryResponse;
  companyName: string;
  company: CompanyOverviewData | null;
  quote: QuoteData | null;
  currency: string;
  liveQuoteActive: boolean;
}) {
  const { t } = useLocale();
  const regularPrice = quote?.regularMarketPrice ?? quote?.price;
  const regularChange = quote?.change;
  const regularChangePct = quote?.regularMarketChangePercent ?? quote?.change_percent;
  const regularUp = (regularChange ?? 0) >= 0;
  const hasExtendedQuote = quote?.extendedPrice != null;
  const extendedUp = (quote?.extendedChangePercent ?? 0) >= 0;
  const extendedLabel =
    quote?.market_state === "PRE"
      ? t("premarket")
      : quote?.market_state === "POST" || quote?.market_state === "CLOSED"
        ? t("afterHours")
        : t("extendedSession");

  return (
    <header className="border-b border-white/10 bg-[#0B0B0C]">
      <div className="mx-auto max-w-[1400px] px-4 py-5 md:px-6">
        <p className="text-[13px] text-[#8E8E99]">
          {quote?.exchange || company?.exchange || t("exchangeUnavailable")} · {t("marketSnapshot")}
          <span className="mx-1.5 text-[#323238]">•</span>
          {currency}
        </p>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#FFFFFF] md:text-[28px]">
              {companyName} ({summary.ticker})
            </h1>
          </div>
          <a
            href={`/stocks/${summary.ticker}/valuation`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-[#C6F432] px-4 text-sm font-bold text-[#0B0B0C] transition-colors hover:bg-[#D4F759] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6F432]"
          >
            {t("openFairValue")} {summary.ticker}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </a>
        </div>

        <div className="mt-3 border-t border-white/10" />

        <div className="mt-4 flex flex-wrap items-start gap-x-10 gap-y-4">
          <div>
            <div className={`flex items-baseline gap-3 ${liveQuoteActive ? "summary-live-quote-update" : ""}`} key={liveQuoteActive ? regularPrice : "server-quote"}>
              <span className="text-4xl font-bold tabular-nums text-[#FFFFFF]">
                {formatCurrency(regularPrice, currency).replace(/^[A-Z]{3} /, "")}
              </span>
              <span className={`text-lg font-semibold tabular-nums ${regularUp ? "text-[#34D399]" : "text-[#FB7185]"}`}>
                {formatChange(regularChange)} ({formatPercent(regularChangePct, true)})
              </span>
            </div>
            <p className="mt-1.5 text-[13px] text-[#8E8E99]">
              {t("regularDate")}: {formatProviderDate(quote?.latest_trading_day)} · {t("providerDate")}
            </p>
          </div>

          <div className={hasExtendedQuote ? "" : "hidden sm:block"}>
            <div className="flex items-baseline gap-3">
              <span className={`text-4xl font-bold tabular-nums ${hasExtendedQuote ? "text-[#FFFFFF]" : "text-[#8E8E99]"}`}>
                {hasExtendedQuote ? formatCurrency(quote.extendedPrice, currency).replace(/^[A-Z]{3} /, "") : "—"}
              </span>
              <span
                className={`text-lg font-semibold tabular-nums ${
                  !hasExtendedQuote ? "text-[#8E8E99]" : extendedUp ? "text-[#34D399]" : "text-[#FB7185]"
                }`}
              >
                {hasExtendedQuote
                  ? `${formatChange(quote.extendedChange)} (${formatPercent(quote.extendedChangePercent, true)})`
                  : t("notReported")}
              </span>
            </div>
            <p className="mt-1.5 text-[13px] text-[#8E8E99]">
              {extendedLabel}:{" "}
              {hasExtendedQuote && quote?.extendedHoursTimestamp
                ? formatTimestamp(quote.extendedHoursTimestamp)
                : t("providerUnavailable")}
            </p>
          </div>
        </div>

        <SourceCoverage sources={summary.sources} />
      </div>
    </header>
  );
}

const dataUnavailableText = "time unavailable";

function RevenueMixCard({
  summary,
  module,
  mix,
  dimension,
  setDimension,
}: {
  summary: SummaryResponse;
  module: SummaryModule;
  mix: RevenueMixData | null;
  dimension?: RevenueMixDimension;
  setDimension: (dimension: RevenueMixDimension) => void;
}) {
  const { t } = useLocale();
  const dimensions = (["business_segments", "products", "geography", "end_markets"] as const).filter(
    (item) => mix?.revenue_mix[item]?.length,
  );
  const items = dimension ? mix?.revenue_mix[dimension] || [] : [];
  const periods = dimension
    ? [...(mix?.periods[dimension] || [])]
        .sort((left, right) => left.fiscal_year - right.fiscal_year)
        .slice(-2)
    : [];
  const latestYear = periods.at(-1)?.fiscal_year;
  const categoryMembers = [...new Set([
    ...items.map((item) => item.member),
    ...periods.flatMap((period) => period.items.map((item) => item.member)),
  ])];
  const categoryIndexByMember = new Map(categoryMembers.map((member, index) => [member, index]));

  return (
    <WorkspaceCard>
      <CardTitle
        title={t("revenueMix")}
        subtitle={
          periods.length
            ? `Structural fiscal split · ${periods.map((period) => period.fiscal_year).join(" vs ")}`
            : "Reported structural revenue split"
        }
        source={sourceCaption(summary, module)}
      />

      {dimensions.length > 1 ? (
        <div className="mb-5 inline-flex flex-wrap gap-1 rounded-lg border border-[#242429] bg-[#0B0B0C]/60 p-1">
          {dimensions.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setDimension(item)}
              aria-pressed={dimension === item}
              className={`summary-segment-button flex min-h-9 sm:min-h-8 sm:h-8 items-center justify-center rounded-md px-3 text-xs transition-colors max-sm:min-h-[44px] ${
                dimension === item
                  ? "bg-[#C6F432]/10 text-[#C6F432] ring-1 ring-inset ring-[#C6F432]/25"
                  : "text-[#B8B8C2] hover:bg-white/[0.04] hover:text-[#FFFFFF]"
              }`}
            >
              {revenueDimensionLabels[item]}
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex flex-col gap-4">
        {periods.length ? (
          periods.map((period) => (
            <StackedRevenueBar
              categoryIndexByMember={categoryIndexByMember}
              key={`${dimension}-${period.fiscal_year}`}
              period={period}
            />
          ))
        ) : (
          <EmptyPanel text="No reliable reported revenue segmentation." />
        )}
      </div>

      {items.length ? (
        <ul className="mt-5 flex flex-col gap-2">
          {items.slice(0, 6).map((item) => {
            const categoryIndex = categoryIndexByMember.get(item.member) ?? 0;
            return (
            <li key={item.member} className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2 text-[#B8B8C2]">
                <span
                  className="summary-revenue-swatch inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-sm font-mono text-xs font-bold text-[#0B0B0C]"
                  style={{ backgroundColor: revenueSwatch(categoryIndex) }}
                  aria-hidden="true"
                >
                  {revenueCategoryMarker(categoryIndex)}
                </span>
                {item.name}
              </span>
              <span className="flex items-center gap-3 font-mono text-xs tabular-nums">
                <span className="text-[#8E8E99]">
                  {latestYear ? `FY ${latestYear}` : "Latest"}
                </span>
                <span className="text-[#8E8E99]">→</span>
                <span className="text-[#FFFFFF]">{formatNumber(item.percentage, 1)}%</span>
              </span>
            </li>
            );
          })}
        </ul>
      ) : null}
      <ModuleState module={module} compact />
    </WorkspaceCard>
  );
}

function StackedRevenueBar({
  period,
  categoryIndexByMember,
}: {
  period: RevenueMixData["periods"][RevenueMixDimension][number];
  categoryIndexByMember: Map<string, number>;
}) {
  const reported = period.items.filter((item) => Number.isFinite(item.percentage));
  const reportedTotal = reported.reduce((total, item) => total + Math.max(item.percentage, 0), 0);
  const residual = Math.max(0, 100 - reportedTotal);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="font-mono text-xs text-[#8E8E99]">FY {period.fiscal_year}</span>
        <span className="font-mono text-xs tabular-nums text-[#8E8E99]">
          {formatNumber(Math.min(100, reportedTotal), 1)}%
        </span>
      </div>
      <div
        className="summary-revenue-mix-bar flex h-4 w-full overflow-hidden rounded-full bg-[#0B0B0C] sm:h-3"
        role="img"
        aria-label={`Fiscal year ${period.fiscal_year} revenue mix: ${reported.map((item) => `${item.name} ${formatNumber(item.percentage, 1)} percent`).join(", ")}${residual > 0 ? `, unallocated or unreported ${formatNumber(residual, 1)} percent` : ""}`}
      >
        {reported.map((item) => {
          const categoryIndex = categoryIndexByMember.get(item.member) ?? 0;
          return (
            <div
              key={`${period.fiscal_year}-${item.member}`}
              className="flex h-full items-center justify-center overflow-hidden border-r border-[#0B0B0C] font-mono text-xs font-bold leading-none text-[#0B0B0C] first:rounded-l-full last:border-r-0"
              style={{
                width: `${Math.max(0, item.percentage)}%`,
                backgroundColor: revenueSwatch(categoryIndex),
              }}
              title={`${revenueCategoryMarker(categoryIndex)} · ${item.name}: ${formatNumber(item.percentage, 1)}%`}
            >
              <span aria-hidden="true">{revenueCategoryMarker(categoryIndex)}</span>
            </div>
          );
        })}
        {residual > 0 ? (
          <div
            className="h-full last:rounded-r-full bg-[#323238]/60"
            style={{ width: `${residual}%` }}
            title={`Unallocated or unreported: ${formatNumber(residual, 1)}%`}
          />
        ) : null}
      </div>
    </div>
  );
}

function revenueSwatch(index: number) {
  return revenueCategoryColors[index % revenueCategoryColors.length];
}

function revenueCategoryMarker(index: number) {
  return String.fromCharCode(65 + (index % revenueCategoryColors.length));
}

function reportedPerformanceMovement(data: RevenueEarningsData | null): string | null {
  if (!data || !Array.isArray(data.points) || data.points.length < 2) return null;
  const [previous, latest] = data.points.slice(-2);
  if (!Number.isFinite(previous.revenue) || !Number.isFinite(latest.revenue) || previous.revenue <= 0) return null;

  const movement = (label: string, current: number, prior: number) => {
    const change = ((current - prior) / Math.abs(prior)) * 100;
    if (Math.abs(change) < 0.05) return `${label} was flat`;
    return `${label} ${change > 0 ? "rose" : "fell"} ${formatNumber(Math.abs(change), 1)}%`;
  };
  const statements = [movement("revenue", latest.revenue, previous.revenue)];
  if (
    latest.earnings != null
    && previous.earnings != null
    && Number.isFinite(latest.earnings)
    && Number.isFinite(previous.earnings)
    && previous.earnings > 0
    && latest.earnings >= 0
  ) {
    statements.push(movement("net income", latest.earnings, previous.earnings));
  }
  const fiscalLabel = (period: string) => /^FY\s/i.test(period) ? period : `FY ${period}`;
  return `${fiscalLabel(latest.period)} versus ${fiscalLabel(previous.period)}: ${statements.join("; ")}.`;
}

function EmptyPanel({ text, retry = true }: { text: string; retry?: boolean }) {
  return (
    <div
      className="flex h-full min-h-[160px] flex-col items-start justify-center rounded-lg border border-[#242429] bg-[#0B0B0C]/40 px-4 py-5 text-sm text-[#B8B8C2]"
      data-chart-state="empty"
    >
      <p>{text}</p>
      {retry ? (
        <button
          type="button"
          className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-[#323238] px-3 text-xs font-semibold text-[#FFFFFF] transition-colors hover:border-[#FFFFFF]/40 hover:bg-[#18181B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6F432]"
          onClick={() => window.location.reload()}
        >
          Reload data
        </button>
      ) : null}
    </div>
  );
}

function SupplyChainCard({ summary, module, data }: { summary: SummaryResponse; module: SummaryModule; data: SupplyChainData | null }) {
  const { t } = useLocale();
  const exposure = data?.supply_chain_exposure;
  const inputs = [...new Set((exposure?.raw_material_dependencies || []).map((item) => item.material))];
  const footprint = [...new Set((exposure?.manufacturing_locations || []).map((item) => item.country))];
  const severityRank = { high: 3, medium: 2, low: 1, unknown: 0 } as const;
  const risk = [...(exposure?.risks || [])].sort((left, right) => {
    const severityDelta = severityRank[right.severity] - severityRank[left.severity];
    if (severityDelta !== 0) return severityDelta;
    const confidenceDelta = (right.confidence || 0) - (left.confidence || 0);
    if (confidenceDelta !== 0) return confidenceDelta;
    return (right.filing_date || "").localeCompare(left.filing_date || "");
  })[0];
  const riskIsComplete = risk != null && risk.severity !== "unknown" && Number.isFinite(risk.confidence);

  return (
    <WorkspaceCard className="scroll-mt-24">
      <CardTitle
        title={t("supplyChain")}
        source={sourceCaption(summary, module)}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <DisclosureQuadrant label="Inputs" items={inputs} empty="No named material" />
        <DisclosureQuadrant label="Footprint" items={footprint} empty="No location disclosed" />
      </div>

      <div className={riskIsComplete ? "mt-4 rounded-lg border border-amber-500/25 bg-amber-500/5 p-4" : "mt-4 rounded-lg border border-[#242429] bg-[#0B0B0C]/45 p-4"}>
        <div className="flex items-center gap-2">
          <span className={riskIsComplete ? "flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/15 text-amber-300" : "flex h-6 w-6 items-center justify-center rounded-md bg-white/10 text-[#B8B8C2]"}>
            {riskIsComplete ? <ShieldAlert className="h-3.5 w-3.5" aria-hidden /> : <FileQuestion className="h-3.5 w-3.5" aria-hidden />}
          </span>
          <span className={riskIsComplete ? "font-mono text-xs font-semibold text-amber-300" : "font-mono text-xs font-semibold text-[#B8B8C2]"}>
            {riskIsComplete ? "Material risk evidence" : "Evidence incomplete"}
          </span>
        </div>
        <h3 id="risk-evidence" className={riskIsComplete ? "mt-3 scroll-mt-24 text-sm font-semibold text-amber-200" : "mt-3 scroll-mt-24 text-sm font-semibold text-[#FFFFFF]"}>
          {riskIsComplete && risk ? sentenceCase(risk.type) : "The filing evidence is not complete enough for the primary snapshot"}
        </h3>
        {risk ? (
          <>
            <p className={riskIsComplete ? "mt-1 text-sm leading-6 text-amber-100/85" : "mt-1 text-sm leading-6 text-[#B8B8C2]"}>
              {sentenceCase(risk.type)} · {risk.severity === "unknown" ? "Severity unavailable" : `${sentenceCase(risk.severity)} severity`} · {formatConfidence(risk.confidence)}
            </p>
            <dl className="mt-3 grid gap-2 text-[13px] text-[#8E8E99] sm:grid-cols-2">
              <div>
                <dt className="font-semibold text-amber-200/90">{t("filing")}</dt>
                <dd className="mt-0.5">{risk.source_form || "Form unavailable"} · {risk.filing_date || "date unavailable"}</dd>
              </div>
              <div>
                <dt className="font-semibold text-amber-200/90">{t("extractionStatus")}</dt>
                <dd className="mt-0.5">{riskIsComplete ? "Eligible for primary snapshot" : "Excluded from primary snapshot"}</dd>
              </div>
            </dl>
            <div className="mt-3 rounded-md bg-amber-400/5 px-3 py-2">
              <p className="text-xs font-semibold text-amber-200/90">{t("extractedPassage")}</p>
              <blockquote className="mt-1 text-sm leading-relaxed text-amber-100/90">{risk.evidence}</blockquote>
              {risk.source_url ? (
                <a className="summary-trust-control mt-2 inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-amber-200 hover:text-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6F432]" href={risk.source_url} target="_blank" rel="noreferrer">
                  Open filing source <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </a>
              ) : null}
            </div>
          </>
        ) : null}
      </div>

      <ModuleState module={module} compact />
    </WorkspaceCard>
  );
}

function DisclosureQuadrant({ label, items, empty }: { label: string; items: string[]; empty: string }) {
  const visible = items.filter(Boolean).slice(0, 5);
  return (
    <div className="border-t border-[#242429] pt-3">
      <span className="text-xs font-semibold text-[#8E8E99]">{label}</span>
      <div className="mt-3 flex flex-wrap gap-2">
        {(visible.length ? visible : [empty]).map((item) => (
          <span key={`${label}-${item}`} className="rounded-md border border-[#242429] bg-[#121214] px-2.5 py-1 font-mono text-xs text-[#B8B8C2]">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

function CustomerMixCard({ summary, module, data }: { summary: SummaryResponse; module: SummaryModule; data: CustomerMixData | null }) {
  const { t } = useLocale();
  const mix = data?.customer_mix;
  const majorCustomers = (mix?.major_customers || []).filter((item) => item.percentage_basis === "revenue");
  const customerTypes = uniqueCustomerTypes(
    (mix?.customer_types || []).map((item) => sentenceCase(item.label || item.type)),
  );
  const endMarkets = uniqueLabels(
    (mix?.end_markets || []).map((item) => sentenceCase(item.market)),
  );
  const majorCustomerText = majorCustomers.length
    ? majorCustomers
        .slice(0, 3)
        .map((item) => `${item.name || "Unnamed customer"}${item.revenue_percentage != null ? ` ${formatNumber(item.revenue_percentage, 1)}%` : ""}`)
        .join(" · ")
    : "No >=10% revenue customer disclosed.";

  return (
    <WorkspaceCard>
      <CardTitle title={t("customerMix")} source={sourceCaption(summary, module)} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="border-t border-[#242429] pt-3">
          <span className="text-xs font-semibold text-[#8E8E99]">{t("majorCustomerRevenue")}</span>
          <p className="mt-3 text-sm leading-6 text-[#B8B8C2]">{majorCustomerText}</p>
        </div>
        <div className="border-t border-[#242429] pt-3">
          <span className="text-xs font-semibold text-[#8E8E99]">{t("customerTypes")}</span>
          <div className="mt-3 flex flex-wrap gap-2">
            {(customerTypes.length ? customerTypes : ["Not explicitly disclosed"]).slice(0, 6).map((item) => (
              <span key={item} className="rounded-md border border-[#242429] bg-[#121214] px-2.5 py-1 font-mono text-xs text-[#B8B8C2]">
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 border-t border-[#242429] pt-3">
        <span className="text-xs font-semibold text-[#8E8E99]">{t("endMarkets")}</span>
        <ul className="mt-3 divide-y divide-[#242429]/60">
          {(endMarkets.length ? endMarkets : ["Not explicitly disclosed"]).slice(0, 6).map((item) => (
            <li key={item} className="flex items-center gap-2 py-2 text-sm text-[#B8B8C2] first:pt-0 last:pb-0">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C6F432]/80" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </div>

      <ModuleState module={module} compact />
    </WorkspaceCard>
  );
}

export function SummaryDashboard({ summary }: { summary: SummaryResponse }) {
  const { t } = useLocale();
  const [priceRange, setPriceRange] = useState<PriceRange>("6M");
  const [priceRangeInteracted, setPriceRangeInteracted] = useState(false);
  const [revenueMixView, setRevenueMixView] = useState<RevenueMixDimension>("business_segments");
  const { data } = summary;
  const serverQuote = moduleData<QuoteData>(data.quote);
  const priceHistory = moduleData<PriceHistoryData>(data.price_history);
  const keyFacts = moduleData<KeyFactsData>(data.key_facts);
  const company = moduleData<CompanyOverviewData>(data.company_overview);
  const revenueMix = moduleData<RevenueMixData>(data.revenue_mix);
  const revenueEarnings = moduleData<RevenueEarningsData>(data.revenue_earnings);
  const valuation = moduleData<ValuationMeasuresData>(data.valuation_measures);
  const highlights = moduleData<FinancialHighlightsData>(data.financial_highlights);
  const supplyChain = moduleData<SupplyChainData>(data.supply_chain);
  const customerMix = moduleData<CustomerMixData>(data.customer_mix);
  const epsTrend = moduleData<EpsTrendData>(data.eps_trend);
  const latestPerformanceMovement = reportedPerformanceMovement(revenueEarnings);

  const live = useLiveQuote();
  const liveQuoteActive = Boolean(live.data && live.data.status !== "unavailable");
  const quote = useMemo<QuoteData | null>(() => {
    if (!serverQuote) return serverQuote;
    if (!live.data || live.data.status === "unavailable") return serverQuote;
    const liveData = live.data.data;
    return {
      ...serverQuote,
      price: liveData.price ?? serverQuote.price,
      change: liveData.change ?? serverQuote.change,
      change_percent: liveData.change_percent ?? serverQuote.change_percent,
      regularMarketPrice: liveData.price ?? serverQuote.regularMarketPrice,
      regularMarketChangePercent: liveData.change_percent ?? serverQuote.regularMarketChangePercent,
      market_state: liveData.market_state ?? serverQuote.market_state,
      extendedPrice: liveData.extended_price ?? serverQuote.extendedPrice,
      extendedChange: liveData.extended_change ?? serverQuote.extendedChange,
      extendedChangePercent: liveData.extended_change_percent ?? serverQuote.extendedChangePercent,
      extendedHoursTimestamp: liveData.extended_hours_timestamp ?? serverQuote.extendedHoursTimestamp,
    };
  }, [serverQuote, live.data]);

  const currency = quote?.currency || revenueEarnings?.currency || "USD";
  const companyName = company?.company_name || quote?.company_name || summary.ticker;
  const visiblePricePoints = filterPricePoints(priceHistory?.points || [], priceRange);
  const availableRevenueMixDimensions = (["business_segments", "products", "geography", "end_markets"] as const).filter(
    (dimension) => revenueMix?.revenue_mix?.[dimension]?.length,
  );
  const revenueMixDimension = availableRevenueMixDimensions.includes(revenueMixView)
    ? revenueMixView
    : availableRevenueMixDimensions[0];

  const keyFactItems: MetricItem[] = [
    { label: t("previousClose"), value: formatCurrency(keyFacts?.previous_close, currency) },
    { label: keyFacts?.range_label || "Day range", value: formatRange(keyFacts?.day_range?.low, keyFacts?.day_range?.high, currency) },
    { label: t("weekRange"), value: formatRange(keyFacts?.week_52_range?.low, keyFacts?.week_52_range?.high, currency) },
    { label: t("marketCap"), value: formatCurrency(keyFacts?.market_cap?.value, currency), basis: keyFacts?.market_cap?.basis },
    { label: "P/E (ttm)", value: formatNumber(keyFacts?.pe_ratio?.value), basis: keyFacts?.pe_ratio?.basis },
    { label: "EPS (ttm)", value: formatCurrency(keyFacts?.eps?.value, currency) },
    {
      label: keyFacts?.dividend_yield?.period_type === "ttm" ? "Dividend yield (TTM)" : "Dividend yield",
      value: keyFacts?.dividend_yield?.value == null ? t("notReportedValue") : formatPercent(keyFacts.dividend_yield.value),
      basis: keyFacts?.dividend_yield?.basis,
    },
  ];

  const valuationItems: MetricItem[] = [
    { label: t("marketCap"), value: formatCurrency(valuation?.metrics?.market_cap?.value, currency), basis: valuation?.metrics?.market_cap?.basis },
    { label: t("enterpriseValue"), value: formatCurrency(valuation?.metrics?.enterprise_value?.value, currency), basis: valuation?.metrics?.enterprise_value?.basis },
    { label: t("trailingPE"), value: formatNumber(valuation?.metrics?.trailing_pe?.value), basis: valuation?.metrics?.trailing_pe?.basis },
    { label: t("forwardPE"), value: formatNumber(valuation?.metrics?.forward_pe?.value), basis: valuation?.metrics?.forward_pe?.basis },
    { label: t("priceSales"), value: formatNumber(valuation?.metrics?.price_to_sales?.value), basis: valuation?.metrics?.price_to_sales?.basis },
    { label: t("priceBook"), value: formatNumber(valuation?.metrics?.price_to_book?.value), basis: valuation?.metrics?.price_to_book?.basis },
    { label: "EV / revenue", value: formatNumber(valuation?.metrics?.ev_to_revenue?.value), basis: valuation?.metrics?.ev_to_revenue?.basis },
    { label: "EV / EBITDA", value: formatNumber(valuation?.metrics?.ev_to_ebitda?.value), basis: valuation?.metrics?.ev_to_ebitda?.basis },
  ];

  const financialHighlightItems: MetricItem[] = [
    { label: t("revenueTtm"), value: formatCurrency(highlights?.metrics?.revenue_ttm?.value, currency), basis: highlights?.metrics?.revenue_ttm?.basis },
    { label: t("profitMargin"), value: formatPercent(highlights?.metrics?.profit_margin?.value), basis: highlights?.metrics?.profit_margin?.basis },
    { label: t("returnAssets"), value: formatPercent(highlights?.metrics?.return_on_assets?.value), basis: highlights?.metrics?.return_on_assets?.basis },
    { label: t("returnEquity"), value: formatPercent(highlights?.metrics?.return_on_equity?.value), basis: highlights?.metrics?.return_on_equity?.basis },
    { label: t("netIncome"), value: formatCurrency(highlights?.metrics?.net_income_to_common?.value, currency), basis: highlights?.metrics?.net_income_to_common?.basis },
    { label: t("totalCash"), value: formatCurrency(highlights?.metrics?.total_cash?.value, currency), basis: highlights?.metrics?.total_cash?.basis },
    {
      label: t("debtEquity"),
      value: highlights?.metrics?.total_debt_to_equity?.value != null
        ? `${formatNumber(highlights.metrics.total_debt_to_equity.value * 100, 2)}%`
        : "—",
      basis: highlights?.metrics?.total_debt_to_equity?.basis,
    },
    { label: t("leveredFcf"), value: formatCurrency(highlights?.metrics?.levered_free_cash_flow?.value, currency), basis: highlights?.metrics?.levered_free_cash_flow?.basis },
  ];

  const risk = supplyChain?.supply_chain_exposure?.risks?.[0];
  const riskHasUsableConfidence = risk != null && risk.severity !== "unknown" && Number.isFinite(risk.confidence);
  const snapshotSignals: SnapshotSignal[] = [
    {
      label: t("valuationContext"),
      value: valuation?.metrics?.trailing_pe?.value == null
        ? "Unavailable"
        : `${formatNumber(valuation.metrics.trailing_pe.value)}× trailing P/E`,
      detail: valuation?.metrics?.ev_to_ebitda?.value == null
        ? "EV / EBITDA is unavailable."
        : `${formatNumber(valuation.metrics.ev_to_ebitda.value)}× EV / EBITDA`,
      href: "#valuation-measures",
      provenance: t("appDerived"),
      icon: <CircleDollarSign className="h-4 w-4" aria-hidden />,
    },
    {
      label: t("profitability"),
      value: highlights?.metrics?.profit_margin?.value == null
        ? "Unavailable"
        : `${formatNumber(highlights.metrics.profit_margin.value * 100)}% profit margin`,
      detail: highlights?.metrics?.return_on_equity?.value == null
        ? "Return on equity is unavailable."
        : `${formatNumber(highlights.metrics.return_on_equity.value * 100)}% return on equity`,
      href: "#financial-highlights",
      provenance: t("appDerived"),
      icon: <Landmark className="h-4 w-4" aria-hidden />,
    },
    {
      label: t("cashGeneration"),
      value: highlights?.metrics?.levered_free_cash_flow?.value == null
        ? "Unavailable"
        : formatCurrency(highlights.metrics.levered_free_cash_flow.value, currency),
      detail: highlights?.metrics?.total_cash?.value == null
        ? "Total cash is unavailable."
        : `${formatCurrency(highlights.metrics.total_cash.value, currency)} total cash`,
      href: "#financial-highlights",
      provenance: t("appDerived"),
      icon: <WalletCards className="h-4 w-4" aria-hidden />,
    },
  ];
  if (risk && riskHasUsableConfidence) {
    snapshotSignals.push({
      label: "Material risk evidence",
      value: sentenceCase(risk.type),
      detail: `${sentenceCase(risk.severity)} severity · ${formatConfidence(risk.confidence)}`,
      href: "#risk-evidence",
      provenance: supplyChain?.extraction?.method === "ai" ? "AI-assisted filing evidence" : t("providerFact"),
      icon: <ShieldAlert className="h-4 w-4" aria-hidden />,
    });
  }
  const incompleteRiskNotice: EvidenceNotice | undefined = risk && !riskHasUsableConfidence
    ? {
        title: "Risk evidence incomplete",
        detail: `${sentenceCase(risk.type)} was extracted from a filing, but ${risk.severity === "unknown" ? "severity" : "confidence"} is unavailable. It is excluded from the primary snapshot.`,
        href: "#risk-evidence",
      }
    : undefined;

  const displayWarnings = summary.warnings.filter((w) => {
    const lower = w.toLowerCase();
    return (
      !lower.includes('supabase') &&
      !lower.includes('fmp_') &&
      !lower.includes('request failed') &&
      !lower.includes('timeout')
    );
  });

  return (
    <main className="min-h-screen bg-[#0B0B0C] text-[#FFFFFF]">
      <SummaryHeader summary={summary} companyName={companyName} company={company} quote={quote} currency={currency} liveQuoteActive={liveQuoteActive} />

      <div className="mx-auto max-w-[1400px]">
        {displayWarnings.length ? (
          <details className="mx-4 mt-5 rounded-lg border border-[#242429] bg-[#0B0B0C]/55 px-3 py-2 text-sm text-[#B8B8C2] md:mx-6">
            <summary className="summary-trust-control flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-semibold text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C6F432] [&::-webkit-details-marker]:hidden">
              <span>{t("coverageNotes")}</span>
              <span className="font-mono text-xs font-normal text-[#8E8E99]">{displayWarnings.length} {displayWarnings.length === 1 ? "note" : "notes"}</span>
            </summary>
            <ul className="space-y-2 border-t border-[#242429] py-3 text-sm leading-6 text-[#B8B8C2]">
              {displayWarnings.map((warning, index) => <li key={`${warning}-${index}`}>{warning}</li>)}
            </ul>
          </details>
        ) : null}

        <InvestmentSnapshot ticker={summary.ticker} signals={snapshotSignals} evidenceNotice={incompleteRiskNotice} />
        <SummarySectionNav />

        <div className="grid grid-cols-1 gap-6 p-4 md:p-6 lg:grid-cols-3">
          <div className="order-2 flex flex-col gap-6 lg:order-1 lg:col-span-2">
            <WorkspaceCard className="scroll-mt-24">
              <CardTitle
                title={t("priceHistory")}
                subtitle={priceHistory?.interval === "daily" ? "Daily market price" : "Weekly market price"}
                source={sourceCaption(summary, data.price_history)}
              />
              <div id="price-history" className="mb-5 scroll-mt-28">
                <div className="inline-flex flex-wrap gap-1 rounded-lg border border-[#242429] bg-[#0B0B0C]/60 p-1">
                  {primaryPriceRanges.map((range) => (
                      <button
                        key={range}
                        type="button"
                        onClick={() => {
                          setPriceRangeInteracted(true);
                          setPriceRange(range);
                        }}
                        aria-pressed={priceRange === range}
                        className={`summary-segment-button flex min-h-9 sm:min-h-8 sm:h-8 items-center justify-center rounded-md px-3 font-mono text-xs tabular-nums transition-colors max-sm:min-h-[44px] ${
                          priceRange === range
                            ? "bg-[#C6F432]/10 text-[#C6F432] ring-1 ring-inset ring-[#C6F432]/25"
                            : "text-[#B8B8C2] hover:bg-white/[0.04] hover:text-[#FFFFFF]"
                        }`}
                      >
                        {range}
                      </button>
                  ))}
                  <label className="sr-only" htmlFor="additional-price-range">{t("additionalRanges")}</label>
                  <select
                    id="additional-price-range"
                    aria-label="Additional price ranges"
                    className="summary-segment-button min-w-24 min-h-9 sm:min-h-8 sm:h-8 rounded-md border-0 bg-[#121214] px-2 font-mono text-xs text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C6F432] max-sm:min-h-[44px]"
                    value={secondaryPriceRanges.includes(priceRange) ? priceRange : ""}
                    onChange={(event) => {
                      if (event.target.value) {
                        setPriceRangeInteracted(true);
                        setPriceRange(event.target.value as PriceRange);
                      }
                    }}
                  >
                    <option value="">{t("moreRanges")}</option>
                    {secondaryPriceRanges.map((range) => {
                      const disabled = priceHistory?.interval !== "daily" && (range === "1D" || range === "5D");
                      return <option disabled={disabled} key={range} value={range}>{range}</option>;
                    })}
                  </select>
                </div>
                {priceHistory?.interval !== "daily" ? (
                  <p className="mt-2 text-[13px] leading-5 text-[#8E8E99]">1D and 5D ranges require daily price history from the provider.</p>
                ) : null}
              </div>
              <div className={priceRangeInteracted ? "summary-chart-range-transition" : ""} data-testid="price-history-chart" key={priceRange}>
                {visiblePricePoints.length ? (
                  <PriceHistoryChart points={visiblePricePoints} />
                ) : (
                  <EmptyPanel text="Price history is unavailable from the current provider." />
                )}
              </div>
              <ModuleState module={data.price_history} compact />
            </WorkspaceCard>

            <div className="flex flex-col gap-6">
              <BusinessHeading />
              <RevenueMixCard
                summary={summary}
                module={data.revenue_mix}
                mix={revenueMix}
                dimension={revenueMixDimension}
                setDimension={setRevenueMixView}
              />
              <SupplyChainCard summary={summary} module={data.supply_chain} data={supplyChain} />
              <CustomerMixCard summary={summary} module={data.customer_mix} data={customerMix} />
            </div>

            <WorkspaceCard className="scroll-mt-24">
              <CardTitle title={t("marketFundamentals")} source={sourceCaption(summary, data.revenue_earnings)} />
              <div id="market-performance" className="grid scroll-mt-24 grid-cols-1 gap-8 xl:grid-cols-2">
                <div>
                  <h3 className="mb-4 text-sm font-semibold text-[#FFFFFF]">{t("quarterlyEps")}</h3>
                  <div data-testid="eps-trend-chart">
                    {epsTrend?.points.length ? <EpsTrendChart points={epsTrend.points} /> : <EmptyPanel text="Reported quarterly EPS is unavailable." />}
                  </div>
                  <ModuleState module={data.eps_trend} compact />
                </div>
                <div>
                  <h3 className="mb-4 text-sm font-semibold text-[#FFFFFF]">{t("annualRevenue")}</h3>
                  <div data-testid="revenue-earnings-chart">
                    {revenueEarnings?.points.length ? (
                      <RevenueEarningsChart points={revenueEarnings.points} />
                    ) : (
                      <EmptyPanel text="Annual revenue and earnings history is unavailable." />
                    )}
                  </div>
                  <ModuleState module={data.revenue_earnings} compact />
                </div>
              </div>
              {latestPerformanceMovement ? (
                <p className="mt-5 border-t border-[#242429] pt-4 text-[13px] leading-5 text-[#B8B8C2]">
                  <span className="mr-2 font-semibold text-[#A78BFA]">{t("latestMovement")}</span>
                  <span>{latestPerformanceMovement}</span>
                </p>
              ) : null}
            </WorkspaceCard>
          </div>

          <aside className="contents lg:order-2 lg:flex lg:flex-col lg:gap-6">
            <WorkspaceCard className="order-1 scroll-mt-24">
              <div id="key-facts" className="scroll-mt-24" />
              <CardTitle title={t("keyFacts")} source={sourceCaption(summary, data.key_facts)} />
              <FactGrid items={keyFactItems} module={data.key_facts} />
            </WorkspaceCard>

            <WorkspaceCard className="summary-sticky-rail order-3 scroll-mt-24 lg:sticky">
              <div id="deep-statistics" className="scroll-mt-24" />
              <CardTitle title={t("valuationMetrics")} subtitle={t("metricBasis")} source={sourceCaption(summary, data.valuation_measures)} />
              <div className="flex flex-col gap-3">
                <StatList id="valuation-measures" defaultOpen label={t("valuationMeasures")} rows={valuationItems} />
                <StatList id="financial-highlights" defaultOpen label={t("financialHighlights")} rows={financialHighlightItems} />
              </div>
              <ModuleState module={data.valuation_measures} compact />
              <ModuleState module={data.financial_highlights} compact />
            </WorkspaceCard>
          </aside>
        </div>

        <footer className="border-t border-[#242429] px-4 py-5 md:px-6">
          <p className="font-mono text-xs leading-relaxed text-[#8E8E99]">
            Source-aware workspace. Figures retain provider source references and are not investment advice. Financial metrics and model outputs are quantitative estimates for research purposes and do not guarantee future performance.
          </p>
        </footer>
      </div>
    </main>
  );
}
