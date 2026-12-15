# Sushi Wok Nahariya

React / MUI menu with a persistent cart and WhatsApp checkout.

```sh
npm install
npm run dev
npm test
npm run build
npm start
```

`npm run dev` serves both the UI and `/api/orders` through Vite. `npm run build`
creates `dist/` and `dist-server/`; `npm start` (also `npm run preview`) serves both
from one Node 20.19+ process on port 4173. Set `PORT` / `HOST` as needed.

**Deployment (Cloudflare Pages):** `/api/*` runs as a Pages Function
(`functions/api/`). All persistent state — admin changes, the sequential order
counter, admin sessions and login rate limits — lives in one Durable Object in
the separate `sushiwok-state` Worker (`worker/`), bound to the Pages project as
`STATE`. **Set up the Worker, its secrets and the binding before deploying the
site** — see [worker/README.md](worker/README.md). Without the binding the API
refuses orders rather than issue numbers that are not persisted.

The Node server (`npm start`) and `npm run dev` use the same API with a JSON
file instead (`STATE_FILE`, default `.data/sushiwok-state.json`, atomic writes).
Opening hours are always evaluated in `Asia/Jerusalem`.

The API rebuilds every item from catalog identifiers (with admin changes
applied), validates choices, quantities, opening hours, pause, delivery/pickup
availability and the order minimum, and calculates prices and totals. It rejects
a subtotal that differs from the amount the customer reviewed. Each accepted
order gets the next sequential number ("001", "002" … "1000"); a retry of the
same request returns the same number without advancing the counter. The UUID is
kept as an internal `orderId`. No orders or customer details are stored — only
a request fingerprint hash for 24 hours to recognise retries. The customer must
still send the WhatsApp message and receive confirmation from the restaurant.

## Admin (`/admin`)

Hebrew, mobile-first management page: opening hours per day, closed days, an
immediate stop/resume for orders, a message for closed hours, per-dish
visibility/price/name/description and option availability, build-your-own
prices and ingredients, address, phone, delivery fee, order minimum, estimated
time, delivery/pickup switches and a site-wide notice. The menu itself stays in
code (`src/data/menu.ts`); only the changes are saved (`src/admin/state.ts`).
Login uses a PBKDF2 hash (`npm run admin:hash-password`), an HttpOnly
SameSite=Strict session cookie (12 hours), and locks an IP out for 15 minutes
after 5 wrong passwords.

## Dish configuration

- `src/data/menu.ts`: existing menu prices and required protein/preparation,
  drink and side choices. Optional `ingredients`, `removableIngredients`, and
  `optionalAddons: { name, price }[]` configure each dish independently.
- `src/dishes/catalog.ts`: combines existing categories and special products.
  Ingredient defaults come only from existing descriptions. No optional paid
  extras have been enabled beyond existing menu choices.
- `src/dishes/configuration.ts`: shared runtime validation, pricing, option
  labels and migration of the previous local cart format. Used in both UI and API.
- `src/components/DishDetailsDialog.tsx` and `RollChoices.tsx`: responsive,
  keyboard-accessible configuration, kitchen notes and cart editing. MUI handles
  focus trapping, Escape and scroll locking. `useDialogReturnFocus` restores
  keyboard focus without scrolling and preserves the exact menu position.

Kitchen notes are limited to 500 characters per dish. Different notes or choices
produce separate cart lines; edits retain the selected line's identity.
Local cart prices are recalculated from the catalog when restored.

## Verification

`npm test` covers pricing, invalid input, migration/persistence, cart edits,
server validation, retries, kitchen notes in WhatsApp, keyboard dismissal/focus,
closed-store browsing, and successful/failed checkout through the UI.

`npm run test:browser` runs Chrome checks on desktop and Pixel-sized screens
against the production build, and exercises both production and Vite APIs. Run
`npm run build` first. Set `CHROME_BIN` if Chrome is not installed at
`/usr/bin/google-chrome`. Browser tests cover images, internal scrolling, fixed
actions, keyboard focus, scroll restoration, closed hours and cart editing/reload.

## Changed files

- [.gitignore](.gitignore)
- [README.md](README.md)
- [e2e/dish-details.e2e.ts](e2e/dish-details.e2e.ts)
- [package-lock.json](package-lock.json)
- [package.json](package.json)
- [playwright.config.ts](playwright.config.ts)
- [server/handler.ts](server/handler.ts)
- [server/index.mjs](server/index.mjs)
- [server/orders.test.ts](server/orders.test.ts)
- [server/orders.ts](server/orders.ts)
- [src/App.tsx](src/App.tsx)
- [src/cart/CartContext.tsx](src/cart/CartContext.tsx)
- [src/cart/state.ts](src/cart/state.ts)
- [src/cart/types.ts](src/cart/types.ts)
- [src/cart/whatsapp.ts](src/cart/whatsapp.ts)
- [src/components/AddToCartButton.tsx](src/components/AddToCartButton.tsx)
- [src/components/BuildYourOwnDialog.tsx](src/components/BuildYourOwnDialog.tsx)
- [src/components/CartDrawer.tsx](src/components/CartDrawer.tsx)
- [src/components/CombosSection.tsx](src/components/CombosSection.tsx)
- [src/components/DishDetailsDialog.test.tsx](src/components/DishDetailsDialog.test.tsx)
- [src/components/DishDetailsDialog.tsx](src/components/DishDetailsDialog.tsx)
- [src/components/DrinksSection.tsx](src/components/DrinksSection.tsx)
- [src/components/MenuSection.tsx](src/components/MenuSection.tsx)
- [src/components/PartyTraysSection.tsx](src/components/PartyTraysSection.tsx)
- [src/components/Promo.tsx](src/components/Promo.tsx)
- [src/components/PromoBundleDialog.tsx](src/components/PromoBundleDialog.tsx)
- [src/components/RollChoices.tsx](src/components/RollChoices.tsx)
- [src/components/SushiBoxPickerDialog.tsx](src/components/SushiBoxPickerDialog.tsx)
- [src/components/SushiBoxSection.tsx](src/components/SushiBoxSection.tsx)
- [src/data/menu.ts](src/data/menu.ts)
- [src/dishes/DishDetailsContext.tsx](src/dishes/DishDetailsContext.tsx)
- [src/dishes/catalog.ts](src/dishes/catalog.ts)
- [src/dishes/configuration.test.ts](src/dishes/configuration.test.ts)
- [src/dishes/configuration.ts](src/dishes/configuration.ts)
- [src/dishes/types.ts](src/dishes/types.ts)
- [src/hooks/useDialogReturnFocus.ts](src/hooks/useDialogReturnFocus.ts)
- [vite.config.ts](vite.config.ts)

## Languages and search

The public site is available at `/` (Hebrew), `/en/` (English), and `/ru/` (Russian).
The build generates the translated public pages and `dist/sitemap.xml`. Canonical
URLs, language alternates and social previews come from `src/i18n/seo.ts`. The
restaurant's domain is set in `src/data/business.ts`.

Menu translations use the Hebrew source text as a lookup key in `src/i18n/en.json`
and `src/i18n/ru.json`. Add entries for new menu text or custom notices if they need
translation. Unmatched admin text appears as entered. The interactive menu still
loads admin prices, availability and hours when opened, and WhatsApp order details
use the restaurant's Hebrew menu values.
