/**
 * Pure domain & interpretation layer for the 5 Valuation Engines.
 *
 * Clean Architecture boundary:
 * - Zero React or DOM dependencies.
 * - Strictly deterministic transformations of real backend responses.
 * - Never invents a consensus price or fabricates missing financial inputs.
 * - Translates institutional valuation outputs into plain-English analytical roles,
 *   spread explanations, and terminology guides for non-professional investors.
 */

import { fmt } from "@/lib/valuation"
import { translate, type Locale, type MessageKey } from "@/lib/i18n/messages"

export type ValuationEngineId = "asset" | "dcf" | "ddm" | "relative" | "ri"

export interface EngineRoleDescriptor {
  id: ValuationEngineId
  abbreviation: string
  roleLabel: string
  questionAnswered: string
  plainSummary: string
  bestUsedFor: string
}

/**
 * Defines how each of the 5 independent valuation methods fits into the overall
 * analytical picture so investors understand why their outputs naturally differ.
 */
export const ENGINE_ROLES: Record<ValuationEngineId, EngineRoleDescriptor> = {
  asset: {
    id: "asset",
    abbreviation: "NAV",
    roleLabel: "Liquidation Floor",
    questionAnswered: "What is the balance sheet worth today with zero future growth?",
    plainSummary:
      "Counts only existing assets minus liabilities. It ignores future earnings and brand value to set a strict balance-sheet floor.",
    bestUsedFor: "Asset-heavy businesses, banks, industrials, or downside floor checks.",
  },
  dcf: {
    id: "dcf",
    abbreviation: "DCF",
    roleLabel: "Cash Flow Intrinsic Value",
    questionAnswered: "What are future operating cash flows worth in today's dollars?",
    plainSummary:
      "Projects multi-year free cash flow and discounts it back to today using the required return (WACC or Cost of Equity).",
    bestUsedFor: "Operating companies where value comes from future cash generation rather than physical assets.",
  },
  ddm: {
    id: "ddm",
    abbreviation: "DDM",
    roleLabel: "Cash Yield Value",
    questionAnswered: "What is the stock worth based strictly on cash dividends?",
    plainSummary:
      "Values a stock solely on the dividend checks it pays out. Companies that reinvest profits instead of paying dividends will show as Not Applicable.",
    bestUsedFor: "Mature, consistent dividend payers (utilities, consumer staples, REITs).",
  },
  relative: {
    id: "relative",
    abbreviation: "REL",
    roleLabel: "Peer Market Pricing",
    questionAnswered: "How would this stock trade at its industry peers' multiples?",
    plainSummary:
      "Compares earnings (P/E), book equity (P/B), and operating cash profit (EV/EBITDA) against comparable public companies.",
    bestUsedFor: "Checking whether the market prices the company at a premium or discount to competitors.",
  },
  ri: {
    id: "ri",
    abbreviation: "RI",
    roleLabel: "Accounting Value Creation",
    questionAnswered: "Does the company earn more on equity than shareholders require?",
    plainSummary:
      "Starts with today's accounting book value and adds future excess profits (Return on Equity minus Cost of Equity).",
    bestUsedFor: "Firms with irregular free cash flow or no dividends, but clear accounting book value returns.",
  },
}

const roleKeys: Record<ValuationEngineId, [MessageKey, MessageKey, MessageKey, MessageKey]> = {
  asset: ["assetRole", "assetQuestion", "assetSummary", "assetBest"],
  dcf: ["dcfRole", "dcfQuestion", "dcfSummary", "dcfBest"],
  ddm: ["ddmRole", "ddmQuestion", "ddmSummary", "ddmBest"],
  relative: ["relativeRole", "relativeQuestion", "relativeSummary", "relativeBest"],
  ri: ["riRole", "riQuestion", "riSummary", "riBest"],
}

export function engineRole(id: ValuationEngineId, locale: Locale): EngineRoleDescriptor {
  const [role, question, summary, best] = roleKeys[id]
  return { ...ENGINE_ROLES[id], roleLabel: translate(locale, role), questionAnswered: translate(locale, question), plainSummary: translate(locale, summary), bestUsedFor: translate(locale, best) }
}

export interface SpectrumPoint {
  id: ValuationEngineId
  abbreviation: string
  label: string
  roleLabel: string
  fairValue: number
  positionPct: number
  labelLane: "top" | "bottom"
}

export interface SpectrumLayout {
  min: number
  max: number
  marketPrice: number | null
  marketPricePct: number | null
  points: SpectrumPoint[]
}

/**
 * Computes normalized 0-100% horizontal coordinates for all available engine
 * fair values and the live market reference price.
 * Returns null if no valid positive fair values exist.
 */
export function buildValuationSpectrum(
  items: Array<{
    id: string
    method: string
    status?: string
    fairValue?: number | null
  }>,
  marketPrice: number | null,
  locale: Locale = "en",
): SpectrumLayout | null {
  const validItems = items.filter((item) => {
    const calculated = item.status === "CALCULATED" || item.status === "APPLICABLE"
    return (
      calculated &&
      typeof item.fairValue === "number" &&
      Number.isFinite(item.fairValue) &&
      item.fairValue > 0
    )
  })

  if (validItems.length === 0) return null

  const numericValues = validItems.map((item) => item.fairValue as number)
  const validMarketPrice =
    typeof marketPrice === "number" && Number.isFinite(marketPrice) && marketPrice > 0
      ? marketPrice
      : null

  if (validMarketPrice !== null) {
    numericValues.push(validMarketPrice)
  }

  const rawMin = Math.min(...numericValues)
  const rawMax = Math.max(...numericValues)
  // Pad the domain by 12% so markers at the extremes do not clip against container borders.
  const padding = Math.max((rawMax - rawMin) * 0.12, rawMax * 0.06, 1)
  const min = Math.max(0, rawMin - padding)
  const max = rawMax + padding
  const span = max - min || 1

  const toPct = (val: number) => Math.min(100, Math.max(0, ((val - min) / span) * 100))

  const rawPoints = validItems
    .map((item) => {
      const engineId = (item.id in ENGINE_ROLES ? item.id : "dcf") as ValuationEngineId
      const role = engineRole(engineId, locale)
      return {
        id: engineId,
        abbreviation: role.abbreviation,
        label: item.method,
        roleLabel: role.roleLabel,
        fairValue: item.fairValue as number,
        positionPct: toPct(item.fairValue as number),
      }
    })
    .sort((a, b) => a.positionPct - b.positionPct)

  // Stagger closely spaced markers (< 9% apart on the horizontal track) between
  // top and bottom lanes so abbreviation badges remain scannable without colliding.
  const points: SpectrumPoint[] = []
  for (const pt of rawPoints) {
    const prev = points.at(-1)
    const collidesWithPrev = prev !== undefined && Math.abs(pt.positionPct - prev.positionPct) < 9
    const labelLane: "top" | "bottom" =
      collidesWithPrev && prev.labelLane === "bottom" ? "top" : "bottom"
    points.push({ ...pt, labelLane })
  }

  return {
    min,
    max,
    marketPrice: validMarketPrice,
    marketPricePct: validMarketPrice !== null ? toPct(validMarketPrice) : null,
    points,
  }
}

/**
 * Generates a deterministic, plain-English reading guide explaining why the
 * active valuation methods diverge for the current company without inventing
 * a consensus average.
 */
export function buildSpreadSynthesis(
  items: Array<{
    id: string
    method: string
    status?: string
    fairValue?: number | null
  }>,
  marketPrice: number | null,
  locale: Locale = "en",
): {
  headline: string
  explanation: string
} | null {
  const byId = new Map(items.map((item) => [item.id, item]))
  const isAvailable = (id: string) => {
    const item = byId.get(id)
    return (
      (item?.status === "CALCULATED" || item?.status === "APPLICABLE") &&
      typeof item?.fairValue === "number" &&
      Number.isFinite(item.fairValue)
    )
  }

  const assetVal = isAvailable("asset") ? (byId.get("asset")!.fairValue as number) : null
  const dcfVal = isAvailable("dcf") ? (byId.get("dcf")!.fairValue as number) : null
  const relativeVal = isAvailable("relative") ? (byId.get("relative")!.fairValue as number) : null
  const ddmItem = byId.get("ddm")

  const availableValues = items
    .filter((i) => (i.status === "CALCULATED" || i.status === "APPLICABLE") && typeof i.fairValue === "number" && Number.isFinite(i.fairValue))
    .map((i) => i.fairValue as number)

  if (availableValues.length === 0) return null

  const lowest = Math.min(...availableValues)
  const highest = Math.max(...availableValues)

  // Explain the spread between balance sheet floor (Asset-Based) and cash-flow/peer models.
  const parts: string[] = []

  if (locale === "th") {
    if (assetVal !== null && dcfVal !== null) {
      parts.push(`NAV ($${fmt.money(assetVal)}) ดูมูลค่าจากงบดุลวันนี้ ส่วน DCF ($${fmt.money(dcfVal)}) รวมกระแสเงินสดที่คาดว่าจะเกิดในอนาคต จึงอาจได้ผลต่างกัน`)
    }
    if (relativeVal !== null && typeof marketPrice === "number" && Number.isFinite(marketPrice) && marketPrice > 0) {
      const difference = ((relativeVal - marketPrice) / marketPrice) * 100
      parts.push(`วิธีเทียบเคียงให้มูลค่า $${fmt.money(relativeVal)} ต่อหุ้น ต่างจากราคาตลาด $${fmt.money(marketPrice)} อยู่ ${difference >= 0 ? "+" : ""}${difference.toFixed(1)}%`)
    }
    if (ddmItem?.status === "INAPPLICABLE") parts.push("DDM ใช้ไม่ได้เมื่อข้อมูลเงินปันผลไม่เข้าเงื่อนไขของโมเดล")
    return {
      headline: `ผลจากโมเดลที่คำนวณได้อยู่ระหว่าง $${fmt.money(lowest)}–$${fmt.money(highest)} ต่อหุ้น`,
      explanation: parts.join(" ") || "แต่ละวิธีมองคนละด้านของกิจการ: งบดุล กระแสเงินสด เงินปันผล กำไรส่วนเกิน หรือราคาเทียบกับบริษัทใกล้เคียง",
    }
  }

  if (assetVal !== null && dcfVal !== null && dcfVal > assetVal * 1.5) {
    parts.push(
      `Asset-Based ($${fmt.money(assetVal)}) sets the balance-sheet liquidation floor, while DCF ($${fmt.money(dcfVal)}) values future cash-flow growth. A wide gap is normal for intangible-heavy or high-growth companies.`,
    )
  } else if (assetVal !== null && dcfVal !== null) {
    parts.push(
      `Asset-Based ($${fmt.money(assetVal)}) measures net balance-sheet equity today, while DCF ($${fmt.money(dcfVal)}) discounts projected operating cash flows.`,
    )
  }

  if (relativeVal !== null && typeof marketPrice === "number" && Number.isFinite(marketPrice)) {
    const peerDiff = ((relativeVal - marketPrice) / marketPrice) * 100
    parts.push(
      `Relative Valuation ($${fmt.money(relativeVal)}) shows where peer multiples price the business (${peerDiff >= 0 ? "+" : ""}${peerDiff.toFixed(1)}% vs. the $${fmt.money(marketPrice)} live price).`,
    )
  }

  if (ddmItem?.status === "INAPPLICABLE") {
    parts.push(
      `Dividend Discount is skipped because this company reinvests earnings instead of paying a qualifying cash dividend.`,
    )
  }

  return {
    headline: `Active engine outputs span $${fmt.money(lowest)} to $${fmt.money(highest)} per share`,
    explanation:
      parts.join(" ") ||
      "Compare each engine by its role: Asset-Based for the balance-sheet floor, DCF and Residual Income for cash and accounting value, and Relative Valuation for peer pricing.",
  }
}

/**
 * Translates a Margin of Safety percentage into an explicit, plain-English interpretation
 * so non-professional investors understand whether positive/negative means discount or premium.
 */
export function describeMarginOfSafety(marginPct: number | null | undefined, locale: Locale = "en"): string {
  if (typeof marginPct !== "number" || !Number.isFinite(marginPct)) {
    return translate(locale, "marginUnavailable")
  }
  if (Math.abs(marginPct) < 0.05) {
    return translate(locale, "marginNear")
  }
  return marginPct > 0
    ? translate(locale, "marginBelow")
    : translate(locale, "marginAbove")
}

/**
 * Returns a plain-English explanation of which adaptive DCF engine was selected
 * by the backend SIC/sector router and why.
 */
export function describeDcfMethodology(methodology?: string, locale: Locale = "en"): string {
  switch (methodology) {
    case "Capitalized R&D DCF":
      return translate(locale, "dcfCapitalized")
    case "Regulatory FCFE":
      return translate(locale, "dcfRegulatory")
    case "Normalized Median DCF":
      return translate(locale, "dcfNormalized")
    case "Standard Driver-Based DCF":
      return translate(locale, "dcfStandard")
    default:
      return translate(locale, "dcfFallback")
  }
}

/**
 * Translates a Monte Carlo live-price percentile into a concrete, plain-English
 * takeaway so investors immediately see how many simulated paths justify the live price.
 */
export function describeMonteCarloLivePercentile(
  livePrice: number | null | undefined,
  livePricePercentile: number | null | undefined,
  locale: Locale = "en",
): string | null {
  if (
    typeof livePrice !== "number" ||
    !Number.isFinite(livePrice) ||
    livePrice <= 0 ||
    typeof livePricePercentile !== "number" ||
    !Number.isFinite(livePricePercentile)
  ) {
    return null
  }
  const clamped = Math.max(0, Math.min(100, livePricePercentile))
  const shareAbove = Math.max(0, Math.min(100, 100 - clamped))
  if (locale === "th") return `จากการจำลอง 10,000 ครั้ง มี ${shareAbove.toFixed(1)}% ที่ให้มูลค่าเหมาะสมตั้งแต่ $${fmt.money(livePrice)} ขึ้นไป ซึ่งเท่ากับราคาตลาดวันนี้หรือสูงกว่า`
  return `In plain English: ${shareAbove.toFixed(1)}% of our 10,000 simulated runs support a fair value at or above today's $${fmt.money(livePrice)} price.`
}

/**
 * Compares a Reverse-DCF market-implied rate (in percentage points, e.g. 12.0)
 * against the company's current baseline model assumption (in decimal, e.g. 0.10)
 * so non-professional investors have a concrete benchmark.
 */
export function describeExpectationGap(
  requiredPercent: number | null | undefined,
  baselineDecimal: number | null | undefined,
  metricLabel: string,
  locale: Locale = "en",
): {
  baselinePercent: number
  deltaPercentagePoints: number
  summaryText: string
} | null {
  if (
    typeof requiredPercent !== "number" ||
    !Number.isFinite(requiredPercent) ||
    typeof baselineDecimal !== "number" ||
    !Number.isFinite(baselineDecimal)
  ) {
    return null
  }
  const baselinePercent = baselineDecimal * 100
  const deltaPercentagePoints = requiredPercent - baselinePercent
  const absDelta = Math.abs(deltaPercentagePoints)

  let summaryText: string
  if (locale === "th") {
    summaryText = absDelta < 0.2
      ? `ใกล้เคียงสมมติฐานตั้งต้น (${baselinePercent.toFixed(1)}% ${metricLabel})`
      : `สมมติฐานตั้งต้น ${baselinePercent.toFixed(1)}% · ราคาตลาดต้องการ${metricLabel}${deltaPercentagePoints > 0 ? "สูงกว่า" : "ต่ำกว่า"} ${absDelta.toFixed(1)} จุดเปอร์เซ็นต์`
    return { baselinePercent, deltaPercentagePoints, summaryText }
  }
  if (absDelta < 0.2) {
    summaryText = `Aligned with model baseline (${baselinePercent.toFixed(1)}% ${metricLabel})`
  } else if (deltaPercentagePoints > 0) {
    summaryText = `Model baseline: ${baselinePercent.toFixed(1)}% · Market requires +${absDelta.toFixed(1)} pts higher ${metricLabel}`
  } else {
    summaryText = `Model baseline: ${baselinePercent.toFixed(1)}% · Market prices in ${absDelta.toFixed(1)} pts lower ${metricLabel}`
  }

  return {
    baselinePercent,
    deltaPercentagePoints,
    summaryText,
  }
}


