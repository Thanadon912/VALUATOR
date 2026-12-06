'use client';

import { useTransition } from 'react';
import { LoaderCircle, LogOut } from 'lucide-react';
import { logout } from '@/app/login/actions';
import { usePathname } from 'next/navigation';
import { useLocale } from '@/lib/i18n/locale-provider';
import { translate } from '@/lib/i18n/messages';

export function LogoutButton() {
  const { locale } = useLocale();
  const pathname = usePathname();
  const t = (key: 'logOut' | 'loggingOut') => translate(pathname === '/' ? 'en' : locale, key);
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      onClick={() => startTransition(() => logout())}
      disabled={isPending}
      aria-busy={isPending}
      title={isPending ? t('loggingOut') : t('logOut')}
      className="workspace-account-action disabled:cursor-wait disabled:opacity-60"
    >
      {isPending ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <LogOut className="size-4" aria-hidden="true" />
      )}
      <span className="workspace-account-action__label">
        {isPending ? t('loggingOut') : t('logOut')}
      </span>
    </button>
  );
}
