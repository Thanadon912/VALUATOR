# Interface languages

The stock workspace supports English (`en`) and Thai (`th`). The landing page keeps its English editorial copy. Provider names, ticker symbols, article text, methodology identifiers, formula abbreviations, API fields, and source metadata remain as received.

- `messages.ts` is the typed catalogue for interface text. Add the same key to every locale when adding a new sentence. Keep full sentences together so each language can use natural word order.
- For sentences with changing values, use `{name}` placeholders and `formatMessage(locale, key, values)` so each language can place values in a natural order.
- `locale-provider.tsx` exposes `useLocale()` to client components. The chosen locale is stored in the `valuator-locale` cookie so server navigation preserves it. The server reads this cookie in `app/layout.tsx` to avoid a language flash on workspace routes. Server pages use `getRequestTranslator()` from `server.ts`.
- Domain interpretation helpers accept a locale argument. Keep number calculations and API status identifiers independent of translated presentation text.
- Add a language by extending the `Locale` catalogue, adding the code to `components/language-switcher.tsx`, and reviewing every context dependent sentence. Do not translate provider content automatically. The switch refreshes server components so account and authentication copy updates immediately.

The English text is the fallback for unconverted interface copy during migration. New interface copy should go into the catalogue rather than a JSX string literal.
