"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LoaderCircle, Search, UserRound } from "lucide-react";

import { SaveStockButton } from "@/features/saved-stocks/save-stock-button";
import { useSavedStocks } from "@/features/saved-stocks/saved-stocks-provider";
import { sectionFromPathname } from "@/features/saved-stocks/validation";
import { useTickerSearch } from "@/features/ticker-search/use-ticker-search";
import { useLocale } from "@/lib/i18n/locale-provider";
import { LanguageSwitcher } from "@/components/language-switcher";

const navigation = [
  ["Summary", "summary"],
  ["News", "news"],
  ["Valuation", "valuation"],
] as const;

export function WorkspaceTopbar({ ticker }: { ticker: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { mode } = useSavedStocks();
  const { t } = useLocale();
  const {
    query: value,
    setQuery: setValue,
    handleInputChange,
    handleKeyDown,
    error,
    loading,
    handleSubmit: submit,
  } = useTickerSearch({
    onSuccess: (symbol) => {
      router.push(`/stocks/${symbol}/summary`);
      setValue("");
    },
  });

  return (
    <header className="workspace-topbar">
      <div className="workspace-topbar__row">
        <Link className="workspace-brand valuator-wordmark" href="/" aria-label="VALUATOR home">
          <span className="workspace-brand__full">VALUATOR</span>
          <span className="workspace-brand__compact" aria-hidden="true">V</span>
          <span aria-hidden="true" className="workspace-brand__mark" />
        </Link>

        <nav className="workspace-view-nav" aria-label="Stock workspace views">
          {navigation.map(([, route]) => {
            const active = pathname.endsWith(`/${route}`);
            return (
              <Link
                className={active ? "workspace-view-nav__link workspace-view-nav__link--active" : "workspace-view-nav__link"}
                href={`/stocks/${ticker}/${route}`}
                key={route}
                aria-current={active ? "page" : undefined}
                prefetch
              >
                {route === "summary" ? t("summary") : route === "news" ? t("news") : t("valuation")}
              </Link>
            );
          })}
        </nav>

        <form className="workspace-search-form" onSubmit={submit}>
          <div className={`workspace-search ${loading ? "workspace-search--loading" : ""}`}>
            <label className="sr-only" htmlFor="workspace-ticker">
              {t("search")}
            </label>
            {loading ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="size-4" aria-hidden="true" />
            )}
            <input
              id="workspace-ticker"
              suppressHydrationWarning
              value={value}
              onChange={(event) => handleInputChange(event.target.value)}
              onKeyDown={handleKeyDown}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              disabled={loading}
              placeholder={`${t("search")} (${ticker})`}
              maxLength={64}
              className="uppercase placeholder:normal-case"
            />
          </div>
          {error ? <span className="workspace-search__error" role="alert">{error}</span> : null}
        </form>

        <div className="workspace-topbar__actions">
          <LanguageSwitcher />
          <SaveStockButton
            ticker={ticker}
            section={sectionFromPathname(pathname)?.section ?? "summary"}
          />
          <Link
            href={mode === "guest"
              ? `/login?next=${encodeURIComponent(pathname)}`
              : `/account?returnTo=${encodeURIComponent(pathname)}`}
            className="workspace-account-action"
            aria-label={mode === "guest" ? t("signIn") : t("account")}
            title={mode === "guest" ? t("signIn") : t("account")}
          >
            <UserRound className="size-4" aria-hidden="true" />
            <span className="workspace-account-action__label">{mode === "guest" ? t("signIn") : t("account")}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
