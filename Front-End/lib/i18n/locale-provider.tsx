"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { translate, type Locale, type MessageKey } from "./messages";

const LocaleContext = createContext<{ locale: Locale; setLocale: (locale: Locale) => void }>({ locale: "en", setLocale: () => {} });

export function LocaleProvider({ children, initialLocale }: { children: ReactNode; initialLocale: Locale }) {
  const [locale, setLocale] = useState(initialLocale);
  const pathname = usePathname();
  // The public landing page keeps its English editorial copy regardless of workspace preference.
  useEffect(() => { document.documentElement.lang = pathname === "/" ? "en" : locale; }, [locale, pathname]);
  const changeLocale = (next: Locale) => {
    document.cookie = `valuator-locale=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    setLocale(next);
  };
  return <LocaleContext.Provider value={{ locale, setLocale: changeLocale }}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const { locale, setLocale } = useContext(LocaleContext);
  return { locale, setLocale, t: (key: MessageKey) => translate(locale, key) };
}
