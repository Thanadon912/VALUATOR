import { translate, type Locale } from "./messages";

const validationErrors = {
  "Enter a valid email address.": "authEmailInvalid",
  "Use at least 8 characters.": "authPasswordHint",
  "Confirm your password.": "authConfirmRequired",
  "Passwords do not match.": "authPasswordsMismatch",
} as const;

export function localizeAuthError(error: string | undefined, locale: Locale): string | undefined {
  if (!error) return error;
  const key = validationErrors[error as keyof typeof validationErrors];
  return key ? translate(locale, key) : error;
}
