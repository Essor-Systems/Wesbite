# Essor Systems

Website for Essor Systems — automated financial reconciliation across Stripe, SAP, Chronopost, 3PLs, carriers, suppliers, and accounting ledgers. Runs on Cloudflare Workers with static edge assets and a Resend-backed contact API.

- **UI:** [SolidJS 2](https://github.com/solidjs/solid) with [`@ui-sdk/solid`](https://github.com/ui-sdk/ui-sdk) primitives and [Tailwind CSS v4](https://tailwindcss.com), plus Lucide icons (`@lucide/solid`).
- **3D Scene:** [React Three Fiber](https://r3f.docs.pmnd.rs) + Three.js (`src/scene/`) for the responsive background constellation and falling `€` animation.
- **Backend:** Cloudflare Worker (`src/worker.ts`) with [Effect](https://effect.website) v4 services delivering audit requests through [Resend](https://resend.com).
- **IaC:** [Alchemy](https://alchemy.run) manages the shared Cloudflare platform. Wrangler owns Worker deployments.
- **Tooling:** Bun, Vite 8, TypeScript, Oxlint, and Oxfmt.

## Run locally

```sh
bun install
cp .env.example .dev.vars
bun run dev
```

Open the local URL printed by Vite. To test live email delivery locally, set `RESEND_API_KEY` in `.dev.vars`. Without it, `POST /api/contact` validates submissions and returns HTTP `503` cleanly without crashing.

## How it is organised

```text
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
	platform.ts      Alchemy platform stack (DNS, redirects, zone settings, identity providers)
	credentials.ts   Separate Alchemy stack for intentional deploy credential provisioning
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

Run `bun run infra:plan` before `bun run infra:deploy`. Both use the shared `essor-platform` stack at stage `prod`. Apply from the merged revision. The first plan should adopt only the existing Resend records for `send`, `rsend`, and `resend._domainkey`. Older revisions omit those records and could remove them after adoption.

Credential provisioning is separate. Review with `bunx alchemy plan --stage prod infra/credentials.ts`. Its first deployment creates an account token and overwrites the GitHub Actions secret `CLOUDFLARE_API_TOKEN`. Use it only for a coordinated credential change.

Wrangler declares `essorsystems.com` as the sole production Worker domain. Production disables `workers.dev` and version preview URLs. The separate preview Worker has no custom domains and keeps its Workers URLs.

### Existing Cloudflare resources outside these stacks

- The assets hostname belongs to the `essor-assets` R2 bucket. R2 manages its DNS record.
- Access protects `essorsystems.com/admin` and the preview Worker. Preserve their policies when importing these applications. Production's homepage is public.
- Both Workers have a separately provisioned Resend secret. The older preview Worker also has a D1 binding and Access variables absent from the current Worker code. Review those bindings before replacing preview.

## Environments & CI

|               | Production       | Preview                  |
| ------------- | ---------------- | ------------------------ |
| Worker        | `wesbite`        | `wesbite-preview`        |
| Deployed from | `main`           | `preview`                |
| Deploy        | `bun run deploy` | `bun run deploy:preview` |

GitHub Actions (`.github/workflows/deploy.yml`) runs the Nix deploy packages, which build with Vite and deploy with Wrangler. The smoke checks verify the public production redirect, reconciliation page, and Access redirects for admin and preview. No Cloudflare Git build trigger is needed.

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
