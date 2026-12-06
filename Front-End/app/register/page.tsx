import { AuthPageShell } from "@/components/auth/auth-page-shell";
import { safeNextPath } from "@/lib/auth/redirect";
import { isGoogleAuthEnabled } from "@/lib/supabase/config";
import { RegisterForm } from "./RegisterForm";
import { getRequestTranslator } from "@/lib/i18n/server";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = safeNextPath((await searchParams).next);
  const { t } = await getRequestTranslator();

  return (
    <AuthPageShell
      title={t("authRegisterTitle")}
      description={t("authRegisterIntro")}
      contextAction="register"
      nextPath={next}
    >
      <RegisterForm next={next} googleEnabled={isGoogleAuthEnabled()} />

      <p className="mt-6 text-center text-[12px] text-[#8E8E99]">
        {t("authPrivate")}
      </p>
    </AuthPageShell>
  );
}
