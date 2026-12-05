'use client'

import { useActionState } from 'react'
import Link from 'next/link'

import { updatePassword } from '@/app/login/actions'
import { PasswordField } from '@/components/auth/password-field'
import { StatusNotice } from '@/components/ui/status-notice'
import { useAuthFormValidation } from '@/components/auth/use-auth-form-validation'
import { authPageHref } from '@/lib/auth/redirect'
import {
  type AuthFieldErrors,
  type AuthFieldValues,
  validatePassword,
  validatePasswordConfirmation,
} from '@/lib/auth/validation'
import { useLocale } from '@/lib/i18n/locale-provider'
import { localizeAuthError } from '@/lib/i18n/auth-errors'

function validateNewPassword(values: AuthFieldValues): AuthFieldErrors {
  const password = validatePassword(values.password)
  const passwordConfirmation = validatePasswordConfirmation(values.password, values.passwordConfirmation)
  return {
    ...(password ? { password } : {}),
    ...(passwordConfirmation ? { passwordConfirmation } : {}),
  }
}

export function UpdatePasswordForm({ next = '/' }: { next?: string }) {
  const { locale, t } = useLocale()
  const [state, formAction, pending] = useActionState(updatePassword, null)

  const validation = useAuthFormValidation(state?.fieldErrors, validateNewPassword)
  const passwordError = localizeAuthError(validation.errorFor('password'), locale)
  const confirmationError = localizeAuthError(validation.errorFor('passwordConfirmation'), locale)
  const passwordProps = validation.fieldProps('password')
  const confirmationProps = validation.fieldProps('passwordConfirmation')

  return (
    <form action={formAction} noValidate onSubmit={validation.onSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      {state?.error && !passwordError && !confirmationError ? (
        <StatusNotice
          tone="error"
          title={state.reason === 'password_update_failed' ? t("authResetSession") : t("authUpdateUnavailable")}
          actions={state.reason === 'password_update_failed' ? (
            <Link
              href={authPageHref('/forgot-password', next)}
              className="inline-flex min-h-11 items-center font-semibold text-[#C6F432] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F432]"
            >
              {t("authRequestNew")}
            </Link>
          ) : undefined}
        >
          {state.error}
        </StatusNotice>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <PasswordField
          id="new-password"
          name="password"
          label={t("authNewPassword")}
          autoComplete="new-password"
          error={passwordError}
          describedBy="new-password-requirements"
          onBlur={passwordProps.onBlur}
          onChange={passwordProps.onChange}
        />
        <p id="new-password-requirements" className="text-[13px] leading-5 text-[#8E8E99]">{t("authPasswordHint")}</p>
      </div>

      <PasswordField
        id="password-confirmation"
        name="passwordConfirmation"
        label={t("authConfirmNew")}
        autoComplete="new-password"
        error={confirmationError}
        onBlur={confirmationProps.onBlur}
        onChange={confirmationProps.onChange}
      />

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="mt-2 h-[44px] w-full rounded-[10px] bg-[#C6F432] px-3 py-2 text-[13px] font-semibold text-[#0B0B0C] transition-colors hover:bg-[#D4F759] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#121214] disabled:opacity-50"
      >
        {pending ? t("authUpdating") : t("authUpdate")}
      </button>
    </form>
  )
}
