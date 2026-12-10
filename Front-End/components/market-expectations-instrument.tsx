"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import useSWR from "swr"
import { ArrowUpRight, Check, Database, LoaderCircle } from "lucide-react"
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "framer-motion"
import { instrumentStageIds, landingInstrumentCopy, type InstrumentStage } from "@/lib/i18n/landing-instrument-copy"
import { useLocale } from "@/lib/i18n/locale-provider"

const stageCount = instrumentStageIds.length
const stageAnchors = instrumentStageIds.map((_, index) => index / (stageCount - 1))
const magneticCaptureRange = 0.2 / (stageCount - 1)

type JsonRecord = Record<string, unknown>
type EngineKey = "asset" | "dcf" | "ddm" | "relative" | "residual"

type FeaturedResponse = {
  ticker: string
  company_name: string | null
  fetched_at: string
  cache_ttl_seconds: number
  status: "complete" | "partial" | "unavailable"
  providers: string[]
  engines: Record<EngineKey, JsonRecord | null>
  warnings: string[]
}

type MethodDatum = {
  key: EngineKey
  label: string
  value: number | null
  low: number | null
  median: number | null
  high: number | null
  status: string
  methodology: string | null
}

const methodLabels: Record<EngineKey, string> = {
  asset: "Asset",
  dcf: "Adaptive DCF",
  ddm: "Dividend",
  relative: "Relative",
  residual: "Residual income",
}

const fetcher = async (url: string): Promise<FeaturedResponse> => {
  const response = await fetch(url, { signal: AbortSignal.timeout(95000) })
  if (!response.ok) throw new Error(`Featured walkthrough returned ${response.status}`)
  return response.json() as Promise<FeaturedResponse>
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function recordAt(parent: JsonRecord | null | undefined, key: string) {
  const value = parent?.[key]
  return isRecord(value) ? value : undefined
}

function finiteNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value)
}

function formatPercent(value: number | null) {
  return value === null ? null : `${(value * 100).toFixed(1)}%`
}

function formatTimestamp(value: string | undefined, dateLocale: string) {
  if (!value) return null
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  return new Intl.DateTimeFormat(dateLocale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(parsed)
}

function engineStatusLabel(status: string, labels: (typeof landingInstrumentCopy)["en"]["engineStatuses"]) {
  return Object.hasOwn(labels, status) ? labels[status as keyof typeof labels] : status.replaceAll("_", " ")
}

function useInstrumentCopy() {
  const { locale } = useLocale()
  return landingInstrumentCopy[locale]
}

function buildMethods(data: FeaturedResponse | undefined): MethodDatum[] {
  const keys: EngineKey[] = ["asset", "dcf", "ddm", "relative", "residual"]
  return keys.map((key) => {
    const engine = data?.engines[key] ?? null
    const monteCarlo = recordAt(engine, "monte_carlo_results")
    return {
      key,
      label: methodLabels[key],
      value: finiteNumber(engine?.computed_fair_value),
      low: key === "dcf" ? finiteNumber(monteCarlo?.bear_p10) : null,
      median: key === "dcf" ? finiteNumber(monteCarlo?.base_p50) : null,
      high: key === "dcf" ? finiteNumber(monteCarlo?.bull_p90) : null,
      status: typeof engine?.valuation_status === "string" ? engine.valuation_status : "UNAVAILABLE",
      methodology: typeof engine?.valuation_methodology === "string" ? engine.valuation_methodology : null,
    }
  })
}

export function MarketExpectationsInstrument() {
  const { locale } = useLocale()
  const { stages } = landingInstrumentCopy[locale]
  const thai = locale === "th"
  const desktopSceneRef = useRef<HTMLDivElement>(null)
  const scrollAnimationRef = useRef(0)
  const [activeIndex, setActiveIndex] = useState(0)
  const reduceMotion = useReducedMotion()
  const scrollYProgress = useMotionValue(0)
  const { data, error, isLoading } = useSWR("/api/featured-walkthrough", fetcher, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    dedupingInterval: 60 * 60 * 1000,
    keepPreviousData: true,
  })

  const scrollToStage = useCallback((index: number) => {
    const scene = desktopSceneRef.current
    if (!scene) return

    cancelAnimationFrame(scrollAnimationRef.current)
    const startY = window.scrollY
    const sceneTop = startY + scene.getBoundingClientRect().top
    const distance = Math.max(1, scene.offsetHeight - window.innerHeight)
    const targetY = sceneTop + stageAnchors[index] * distance

    if (reduceMotion) {
      window.scrollTo({ top: targetY })
      return
    }

    const duration = 380
    const startedAt = performance.now()
    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - startedAt) / duration)
      const eased = 1 - Math.pow(1 - elapsed, 5)
      window.scrollTo(0, startY + (targetY - startY) * eased)
      if (elapsed < 1) {
        scrollAnimationRef.current = requestAnimationFrame(tick)
      } else {
        scrollAnimationRef.current = 0
      }
    }
    scrollAnimationRef.current = requestAnimationFrame(tick)
  }, [reduceMotion])

  useEffect(() => {
    const scene = desktopSceneRef.current
    if (!scene) return

    let frame = 0
    let settleTimer = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const rect = scene.getBoundingClientRect()
        const distance = Math.max(1, scene.offsetHeight - window.innerHeight)
        const progress = Math.min(1, Math.max(0, -rect.top / distance))
        scrollYProgress.set(progress)
        // Apply 0.025 hysteresis around stage midpoint thresholds (1/6, 3/6, 5/6)
        // so scrolling near a chapter boundary never thrashes between adjacent stages.
        const step = 1 / (stageCount - 1)
        const hysteresis = 0.025
        setActiveIndex((current) => {
          let nextIndex = current
          while (
            nextIndex < stageCount - 1 &&
            progress >= (nextIndex + 0.5) * step + hysteresis
          ) {
            nextIndex += 1
          }
          while (
            nextIndex > 0 &&
            progress <= (nextIndex - 0.5) * step - hysteresis
          ) {
            nextIndex -= 1
          }
          return nextIndex
        })
      })
    }

    const settle = () => {
      if (reduceMotion || scrollAnimationRef.current) return
      const rect = scene.getBoundingClientRect()
      const distance = Math.max(1, scene.offsetHeight - window.innerHeight)
      const rawProgress = -rect.top / distance
      if (rawProgress < 0 || rawProgress > 1) return
      const nearestIndex = Math.min(stageCount - 1, Math.round(rawProgress * (stageCount - 1)))
      const anchorDistance = Math.abs(rawProgress - stageAnchors[nearestIndex])
      if (anchorDistance > 0.002 && anchorDistance <= magneticCaptureRange) scrollToStage(nearestIndex)
    }

    const handleScroll = () => {
      measure()
      window.clearTimeout(settleTimer)
      if (!scrollAnimationRef.current) settleTimer = window.setTimeout(settle, 150)
    }

    const cancelSettle = () => {
      cancelAnimationFrame(scrollAnimationRef.current)
      scrollAnimationRef.current = 0
      window.clearTimeout(settleTimer)
    }

    measure()
    window.addEventListener("scroll", handleScroll, { passive: true })
    window.addEventListener("resize", measure)
    window.addEventListener("wheel", cancelSettle, { passive: true })
    window.addEventListener("touchstart", cancelSettle, { passive: true })
    window.addEventListener("pointerdown", cancelSettle, { passive: true })
    window.addEventListener("keydown", cancelSettle)
    return () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(scrollAnimationRef.current)
      window.clearTimeout(settleTimer)
      window.removeEventListener("scroll", handleScroll)
      window.removeEventListener("resize", measure)
      window.removeEventListener("wheel", cancelSettle)
      window.removeEventListener("touchstart", cancelSettle)
      window.removeEventListener("pointerdown", cancelSettle)
      window.removeEventListener("keydown", cancelSettle)
    }
  }, [reduceMotion, scrollToStage, scrollYProgress])

  return (
    <section id="instrument" className="valuator-instrument relative bg-[#0B0B0C]">
      <div ref={desktopSceneRef} data-instrument-scene className={`instrument-scroll-scene relative hidden lg:block ${reduceMotion ? "instrument-scroll-scene--static" : ""}`}>
        <span id="methods-desktop" className="pointer-events-none absolute left-0 top-1/2" aria-hidden="true" />
        <div className="mx-auto grid w-full max-w-[90rem] grid-cols-[minmax(20rem,0.7fr)_minmax(36rem,1.3fr)] items-start gap-14 px-8 xl:gap-20">
          <div className="instrument-narrative">
            {instrumentStageIds.map((id, index) => (
              reduceMotion ? (
                <StaticNarrative key={id} stage={stages[id]} index={index} thai={thai} />
              ) : (
                <ScrollNarrative key={id} stage={stages[id]} index={index} thai={thai} progress={scrollYProgress} />
              )
            ))}
          </div>
          <div className="instrument-pinned">
            <InstrumentFace
              activeIndex={activeIndex}
              data={data}
              error={error}
              isLoading={isLoading}
              progress={scrollYProgress}
              onSelectStage={scrollToStage}
              reduceMotion={Boolean(reduceMotion)}
            />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[48rem] px-5 py-16 sm:px-8 lg:hidden">
        {instrumentStageIds.map((id, index) => (
          <article key={id} id={id === "methods" ? "methods-mobile" : undefined} data-instrument-stage={id} className="instrument-stage border-t border-white/12 py-14 first:border-t-0">
            <div className="flex items-center gap-4"><span className="font-mono text-xs text-[#C6F432]">0{index + 1}</span><span className="text-sm font-semibold text-[#B8B8C2]">{stages[id].label}</span></div>
            <h2 className={`valuator-display mt-6 text-balance font-semibold text-[#FFFFFF] ${thai ? "max-w-[26rem] text-4xl leading-[1.22] tracking-normal sm:text-5xl" : "max-w-[11ch] text-[clamp(2.8rem,12vw,4.4rem)] leading-[0.94] tracking-[-0.035em]"}`}>{stages[id].title}</h2>
            <p className="mt-6 max-w-[35rem] text-pretty text-base leading-7 text-[#B8B8C2]">{stages[id].copy}</p>
            <div className="mt-9"><InstrumentFace activeIndex={index} data={data} error={error} isLoading={isLoading} reduceMotion /></div>
          </article>
        ))}
      </div>

      <SourceLedger thai={thai} />
    </section>
  )
}

function StaticNarrative({ stage, index, thai }: { stage: InstrumentStage; index: number; thai: boolean }) {
  return (
    <article className="instrument-narrative-static flex flex-col justify-center">
      <NarrativeContent stage={stage} index={index} thai={thai} />
    </article>
  )
}

function ScrollNarrative({ stage, index, thai, progress }: { stage: InstrumentStage; index: number; thai: boolean; progress: MotionValue<number> }) {
  const anchor = stageAnchors[index]
  const enterMidpoint = index === 0 ? 0 : (stageAnchors[index - 1] + anchor) / 2
  const exitMidpoint = index === stageCount - 1 ? 1 : (anchor + stageAnchors[index + 1]) / 2
  const enterStart = Math.max(0, enterMidpoint - 0.055)
  const enterEnd = Math.min(1, enterMidpoint + 0.055)
  const exitStart = Math.max(0, exitMidpoint - 0.055)
  const exitEnd = Math.min(1, exitMidpoint + 0.055)
  const input = index === 0 ? [0, exitStart, exitEnd] : index === stageCount - 1 ? [enterStart, enterEnd, 1] : [enterStart, enterEnd, exitStart, exitEnd]
  const opacityOutput = index === 0 ? [1, 1, 0.3] : index === stageCount - 1 ? [0.3, 1, 1] : [0.3, 1, 1, 0.3]
  const yOutput = index === 0 ? [0, 0, -12] : index === stageCount - 1 ? [18, 0, 0] : [18, 0, 0, -12]
  const blurOutput = index === 0 ? ["blur(0px)", "blur(0px)", "blur(2.5px)"] : index === stageCount - 1 ? ["blur(2.5px)", "blur(0px)", "blur(0px)"] : ["blur(2.5px)", "blur(0px)", "blur(0px)", "blur(2.5px)"]
  const opacity = useTransform(progress, input, opacityOutput)
  const y = useTransform(progress, input, yOutput)
  const filter = useTransform(progress, input, blurOutput)

  return (
    <motion.article className="instrument-narrative-step flex flex-col justify-center" style={{ opacity, y, filter }}>
      <NarrativeContent stage={stage} index={index} thai={thai} />
    </motion.article>
  )
}

function NarrativeContent({ stage, index, thai }: { stage: InstrumentStage; index: number; thai: boolean }) {
  return (
    <>
      <div className="flex items-center gap-4">
        <span className="font-mono text-xs text-[#C6F432]">0{index + 1}</span>
        <span className="text-sm font-semibold text-[#B8B8C2]">{stage.label}</span>
      </div>
      <h2 className={`valuator-display mt-7 text-balance font-semibold text-[#FFFFFF] ${thai ? "text-5xl leading-[1.22] tracking-normal xl:text-6xl" : "max-w-[10ch] text-[clamp(3.15rem,4.15vw,4.85rem)] leading-[0.94] tracking-[-0.035em]"}`}>{stage.title}</h2>
      <p className="mt-7 max-w-[32rem] text-pretty text-lg leading-8 text-[#B8B8C2]">{stage.copy}</p>
    </>
  )
}

function InstrumentFace({
  activeIndex,
  data,
  error,
  isLoading,
  progress,
  onSelectStage,
  reduceMotion = false,
}: {
  activeIndex: number
  data: FeaturedResponse | undefined
  error: Error | undefined
  isLoading: boolean
  progress?: MotionValue<number>
  onSelectStage?: (index: number) => void
  reduceMotion?: boolean
}) {
  const copy = useInstrumentCopy()
  const methods = useMemo(() => buildMethods(data), [data])
  const dcf = data?.engines.dcf ?? null
  const assumptions = recordAt(dcf, "underlying_assumptions")
  const telemetry = recordAt(assumptions, "telemetry")
  const implied = recordAt(dcf, "implied_expectations")
  const warnings = Array.isArray(assumptions?.computational_warnings)
    ? assumptions.computational_warnings.filter((item): item is string => typeof item === "string")
    : []
  const ticker = data?.ticker ?? "MSFT"
  const currentPrice = finiteNumber(dcf?.current_price) ?? finiteNumber(telemetry?.current_price)
  const validMethods = methods.filter((method): method is MethodDatum & { value: number } => method.value !== null)
  const loading = isLoading && !data
  const unavailable = Boolean(error) || data?.status === "unavailable"
  const stageIndex = activeIndex
  const stage = instrumentStageIds[stageIndex]
  const stageProgress = (stageIndex + 1) / stageCount
  const fallbackProgress = useMotionValue(stageIndex / (stageCount - 1))
  const chapterProgress = progress ?? fallbackProgress
  const chapterIndicatorX = useTransform(chapterProgress, [0, 1], ["0%", "300%"])
  return (
    <div className="instrument-face relative overflow-hidden border border-white/16 bg-[#121214]">
      <header className="relative z-10 border-b border-white/12 px-6 py-5 sm:px-7 sm:py-6">
        <div className="flex items-start justify-between gap-6">
          <div>
            <p className="text-xs font-semibold text-[#C6F432]">{copy.featured} · {ticker}</p>
            <p className="mt-2 text-sm text-[#B8B8C2]">
              {data?.company_name ?? (loading ? copy.loadingCompany : copy.companyRecord)}
            </p>
          </div>
          <div aria-live="polite"><StatusBadge loading={loading} unavailable={unavailable} partial={data?.status === "partial"} /></div>
        </div>
        <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-6 border-t border-white/10 pt-4 text-xs">
          <ReadoutInline label={copy.resolved} value={`${validMethods.length} / 5`} />
          <ReadoutInline label={copy.dataAsOf} value={data ? formatTimestamp(data.fetched_at, copy.dateLocale) ?? copy.timestampUnavailable : copy.awaitingData} align="right" />
        </div>
      </header>

      {onSelectStage ? (
        <nav className="instrument-chapter-nav relative border-b border-white/12" aria-label={copy.chapters}>
          <div className="grid grid-cols-4">
            {instrumentStageIds.map((id, index) => (
              <button
                key={id}
                type="button"
                className={`instrument-chapter-button min-h-[3.25rem] border-r border-white/10 px-4 py-3 text-left text-xs font-semibold last:border-r-0 sm:px-6 ${index === stageIndex ? "text-[#FFFFFF]" : index < stageIndex ? "text-[#B8B8C2]" : "text-[#8E8E99]"}`}
                aria-current={index === stageIndex ? "step" : undefined}
                onClick={() => onSelectStage(index)}
              >
                <span className="mr-2 font-mono text-[0.65rem] text-[#C6F432]">0{index + 1}</span>{copy.stages[id].label}
              </button>
            ))}
          </div>
          <motion.span className="pointer-events-none absolute bottom-0 left-0 h-0.5 w-1/4 bg-[#C6F432]" style={{ x: chapterIndicatorX }} />
        </nav>
      ) : (
        <div
          className="relative h-1 overflow-hidden border-b border-white/12 bg-white/10"
          role="progressbar"
          aria-label={copy.progress}
          aria-valuemin={0}
          aria-valuemax={stageCount}
          aria-valuenow={stageIndex + 1}
          aria-valuetext={copy.stageProgress(stageIndex + 1, stageCount)}
        >
          <div className="absolute inset-0 origin-left bg-[#C6F432]" style={{ transform: `scaleX(${stageProgress})` }} />
        </div>
      )}

      <div className="instrument-viewport relative min-h-0 p-6 sm:p-7 xl:p-8">
        {loading ? <LoadingState /> : unavailable ? <UnavailableState ticker={ticker} /> : null}
        {!loading && !unavailable && reduceMotion ? (
          <div className="h-full">
            {stage === "evidence" ? <EvidenceState data={data} methods={methods} /> : null}
            {stage === "assumptions" ? <AssumptionsState assumptions={assumptions} telemetry={telemetry} /> : null}
            {stage === "methods" ? <MethodsState methods={methods} reduceMotion /> : null}
            {stage === "expectations" ? <ExpectationsState methods={methods} currentPrice={currentPrice} implied={implied} warnings={warnings} reduceMotion /> : null}
          </div>
        ) : null}
        {!loading && !unavailable && !reduceMotion && progress ? (
          <div className="instrument-layer-stack h-full">
            <InstrumentLayer index={0} activeIndex={activeIndex} progress={progress}><EvidenceState data={data} methods={methods} /></InstrumentLayer>
            <InstrumentLayer index={1} activeIndex={activeIndex} progress={progress}><AssumptionsState assumptions={assumptions} telemetry={telemetry} /></InstrumentLayer>
            <InstrumentLayer index={2} activeIndex={activeIndex} progress={progress}><MethodsState methods={methods} progress={progress} reduceMotion={false} /></InstrumentLayer>
            <InstrumentLayer index={3} activeIndex={activeIndex} progress={progress}><ExpectationsState methods={methods} currentPrice={currentPrice} implied={implied} warnings={warnings} progress={progress} reduceMotion={false} /></InstrumentLayer>
          </div>
        ) : null}
      </div>

      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-white/12 bg-[#0E0E10]/80 px-4 py-3 text-xs sm:grid sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-4 sm:px-7 sm:py-3.5">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-[#8E8E99]">{copy.stage}</p>
          <p className="mt-0.5 font-mono font-semibold text-[#FFFFFF]">{stageIndex + 1} / {stageCount}</p>
        </div>
        <div className="hidden min-w-0 truncate text-[#8E8E99] sm:block">
          {validMethods.length ? (
            <span className="font-mono text-[11px] text-[#B8B8C2]">
              {validMethods.map((m) => `${m.label}: ${formatMoney(m.value)}`).join(" · ")}
            </span>
          ) : (
            <span>{copy.evidenceTrail}</span>
          )}
        </div>
        <Link
          href={`/stocks/${ticker}/valuation`}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 font-semibold text-[#C6F432] transition-colors hover:text-[#D4F759]"
        >
          {copy.fullAnalysis(ticker)}
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </footer>
    </div>
  )
}

function InstrumentLayer({ index, activeIndex, progress, children }: { index: number; activeIndex: number; progress: MotionValue<number>; children: ReactNode }) {
  const anchor = stageAnchors[index]
  const enterMidpoint = index === 0 ? 0 : (stageAnchors[index - 1] + anchor) / 2
  const exitMidpoint = index === stageCount - 1 ? 1 : (anchor + stageAnchors[index + 1]) / 2
  const input = index === 0
    ? [0, exitMidpoint - 0.045, exitMidpoint + 0.045]
    : index === stageCount - 1
      ? [enterMidpoint - 0.045, enterMidpoint + 0.045, 1]
      : [enterMidpoint - 0.045, enterMidpoint + 0.045, exitMidpoint - 0.045, exitMidpoint + 0.045]
  const opacityOutputs = index === 0 ? [1, 1, 0] : index === stageCount - 1 ? [0, 1, 1] : [0, 1, 1, 0]
  const yOutputs = index === 0 ? [0, 0, -10] : index === stageCount - 1 ? [14, 0, 0] : [14, 0, 0, -10]
  const opacity = useTransform(progress, input, opacityOutputs)
  const y = useTransform(progress, input, yOutputs)

  return (
    <motion.div
      className="instrument-layer absolute inset-0 overflow-y-auto overscroll-contain pb-4 pr-1 scrollbar-thin"
      style={{
        opacity,
        y,
        pointerEvents: activeIndex === index ? "auto" : "none",
      }}
      aria-hidden={activeIndex !== index}
    >
      {children}
    </motion.div>
  )
}

function StatusBadge({ loading, unavailable, partial }: { loading: boolean; unavailable: boolean; partial: boolean }) {
  const copy = useInstrumentCopy()
  if (loading) return <span className="flex items-center gap-2 font-mono text-xs font-bold text-[#B8B8C2]"><LoaderCircle className="size-3.5 animate-spin" />{copy.validating}</span>
  if (unavailable) return <span className="flex items-center gap-2 font-mono text-xs font-bold text-[#B8B8C2]"><Database className="size-3.5" />{copy.unavailableBadge}</span>
  return <span className="flex items-center gap-2 font-mono text-xs font-bold text-[#C6F432]"><Check className="size-3.5" />{partial ? copy.partial : copy.validated}</span>
}

function LoadingState() {
  const copy = useInstrumentCopy()
  return (
    <div className="flex min-h-[26rem] flex-col justify-between">
      <div>
        <p className="text-sm font-semibold text-[#FFFFFF]">{copy.loadingTitle}</p>
        <p className="mt-2 max-w-md text-sm leading-6 text-[#B8B8C2]">{copy.loadingCopy}</p>
      </div>
      <div className="space-y-3" aria-hidden="true">
        {copy.loadingLabels.map((label) => (
          <div key={label} className="flex items-center gap-4 border-b border-white/12 px-4 py-4 text-sm text-[#B8B8C2]"><LoaderCircle className="size-4 animate-spin text-[#C6F432]" />{label}</div>
        ))}
      </div>
    </div>
  )
}

function UnavailableState({ ticker }: { ticker: string }) {
  const copy = useInstrumentCopy()
  return (
    <div className="flex min-h-[26rem] flex-col items-start justify-center">
      <Database className="size-6 text-[#B8B8C2]" />
      <h3 className="mt-5 text-xl font-semibold text-[#FFFFFF]">{copy.unavailableTitle}</h3>
      <p className="mt-3 max-w-md text-sm leading-6 text-[#B8B8C2]">{copy.unavailableCopy(ticker)}</p>
      <Link href={`/stocks/${ticker}/valuation`} className="mt-7 inline-flex min-h-11 items-center gap-2 border-b border-[#C6F432] font-semibold text-[#C6F432]">{copy.openWorkspace(ticker)} <ArrowUpRight className="size-4" /></Link>
    </div>
  )
}

function EvidenceState({ data, methods }: { data: FeaturedResponse | undefined; methods: MethodDatum[] }) {
  const copy = useInstrumentCopy()
  const returned = methods.filter((method) => method.status !== "UNAVAILABLE").length
  const providers = data?.providers.slice(0, 4) ?? []
  return (
    <div>
      <StateHeading title={copy.evidenceTitle} copy={copy.evidenceCopy} />
      <div className="mt-5 grid gap-px border border-white/12 bg-white/12 sm:grid-cols-2">
        <EvidenceCell label={copy.ticker} value={data?.ticker ?? copy.unavailable} />
        <EvidenceCell label={copy.engineResponses} value={copy.returned(returned)} />
        <EvidenceCell label={copy.responseTimestamp} value={formatTimestamp(data?.fetched_at, copy.dateLocale) ?? copy.timestampUnavailable} />
        <EvidenceCell label={copy.cachePolicy} value={copy.cachePolicyValue} />
      </div>
      <div className="mt-5">
        <p className="text-xs font-semibold text-[#8E8E99]">{copy.engineReadout}</p>
        <div className="mt-2.5 grid gap-px border border-white/12 bg-white/12 sm:grid-cols-5">
          {methods.map((method) => (
            <div key={method.key} className="bg-[#121214] px-3 py-2.5">
              <p className="truncate text-[11px] text-[#8E8E99]">{method.label}</p>
              <p className="mt-1 font-mono text-xs font-semibold text-[#FFFFFF]">
                {method.value !== null ? formatMoney(method.value) : engineStatusLabel(method.status, copy.engineStatuses)}
              </p>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-5">
        <p className="text-xs font-semibold text-[#8E8E99]">{copy.reportedProviders}</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {providers.length ? providers.map((provider) => <span key={provider} className="border border-white/16 bg-[#0E0E10]/50 px-3.5 py-1.5 text-xs text-[#B8B8C2]">{provider}</span>) : <span className="text-sm text-[#8E8E99]">{copy.providersUnavailable}</span>}
        </div>
      </div>
    </div>
  )
}

function AssumptionsState({ assumptions, telemetry }: { assumptions: JsonRecord | undefined; telemetry: JsonRecord | undefined }) {
  const copy = useInstrumentCopy()
  const rows = [
    ["Risk-free rate", formatPercent(finiteNumber(assumptions?.risk_free_rate) ?? finiteNumber(telemetry?.risk_free_rate)), copy.providerInput],
    ["Market risk premium", formatPercent(finiteNumber(assumptions?.market_risk_premium) ?? finiteNumber(telemetry?.market_risk_premium)), copy.globalAssumption],
    ["Cost of equity", formatPercent(finiteNumber(assumptions?.cost_of_equity) ?? finiteNumber(telemetry?.cost_of_equity)), copy.derived],
    ["Discount rate / WACC", formatPercent(finiteNumber(assumptions?.wacc)), copy.modelAssumption],
  ]
  return (
    <div>
      <StateHeading title={copy.assumptionsTitle} copy={copy.assumptionsCopy} />
      <div className="mt-6 border border-white/12 bg-[#0E0E10]/40">
        {rows.map(([label, value, kind]) => (
          <div key={label} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-white/12 px-5 py-4 last:border-b-0 sm:grid-cols-[1fr_8rem_9rem] sm:px-6">
            <span className="text-sm text-[#B8B8C2]">{label}</span>
            <strong className="font-mono text-sm text-[#FFFFFF]">{value ?? copy.unavailable}</strong>
            <span className="col-span-2 text-xs text-[#8E8E99] sm:col-span-1">{kind}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function MethodsState({ methods, reduceMotion, progress }: { methods: MethodDatum[]; reduceMotion: boolean; progress?: MotionValue<number> }) {
  const copy = useInstrumentCopy()
  const dcf = methods.find((method) => method.key === "dcf")
  return (
    <div className="instrument-state instrument-state--methods">
      <StateHeading title={copy.methodsTitle} copy={copy.methodsCopy} />
      <MonteCarloRange method={dcf} progress={progress} reduceMotion={reduceMotion} />
      <ValuationPlot methods={methods} currentPrice={null} compact progress={progress} reduceMotion={reduceMotion} />
    </div>
  )
}

function ExpectationsState({ methods, currentPrice, implied, warnings, reduceMotion, progress }: { methods: MethodDatum[]; currentPrice: number | null; implied: JsonRecord | undefined; warnings: string[]; reduceMotion: boolean; progress?: MotionValue<number> }) {
  const copy = useInstrumentCopy()
  const growth = finiteNumber(implied?.implied_stage_1_revenue_cagr ?? implied?.implied_revenue_cagr)
  const margin = finiteNumber(implied?.implied_target_ebit_margin ?? implied?.implied_operating_margin)
  const converged = growth !== null || margin !== null
  return (
    <div>
      <StateHeading title={converged ? copy.expectationsTitle : copy.solverUnavailableTitle} copy={converged ? copy.expectationsCopy : copy.solverUnavailableCopy} />
      <ValuationPlot methods={methods} currentPrice={currentPrice} compact progress={progress} reduceMotion={reduceMotion} />
      <div className="mt-5 grid gap-px border border-white/12 bg-white/12 sm:grid-cols-3">
        <ExpectationCell label={copy.marketPrice} value={currentPrice === null ? copy.unavailable : formatMoney(currentPrice)} />
        <ExpectationCell label="Required stage-1 growth" value={formatPercent(growth) ?? copy.unavailable} />
        <ExpectationCell label="Required target EBIT margin" value={formatPercent(margin) ?? copy.unavailable} />
      </div>
      {!converged && warnings.length ? <p className="mt-3.5 text-xs leading-5 text-[#FFB19D]">{warnings[0]}</p> : null}
    </div>
  )
}

function MonteCarloRange({ method, reduceMotion, progress }: { method: MethodDatum | undefined; reduceMotion: boolean; progress?: MotionValue<number> }) {
  const copy = useInstrumentCopy()
  const fallbackProgress = useMotionValue(1)
  const motionProgress = progress ?? fallbackProgress
  const rangeScale = useTransform(motionProgress, [0.48, 0.58], [0, 1])
  const medianScale = useTransform(motionProgress, [0.46, 0.55], [0, 1])
  const valueOpacity = useTransform(motionProgress, [0.46, 0.55], [0.35, 1])

  if (!method || method.low === null || method.median === null || method.high === null) {
    return <div className="mt-5 border border-white/12 bg-[#0E0E10]/40 px-5 py-4 text-sm text-[#8E8E99]">{copy.monteCarloUnavailable}</div>
  }

  const min = method.low
  const span = method.high - method.low || 1
  const medianPosition = Math.min(100, Math.max(0, ((method.median - min) / span) * 100))

  return (
    <div className="mt-5 border border-white/12 bg-[#0E0E10]/40 px-5 py-4">
      <motion.div className="grid grid-cols-3 gap-4" style={reduceMotion ? undefined : { opacity: valueOpacity }}>
        <MonteCarloValue label={copy.monteCarloBear} value={method.low} />
        <MonteCarloValue label={copy.monteCarloBase} value={method.median} emphasized />
        <MonteCarloValue label={copy.monteCarloBull} value={method.high} align="right" />
      </motion.div>
      <div
        className="relative mt-3.5 h-6"
        role="img"
        aria-label={copy.monteCarloRange(formatMoney(method.low), formatMoney(method.high), formatMoney(method.median))}
      >
        <div className="absolute inset-x-0 top-1/2 h-px bg-white/16" />
        <motion.div
          className="absolute inset-x-0 top-1/2 h-2 origin-center -translate-y-1/2 bg-[#C6F432]/28"
          style={reduceMotion ? undefined : { scaleX: rangeScale }}
        />
        <motion.span
          className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 bg-[#FFFFFF]"
          style={{ left: `${medianPosition}%`, ...(reduceMotion ? {} : { scale: medianScale }) }}
        />
        <span className="absolute left-0 top-1/2 h-3.5 w-px -translate-y-1/2 bg-[#C6F432]" />
        <span className="absolute right-0 top-1/2 h-3.5 w-px -translate-y-1/2 bg-[#C6F432]" />
      </div>
    </div>
  )
}

function MonteCarloValue({ label, value, emphasized = false, align = "left" }: { label: string; value: number; emphasized?: boolean; align?: "left" | "right" }) {
  return <div className={align === "right" ? "text-right" : emphasized ? "text-center" : "text-left"}><p className={`text-[0.68rem] ${emphasized ? "text-[#C6F432]" : "text-[#8E8E99]"}`}>{label}</p><p className="mt-1 font-mono text-sm font-semibold text-[#FFFFFF]">{formatMoney(value)}</p></div>
}

function ValuationPlot({ methods, currentPrice, compact = false, reduceMotion = false, progress }: { methods: MethodDatum[]; currentPrice: number | null; compact?: boolean; reduceMotion?: boolean; progress?: MotionValue<number> }) {
  const copy = useInstrumentCopy()
  const fallbackProgress = useMotionValue(1)
  const motionProgress = progress ?? fallbackProgress
  const plotReveal = useTransform(motionProgress, [0.48, 0.62], ["inset(0 100% 0 0)", "inset(0 0% 0 0)"])
  const priceScale = useTransform(motionProgress, [0.78, 0.88], [0, 1])
  const values = methods.flatMap((method) => [method.value, method.low, method.high]).filter((value): value is number => value !== null && value > 0)
  if (currentPrice !== null && currentPrice > 0) values.push(currentPrice)
  if (!values.length) return <p className="mt-6 border border-white/12 bg-[#0E0E10]/40 px-5 py-8 text-sm text-[#8E8E99]">{copy.plotUnavailable}</p>
  const rawMin = Math.min(...values)
  const rawMax = Math.max(...values)
  const padding = Math.max((rawMax - rawMin) * 0.12, rawMax * 0.05)
  const min = Math.max(0, rawMin - padding)
  const max = rawMax + padding
  const positionPercent = (value: number) => Math.min(100, Math.max(0, ((value - min) / (max - min || 1)) * 100))
  const position = (value: number) => `${positionPercent(value)}%`
  const currentPricePosition = currentPrice !== null ? positionPercent(currentPrice) : null
  const priceLabelTransform = currentPricePosition === null
    ? "translateX(-50%)"
    : currentPricePosition <= 12
      ? "translateX(0)"
      : currentPricePosition >= 88
        ? "translateX(-100%)"
        : "translateX(-50%)"

  return (
    <figure className={`mt-5 ${compact ? "space-y-2.5" : "space-y-3.5"}`} aria-label={copy.plotRange(formatMoney(min), formatMoney(max))}>
      <div className="grid grid-cols-[6.75rem_1fr] items-end sm:grid-cols-[10.5rem_1fr]">
        <span className="px-3 font-mono text-[0.68rem] uppercase tracking-wider text-[#8E8E99] sm:px-5">{copy.plotEngine}</span>
        <div className="flex justify-between gap-2 px-3 font-mono text-[0.68rem] text-[#8E8E99] sm:px-5">
          <span className="whitespace-nowrap">{formatMoney(min)}</span>
          <span className="whitespace-nowrap">{copy.plotUnit}</span>
          <span className="whitespace-nowrap" data-testid="valuation-plot-max-label">{formatMoney(max)}</span>
        </div>
      </div>
      {currentPricePosition !== null ? (
        <div className="grid grid-cols-[6.75rem_1fr] sm:grid-cols-[10.5rem_1fr]" aria-hidden="true">
          <span />
          <div className="relative h-6 px-3 sm:px-5">
            <div className="relative flex h-full items-center">
              <span
                className="absolute whitespace-nowrap bg-[#121214] px-1.5 font-mono text-[0.65rem] font-semibold text-[#C6F432]"
                style={{ left: `${currentPricePosition}%`, transform: priceLabelTransform }}
                data-testid="valuation-plot-price-label"
              >
                {copy.plotPrice}
              </span>
            </div>
          </div>
        </div>
      ) : null}
      <div className="relative border border-white/14 bg-[#0E0E10]/40">
        {currentPrice !== null ? (
          <div className="pointer-events-none absolute inset-0 grid grid-cols-[6.75rem_1fr] sm:grid-cols-[10.5rem_1fr]" aria-hidden="true">
            <span />
            <div className="relative h-full px-3 sm:px-5">
              <div className="relative h-full">
                <motion.div className="absolute inset-y-0 z-20 w-px origin-top bg-[#C6F432]" style={{ left: position(currentPrice), ...(reduceMotion ? {} : { scaleY: priceScale }) }} />
              </div>
            </div>
          </div>
        ) : null}
        {methods.map((method, index) => (
          <div key={method.key} className="grid min-h-11 grid-cols-[6.75rem_1fr] items-center border-b border-white/10 last:border-b-0 sm:grid-cols-[10.5rem_1fr]">
            <span className="truncate px-3 py-2.5 text-xs font-medium text-[#B8B8C2] sm:px-5">{method.label}</span>
            <motion.div className="relative h-full border-l border-white/10 px-3 sm:px-5" style={!reduceMotion && currentPrice === null ? { clipPath: plotReveal } : undefined}>
              <div className="relative h-full">
                {method.value !== null ? (
                  <>
                    {method.low !== null && method.high !== null ? <motion.div className="absolute top-1/2 h-1 origin-left -translate-y-1/2 bg-[#C6F432]/30" style={{ left: position(method.low), width: `calc(${position(method.high)} - ${position(method.low)})` }} initial={reduceMotion ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: reduceMotion ? 0 : 0.38, delay: reduceMotion ? 0 : index * 0.035, ease: [0.22, 1, 0.36, 1] }} /> : null}
                    <motion.span className="absolute top-1/2 z-10 size-2 -translate-x-1/2 -translate-y-1/2 bg-[#FFFFFF]" style={{ left: position(method.value) }} title={`${method.label}: ${formatMoney(method.value)}`} initial={reduceMotion ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: reduceMotion ? 0 : 0.28, delay: reduceMotion ? 0 : 0.08 + index * 0.04, ease: [0.22, 1, 0.36, 1] }} />
                    {!compact ? <span className="absolute top-1/2 -translate-y-1/2 pl-2 font-mono text-[0.68rem] text-[#B8B8C2]" style={{ left: position(method.value) }}>{formatMoney(method.value)}</span> : null}
                  </>
                ) : <span className="absolute inset-y-0 left-0 flex items-center text-[0.7rem] text-[#8E8E99]">{engineStatusLabel(method.status, copy.engineStatuses)}</span>}
              </div>
            </motion.div>
          </div>
        ))}
      </div>
      <figcaption className="pt-2 text-xs leading-5 text-[#8E8E99]">{copy.plotCaption}</figcaption>
    </figure>
  )
}

function StateHeading({ title, copy }: { title: string; copy: string }) {
  return <div><h3 className="text-xl font-semibold text-[#FFFFFF]">{title}</h3><p className="mt-2 max-w-xl text-sm leading-6 text-[#B8B8C2]">{copy}</p></div>
}

function EvidenceCell({ label, value }: { label: string; value: string }) {
  return <div className="min-h-24 bg-[#121214] px-5 py-4 sm:px-6 sm:py-5"><p className="text-xs text-[#8E8E99]">{label}</p><p className="mt-3 text-sm font-semibold text-[#FFFFFF]">{value}</p></div>
}

function ExpectationCell({ label, value }: { label: string; value: string }) {
  return <div className="bg-[#121214] px-5 py-4"><p className="text-xs text-[#8E8E99]">{label}</p><p className="mt-2 font-mono text-sm font-semibold text-[#FFFFFF]">{value}</p></div>
}

function ReadoutInline({ label, value, align = "left" }: { label: string; value: string; align?: "left" | "right" }) {
  return <div className={`min-w-0 ${align === "right" ? "text-right" : ""}`}><span className="text-[#8E8E99]">{label}</span><span className="ml-2 truncate font-mono font-semibold text-[#B8B8C2]" title={value}>{value}</span></div>
}

function SourceLedger({ thai }: { thai: boolean }) {
  const copy = useInstrumentCopy()
  return (
    <div id="sources" className="border-y border-white/12 bg-[#0B0B0C]">
      <div className="mx-auto grid max-w-[90rem] gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_1fr] lg:items-end">
        <div><p className="text-sm font-semibold text-[#C6F432]">{copy.sourcesLabel}</p><h2 className={`valuator-display mt-6 text-balance font-semibold text-[#FFFFFF] ${thai ? "text-4xl leading-[1.22] tracking-normal sm:text-5xl xl:text-6xl" : "max-w-[11ch] text-5xl leading-[0.92] tracking-[-0.035em] sm:text-7xl"}`}>{copy.sourcesTitle}</h2></div>
        <div>
          <p className="max-w-[38rem] text-lg leading-8 text-[#B8B8C2]">{copy.sourcesCopy}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="https://www.sec.gov/edgar/search/" target="_blank" rel="noreferrer" className="valuator-source-link"><Database className="size-4" />SEC EDGAR <ArrowUpRight className="size-4" /></a>
            <a href="https://fiscaldata.treasury.gov/" target="_blank" rel="noreferrer" className="valuator-source-link"><Database className="size-4" />{copy.treasury} <ArrowUpRight className="size-4" /></a>
          </div>
        </div>
      </div>
    </div>
  )
}
