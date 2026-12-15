# Essor Systems

Website for Essor Systems — automated financial reconciliation across Stripe, SAP, Chronopost, 3PLs, carriers, suppliers, and accounting ledgers. Runs on Cloudflare Workers with static edge assets and a Resend-backed contact API.

- **UI:** [SolidJS 2](https://github.com/solidjs/solid) with [`@ui-sdk/solid`](https://github.com/ui-sdk/ui-sdk) primitives and [Tailwind CSS v4](https://tailwindcss.com), plus Lucide icons (`@lucide/solid`).
- **3D Scene:** [React Three Fiber](https://r3f.docs.pmnd.rs) + Three.js (`src/scene/`) for the responsive background constellation and falling `€` animation.
- **Backend:** Cloudflare Worker (`src/worker.ts`) with [Effect](https://effect.website) v4 services delivering audit requests through [Resend](https://resend.com).
- **IaC:** [Alchemy](https://alchemy.run) stacks in `alchemy.run.ts` (site Worker) and `infra/platform.ts` (DNS, redirects, zone settings, GitHub deploy token).
- **Tooling:** Bun, Vite 8, TypeScript, Oxlint, and Oxfmt.

## Run locally

```sh
bun install
cp .env.example .dev.vars
bun run dev
```

Open the local URL printed by Vite. To test live email delivery locally, set `RESEND_API_KEY` in `.dev.vars`. Without it, `POST /api/contact` validates submissions and returns HTTP `503` cleanly without crashing.

## How it is organised

```
reconciliation/
  index.html       Reconciliation offer entry mounting both the 3D scene and Solid UI (`/reconciliation`)
src/
  main.tsx         SolidJS entry
  index.css        Tailwind v4 entry, theme tokens, and liquid glass styles
  ui/              SolidJS UI components (Navbar, LiveLeakTicker, VaultRecoveryAndDemo, LiquidGlass)
  scene/           React Three Fiber 3D background (entry, LeakageScene, BrandNodes, TrackingLines, LostCoins)
  engine/          Leakage estimator, liquid glass refraction, and theme/scroll stores
  shared/          Shared Effect v4 schemas and constants used by both client and Worker
  server/          Worker-only Effect services (ResendMailer, contact submission, HTTP guards)
  worker.ts        Cloudflare Worker entry redirecting `/` -> `/reconciliation` and serving `/api/contact`
infra/
  constants.ts     Cloudflare account, zone, and domain identifiers
  dns-records.ts   DNS records for essorsystems.com
  platform.ts      Alchemy platform stack (DNS, redirects, zone settings, GitHub deploy token)
alchemy.run.ts     Alchemy app stack deploying the Vite Worker
wrangler.jsonc     Wrangler configuration for production (`wesbite`) and preview (`wesbite-preview`)
```

## Contact form & Resend

The audit request form in `src/ui/VaultRecoveryAndDemo.tsx` submits JSON to `POST /api/contact` with:

- `fullName`, `workEmail`, `phoneCountry`, `phone`, `company`, `monthlyOrders`, `stack`, `notes`
- `submissionId` (UUID v4, used to construct Resend's `Idempotency-Key` header)
- `website` (hidden honeypot field)
- Optional estimator context (`estimatedAnnualLeakageUsd`, `estimatedMonthlyOrders`, `estimatedAvgOrderValue`)

`src/worker.ts` enforces same-origin checks (`Sec-Fetch-Site`, `Origin`, `Referer`), enforces a 24 KB body limit, validates the payload against `ContactRequestSchema` (`src/shared/contact.ts`), and delivers the email via Resend (`POST https://api.resend.com/emails`) to `contact@essorsystems.com` with `reply_to` set to `workEmail` and `from` set to `CONTACT_FROM_EMAIL`.

Ensure the sender domain (`essorsystems.com`) is verified in Resend and set `RESEND_API_KEY` on both Workers:

```sh
bunx wrangler secret put RESEND_API_KEY
bunx wrangler secret put RESEND_API_KEY --env preview
```

## Infrastructure as Code (Alchemy)

- **Site stack (`alchemy.run.ts`):** deploys the Vite Worker with SPA assets and `RESEND_API_KEY` secret binding.
  ```sh
  bun run site:plan
  bun run site:deploy
  ```
- **Platform stack (`infra/platform.ts`):** manages DNS records, `booking.` and `www.` redirects, zone TLS settings, and the GitHub Actions `CLOUDFLARE_API_TOKEN` secret.
  ```sh
  bun run infra:plan
  bun run infra:deploy
  ```

## Environments & CI

|               | Production       | Preview                  |
| ------------- | ---------------- | ------------------------ |
| Worker        | `wesbite`        | `wesbite-preview`        |
| Deployed from | `main`           | `preview`                |
| Deploy        | `bun run deploy` | `bun run deploy:preview` |

GitHub Actions (`.github/workflows/ci.yml`) runs formatting, linting, type checks, production/preview builds, and Wrangler dry-run deploys on every PR and push, then deploys pushes on `main` and `preview`.

After changing `wrangler.jsonc`, refresh generated Worker types with:

```sh
bun run cf-typegen
```

## Checks

```sh
bun run fmt:check
bun run lint
bun run check
bun run build
bunx wrangler deploy --dry-run
```
