import { cookies } from "next/headers";
import { translate, type Locale } from "./messages";

export async function getRequestTranslator() {
  const locale: Locale = (await cookies()).get("valuator-locale")?.value === "th" ? "th" : "en";
  return { locale, t: (key: Parameters<typeof translate>[1]) => translate(locale, key) };
}
