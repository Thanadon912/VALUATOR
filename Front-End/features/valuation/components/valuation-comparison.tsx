import { BookOpen, Scale } from "lucide-react"
import { fmt } from "@/lib/valuation"
import {
  buildSpreadSynthesis,
  buildValuationSpectrum,
  describeMarginOfSafety,
  ENGINE_ROLES,
  type ValuationEngineId,
} from "../lib/valuation-interpretation"

export type ValuationComparisonItem = {
  id: string
  method: string
  methodology?: string | null
  status?: string
  fairValue?: number | null
  marginOfSafety?: number | null
  hasMaterialSensitivity?: boolean
  isLoading?: boolean
  hasError?: boolean
}

/**
 * Maps raw engine status and sensitivity metadata to an accessible visual badge.
 * Preserves distinction between calculated values, inapplicable models (e.g., DDM for non-payers),
 * and missing/invalid input guards.
 */
function statusMeta(item: ValuationComparisonItem) {
  if (item.hasError) return { label: "Error", classes: "border-red-500/30 bg-red-500/10 text-red-300" }
  if (item.isLoading && !item.status) return { label: "Loading", classes: "border-[#323238] bg-[#0B0B0C] text-[#B8B8C2]" }
  if (
    item.hasMaterialSensitivity &&
    (item.status === "CALCULATED" || item.status === "APPLICABLE")
  ) {
    return {
      label: "Available · High sensitivity",
      classes: "border-amber-500/30 bg-amber-500/10 text-amber-200",
    }
  }
  switch (item.status) {
    case "CALCULATED":
    case "APPLICABLE":
      return { label: "Available", classes: "border-[#C6F432]/30 bg-[#C6F432]/10 text-[#C6F432]" }
    case "INAPPLICABLE":
      return { label: "Not applicable", classes: "border-[#323238] bg-[#0B0B0C] text-[#B8B8C2]" }
    case "MISSING_INPUT":
      return { label: "Missing inputs", classes: "border-amber-500/30 bg-amber-500/10 text-amber-300" }
    case "INVALID_INPUT":
      return { label: "Invalid inputs", classes: "border-red-500/30 bg-red-500/10 text-red-300" }
    default:
      return { label: item.isLoading ? "Loading" : "Unavailable", classes: "border-[#323238] bg-[#0B0B0C] text-[#B8B8C2]" }
  }
}

function finite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function resolveRole(id: string) {
  const key = (id in ENGINE_ROLES ? id : "dcf") as ValuationEngineId
  return ENGINE_ROLES[key]
}

export function ValuationComparison({
  items,
  marketPrice,
}: {
  items: ValuationComparisonItem[]
  marketPrice: number | null
}) {
  // Compute pure domain interpretations for the active ticker's 5-engine outputs.
  const spectrum = buildValuationSpectrum(items, marketPrice)
  const synthesis = buildSpreadSynthesis(items, marketPrice)

  return (
    <section aria-labelledby="valuation-comparison-title" className="rounded-md border border-[#242429] bg-[#121214]">
      <div className="flex flex-col gap-2 border-b border-[#242429] px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-[#242429] bg-[#0B0B0C] text-[#C6F432]">
            <Scale className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 id="valuation-comparison-title" className="text-sm font-semibold text-[#FFFFFF]">Compare valuation methods</h2>
            <p className="mt-0.5 text-xs leading-5 text-[#8E8E99]">Each result remains independent; no consensus value is inferred.</p>
          </div>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-[11px] uppercase tracking-[0.12em] text-[#8E8E99]">Market reference</p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#FFFFFF]">
            {finite(marketPrice) ? `$${fmt.money(marketPrice)}` : "Unavailable"}
          </p>
        </div>
      </div>

      {/* Visual Valuation Spectrum & Dynamic Spread Explanation */}
      {spectrum && synthesis ? (
        <div
          data-testid="valuation-spectrum-overview"
          className="border-b border-[#242429] bg-[#0B0B0C]/60 px-5 py-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xs font-semibold text-[#FFFFFF]">{synthesis.headline}</p>
            <span className="font-mono text-[11px] text-[#8E8E99]">
              Scale: ${fmt.money(spectrum.min)} – ${fmt.money(spectrum.max)}
            </span>
          </div>
          <p className="mt-1 text-xs leading-5 text-[#B8B8C2]">{synthesis.explanation}</p>

          {/* Horizontal scale plotting each calculated engine fair value against the live market price */}
          <div
            className="relative mt-4 h-16 rounded-sm border border-[#242429] bg-[#0B0B0C] px-4"
            role="img"
            aria-label={`Valuation spectrum from $${fmt.money(spectrum.min)} to $${fmt.money(spectrum.max)} per share.`}
          >
            <div className="absolute inset-x-4 top-1/2 h-px -translate-y-1/2 bg-[#242429]" />
            {spectrum.marketPricePct !== null && spectrum.marketPrice !== null ? (
              <div
                className="absolute inset-y-1.5 z-20 flex flex-col items-center"
                style={{ left: `calc(16px + (100% - 32px) * ${spectrum.marketPricePct / 100})` }}
                title={`Market reference: $${fmt.money(spectrum.marketPrice)}`}
              >
                <span className="-translate-x-1/2 rounded-xs bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-[#0B0B0C]">
                  LIVE
                </span>
                <span className="w-0.5 flex-1 -translate-x-1/2 bg-amber-400" />
              </div>
            ) : null}

            {spectrum.points.map((pt) => (
              <div
                key={pt.id}
                className="group absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
                style={{ left: `calc(16px + (100% - 32px) * ${pt.positionPct / 100})` }}
                title={`${pt.label} (${pt.roleLabel}): $${fmt.money(pt.fairValue)}`}
              >
                <span
                  data-testid={`spectrum-marker-label-${pt.id}`}
                  className={`pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-xs border border-[#C6F432]/35 bg-[#121214]/95 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-[#C6F432] ${
                    pt.labelLane === "top" ? "bottom-4" : "top-4"
                  }`}
                >
                  {pt.abbreviation}
                </span>
                <span className="block h-3 w-3 rounded-full border-2 border-[#0B0B0C] bg-[#C6F432] shadow-sm transition-transform group-hover:scale-125" />
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8E8E99]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#C6F432]" />
                Engine fair values ({spectrum.points.map((pt) => `${pt.abbreviation} $${fmt.money(pt.fairValue)}`).join(" · ")})
              </span>
              {spectrum.marketPrice !== null ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-amber-400" />
                  Live market price (${fmt.money(spectrum.marketPrice)})
                </span>
              ) : null}
            </div>
            <span>Hover markers for full engine details</span>
          </div>
        </div>
      ) : null}

      <div className="hidden grid-cols-[minmax(0,1.65fr)_minmax(7rem,0.7fr)_minmax(7rem,0.7fr)_minmax(9rem,0.85fr)] gap-3 border-b border-[#242429] px-5 py-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#8E8E99] md:grid">
        <span>Method &amp; economic lens</span><span>Status</span><span>Fair value</span><span>Margin vs market</span>
      </div>
      <div className="divide-y divide-[#242429]">
        {items.map((item) => {
          const state = statusMeta(item)
          const role = resolveRole(item.id)
          // APPLICABLE is accepted for compatibility with API responses from
          // older deployments; current endpoints normalize success to CALCULATED.
          const calculated = item.status === "CALCULATED" || item.status === "APPLICABLE"
          return (
            <div key={item.id} className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1.65fr)_minmax(7rem,0.7fr)_minmax(7rem,0.7fr)_minmax(9rem,0.85fr)] md:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-[#FFFFFF]">{item.method}</p>
                  <span className="rounded-sm border border-[#242429] bg-[#0B0B0C] px-2 py-0.5 text-[11px] font-medium text-[#B8B8C2]">
                    {role.roleLabel}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs text-[#8E8E99]">
                  {item.hasMaterialSensitivity
                    ? `${item.methodology || "Independent valuation engine"} · Full-consensus result`
                    : item.methodology || role.questionAnswered}
                </p>
              </div>
              <div>
                <span className={`inline-flex rounded-full border px-2 py-1 text-[11px] font-medium ${state.classes}`}>{state.label}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 md:contents">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.08em] text-[#8E8E99] md:hidden">Fair value</p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#FFFFFF] md:mt-0">
                    {calculated && finite(item.fairValue) ? `$${fmt.money(item.fairValue)}` : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-[0.08em] text-[#8E8E99] md:hidden">Margin vs market</p>
                  <p className={`mt-1 font-mono text-sm font-semibold tabular-nums md:mt-0 ${finite(item.marginOfSafety) && item.marginOfSafety < 0 ? "text-amber-300" : "text-[#FFFFFF]"}`}>
                    {calculated && finite(item.marginOfSafety) ? `${item.marginOfSafety > 0 ? "+" : ""}${fmt.pct(item.marginOfSafety)}` : "—"}
                  </p>
                  {calculated && finite(item.marginOfSafety) ? (
                    <p className="mt-0.5 text-[11px] text-[#8E8E99]">
                      {describeMarginOfSafety(item.marginOfSafety)}
                    </p>
                  ) : null}
                </div>
              </div>
              <span className="sr-only">{calculated ? "Derived output from the active model inputs." : "No derived output is available."}</span>
            </div>
          )
        })}
      </div>

      {/* Expandable Plain-English Guide explaining how the 5 methods work together */}
      <details className="border-t border-[#242429] bg-[#0B0B0C]/40">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-5 py-3 text-xs font-semibold text-[#B8B8C2] transition-colors hover:text-[#FFFFFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C6F432]">
          <BookOpen className="h-3.5 w-3.5 text-[#C6F432]" aria-hidden="true" />
          How the 5 valuation methods work together &amp; how to interpret them
        </summary>
        <div className="border-t border-[#242429] px-5 py-4">
          <p className="text-xs leading-5 text-[#B8B8C2]">
            No single formula captures every company. VALUATOR runs five independent models in parallel—from a hard balance-sheet liquidation floor to future cash-flow compounding and peer market pricing—so you can see which assumptions are required to justify today&apos;s stock price.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {(Object.values(ENGINE_ROLES)).map((role) => (
              <div key={role.id} className="rounded-sm border border-[#242429] bg-[#0B0B0C] p-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#C6F432]">{role.roleLabel}</p>
                <p className="mt-1 text-xs font-medium text-[#FFFFFF]">{role.questionAnswered}</p>
                <p className="mt-1.5 text-[11px] leading-4 text-[#8E8E99]">{role.plainSummary}</p>
              </div>
            ))}
          </div>
        </div>
      </details>

      <p className="border-t border-[#242429] px-5 py-3 text-[11px] text-[#8E8E99]">Values marked available are derived outputs, not provider forecasts.</p>
    </section>
  )
}
