import { AuthPageShell } from "@/components/auth/auth-page-shell";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { authPageHref, safeNextPath } from "@/lib/auth/redirect";
import { isGoogleAuthEnabled } from "@/lib/supabase/config";
import { LoginForm } from "./LoginForm";
import Link from "next/link";
import { StatusNotice } from "@/components/ui/status-notice";
import { getRequestTranslator } from "@/lib/i18n/server";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; authError?: string; message?: string }>;
}) {
  const params = await searchParams;
  const { t } = await getRequestTranslator();
  const next = safeNextPath(params.next);
  const authError = params.authError === "confirmation_failed" ? t("authInvalidLinkBody") : null;
  const passwordUpdated = params.message === "password_updated";
  const notice = authError ? (
    <StatusNotice
      tone="error"
      title={t("authInvalidLink")}
      actions={(
        <>
          <Link className="inline-flex min-h-11 items-center font-semibold text-[#C6F432] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F432]" href={authPageHref("/forgot-password", next)}>
            {t("authRequestNew")}
          </Link>
          <Link className="inline-flex min-h-11 items-center font-semibold text-[#FFFFFF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F432]" href={authPageHref("/register", next)}>
            {t("authReturnSetup")}
          </Link>
        </>
      )}
    >
      {authError}
    </StatusNotice>
  ) : passwordUpdated ? (
    <StatusNotice tone="success" title={t("authPasswordUpdated")}>
      {t("authPasswordUpdatedBody")}
    </StatusNotice>
  ) : null;

  return (
    <AuthPageShell
      title={t("signIn")}
      description={t("authLoginIntro")}
      contextAction="login"
      nextPath={next}
      notice={notice}
    >
      <LoginForm next={next} />
      {isGoogleAuthEnabled() ? <GoogleAuthButton next={next} /> : null}

      <p className="mt-6 text-center text-[12px] text-[#8E8E99]">
        {t("authPrivate")}
      </p>
    </AuthPageShell>
  );
}
