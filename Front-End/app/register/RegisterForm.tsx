'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import { Mail } from 'lucide-react'
import { register } from '../login/actions'
import { PasswordField } from '@/components/auth/password-field'
import { GoogleAuthButton } from '@/components/auth/google-auth-button'
import { StatusNotice } from '@/components/ui/status-notice'
import { useAuthFormValidation } from '@/components/auth/use-auth-form-validation'
import { authPageHref } from '@/lib/auth/redirect'
import {
  type AuthFieldErrors,
  type AuthFieldValues,
  validateEmail,
  validatePassword,
  validatePasswordConfirmation,
} from '@/lib/auth/validation'
import { useLocale } from '@/lib/i18n/locale-provider'
import { localizeAuthError } from '@/lib/i18n/auth-errors'

function validateRegistration(values: AuthFieldValues): AuthFieldErrors {
  const email = validateEmail(values.email)
  const password = validatePassword(values.password)
  const passwordConfirmation = validatePasswordConfirmation(values.password, values.passwordConfirmation)
  return {
    ...(email ? { email } : {}),
    ...(password ? { password } : {}),
    ...(passwordConfirmation ? { passwordConfirmation } : {}),
  }
}

export function RegisterForm({ next = '/', googleEnabled = false }: { next?: string; googleEnabled?: boolean }) {
  const { locale, t } = useLocale()
  const [state, formAction, pending] = useActionState(register, null)
  const [editingEmail, setEditingEmail] = useState<string | null>(null)

  const validation = useAuthFormValidation(state?.fieldErrors, validateRegistration)
  const emailError = localizeAuthError(validation.errorFor('email'), locale)
  const passwordError = localizeAuthError(validation.errorFor('password'), locale)
  const confirmationError = localizeAuthError(validation.errorFor('passwordConfirmation'), locale)
  const emailProps = validation.fieldProps('email')
  const passwordProps = validation.fieldProps('password')
  const confirmationProps = validation.fieldProps('passwordConfirmation')

  if (state?.reason === 'confirmation_sent' && editingEmail !== state.email) {
    return (
      <StatusNotice
        tone="success"
        title={t("authCheckInbox")}
        icon={<Mail className="size-4" aria-hidden="true" />}
        actions={(
          <>
            <button
              type="button"
              onClick={() => setEditingEmail(state.email ?? '')}
              className="inline-flex min-h-11 items-center font-semibold text-[#C6F432] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F432]"
            >
              {t("authDifferentEmail")}
            </button>
            <Link
              href={authPageHref('/login', next)}
              className="inline-flex min-h-11 items-center font-semibold text-[#FFFFFF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F432]"
            >
              {t("signIn")}
            </Link>
            <Link
              href={authPageHref('/forgot-password', next)}
              className="inline-flex min-h-11 items-center font-semibold text-[#FFFFFF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F432]"
            >
              {t("authReset")}
            </Link>
          </>
        )}
      >
        <span className="font-semibold text-[#FFFFFF]">{state.email}</span>: {t("authConfirmSent")}
      </StatusNotice>
    )
  }

  return (
    <>
    <form action={formAction} noValidate onSubmit={validation.onSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      {state?.error && !emailError && !passwordError && !confirmationError ? (
        <StatusNotice
          tone={state.reason === 'rate_limited' || state.reason === 'email_test_recipient_only' ? 'caution' : 'error'}
          title={state.reason === 'email_test_recipient_only'
            ? t("authTestMode")
            : state.reason === 'rate_limited'
              ? t("authRecentRequest")
              : t("authCreateUnavailable")}
        >
          {state.error}
        </StatusNotice>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-[12px] font-semibold text-[#B8B8C2]">{t("authEmail")}</label>
        <input
          id="email"
          name="email"
          type="email"
          defaultValue={state?.email || ''}
          required
          autoComplete="email"
          aria-invalid={Boolean(emailError)}
          aria-describedby={emailError ? "email-error" : undefined}
          onBlur={emailProps.onBlur}
          onChange={emailProps.onChange}
          className={`h-[44px] rounded-[10px] bg-[#0B0B0C] px-3 py-2 text-[13px] text-[#FFFFFF] outline-none ring-1 transition-shadow focus:ring-2 focus:ring-[#C6F432] ${emailError ? 'ring-[#FB7185] focus:ring-[#FB7185]' : 'ring-[#242429]'}`}
        />
        {emailError && (
          <p id="email-error" className="text-[13px] leading-5 text-[#FF9C82]">{emailError}</p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <PasswordField
          id="password"
          name="password"
          label={t("authPassword")}
          autoComplete="new-password"
          error={passwordError}
          describedBy="password-requirements"
          onBlur={passwordProps.onBlur}
          onChange={passwordProps.onChange}
        />
        <p id="password-requirements" className="text-[13px] leading-5 text-[#8E8E99]">{t("authPasswordHint")}</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <PasswordField
          id="passwordConfirmation"
          name="passwordConfirmation"
          label={t("authConfirmPassword")}
          autoComplete="new-password"
          error={confirmationError}
          onBlur={confirmationProps.onBlur}
          onChange={confirmationProps.onChange}
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="mt-2 h-[44px] w-full rounded-[10px] bg-[#C6F432] px-3 py-2 text-[13px] font-semibold text-[#0B0B0C] transition-colors hover:bg-[#D4F759] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#121214] disabled:opacity-50"
      >
        {pending ? t("authCreating") : t("authCreate")}
      </button>
    </form>
    {googleEnabled ? <GoogleAuthButton next={next} /> : null}
    </>
  )
}
