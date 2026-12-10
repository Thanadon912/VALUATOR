"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { useTickerSearch } from "./use-ticker-search";
import { useLocale } from "@/lib/i18n/locale-provider";
import { landingCopy } from "@/lib/i18n/landing-copy";

export function LandingSearch() {
  const { locale } = useLocale();
  const copy = landingCopy[locale];
  const router = useRouter();
  const {
    query: ticker,
    handleInputChange,
    handleKeyDown,
    error,
    loading: submitting,
    handleSubmit: submit,
  } = useTickerSearch({
    onSuccess: (symbol) => {
      router.push(`/stocks/${symbol}/valuation`);
    },
  });
  const visibleError = locale === "th" && error
    ? error.startsWith("Enter a ticker")
      ? "กรอกรหัสหุ้นหรือชื่อบริษัท"
      : error.startsWith("Use letters")
        ? "ใช้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข ช่องว่าง จุด และขีดกลาง"
        : error.startsWith("Failed to search")
          ? "ค้นหาไม่สำเร็จ กรุณาลองอีกครั้ง"
          : "ไม่พบหุ้นที่ตรงกับคำค้น"
    : error;

  return (
    <form className="w-full" onSubmit={submit} noValidate>
      <label className="sr-only" htmlFor="landing-ticker">
        {copy.tickerLabel}
      </label>
      <div className="valuator-search flex flex-col gap-3 sm:flex-row">
        <div className={`valuator-search-input-wrapper relative flex-1 min-w-0 overflow-hidden rounded-md ${submitting ? "valuator-search-input-wrapper--loading" : ""}`}>
          <input
            id="landing-ticker"
            value={ticker}
            onChange={(event) => handleInputChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="AAPL or Apple"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={64}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "landing-ticker-error" : "landing-ticker-hint"}
            className={`valuator-search-input min-h-14 w-full border bg-[#0B0B0C] px-5 text-base font-semibold uppercase text-[#FFFFFF] placeholder:normal-case placeholder:font-normal placeholder:text-[#8E8E99] focus:outline-none ${error ? "valuator-search-input--error" : "border-white/25"}`}
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          aria-busy={submitting}
          className={`valuator-search-submit relative min-h-14 overflow-hidden border border-[#C6F432] bg-[#C6F432] px-7 text-sm font-bold text-[#0B0B0C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F432] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0B0C] disabled:cursor-wait ${submitting ? "valuator-search-submit--loading" : ""}`}
        >
          <span className="relative z-10 inline-flex items-center justify-center gap-2">
            {submitting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
            {submitting ? copy.openWorkspace : copy.openAnalysis}
          </span>
        </button>
      </div>
      {error ? <p id="landing-ticker-error" role="alert" className="valuator-search-error mt-2 text-sm font-medium text-[#FF8E7A]">{visibleError} {copy.searchErrorHint}</p> : <p id="landing-ticker-hint" className="mt-2 text-sm text-[#8E8E99]">{copy.searchHint}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-[#8E8E99]">
        <span>{copy.try}</span>
        {["AAPL", "MSFT", "NVDA"].map((example) => (
          <Link key={example} href={`/stocks/${example}/valuation`} className="valuator-example-link relative min-h-11 content-center px-2 font-mono font-semibold text-[#FFFFFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F432]">{example}</Link>
        ))}
      </div>
    </form>
  );
}
