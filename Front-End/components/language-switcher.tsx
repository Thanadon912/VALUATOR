"use client";

import { useLocale } from "@/lib/i18n/locale-provider";
import { useRouter } from "next/navigation";
import type { Locale } from "@/lib/i18n/messages";

const options: Locale[] = ["en", "th"];

export function LanguageSwitcher() {
  const { locale, setLocale } = useLocale();
  const router = useRouter();
  return (
    <div className="inline-flex rounded-md border border-white/15 p-0.5" role="group" aria-label="Language / ภาษา">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => {
            setLocale(option);
            router.refresh();
          }}
          aria-pressed={locale === option}
          className={`min-h-11 min-w-11 rounded px-2 text-xs font-semibold ${locale === option ? "bg-[#C6F432] text-[#0B0B0C]" : "text-[#B8B8C2] hover:text-white"}`}
        >
          {option.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
