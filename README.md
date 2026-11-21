# Essor Systems

French agency website for transport and logistics companies, built with Bun, TypeScript, Astro, Vite, StyleX, and Effect. It runs on Cloudflare Workers and stores its A/B test log in Cloudflare D1.

## Run locally

```sh
bun install
bun run db:migrate
bun run dev
```

`bun run db:migrate` creates the tables in a local D1 database under `.wrangler/`. No Cloudflare account is needed for local development. Open the local URL printed by Astro.

## Configure secrets

Copy `.env.example` to `.dev.vars` for local development and fill in:

- `RESEND_API_KEY` and `CONTACT_FROM_EMAIL` send contact emails through [Resend](https://resend.com/domains). Verify the sender domain first.
- `ADMIN_LOCAL_ACCESS=true` opens `/admin` locally without Cloudflare Access. It only works under `astro dev`; production builds drop it. `bun run dev` listens on every network interface, so anyone on your network can open the dashboard while it is on.

`astro preview` runs the built Worker from `dist/server/wrangler.json`, so it reads `dist/server/.dev.vars` instead. Copy the file there after building if you preview locally.

## The A/B test

The homepage serves one of two versions:

- **A, `video`:** the full-screen video hero with the About section and contact form.
- **B, `offer`:** the conversion-focused page with headline, proof image, form, and three objections.

The middleware assigns new visitors to a version at random and remembers it in the `essor_variant` cookie for 13 months. Add `?variant=video` or `?variant=offer` to preview a version; this also switches that browser to it.

The browser reports page views, link clicks, scroll depth, active time, form starts, and filled field names to `/api/events`. It never sends what visitors type. The server records each contact form outcome. Events are kept 25 months, the CNIL limit for audience measurement, and expired rows are deleted when the dashboard loads.

## The admin dashboard

`/admin` ranks the versions by successful form submissions per visit and by average active time per visit. It shows whether the difference in submission rate is statistically significant, event counts per version, and the latest 100 events.

Only `@essorsystems.com` Google Workspace accounts can open it. [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/applications/configure-apps/self-hosted-public-app/) handles sign-in, so the site stores no passwords; account recovery and two-step verification are Google's.

Access is checked twice. Cloudflare Access stops unauthenticated visitors before they reach the Worker. The Worker then verifies the `Cf-Access-Jwt-Assertion` token on every `/admin` request, in the middleware and again in the page: the signature against the team's public keys, the issuer, the application audience, the expiry, and the `@essorsystems.com` address. This keeps the dashboard closed if Access is misconfigured or the Worker is reached another way, such as its `workers.dev` URL. `/admin` accepts only `GET` requests.

### Set up Cloudflare Access

1. In [Cloudflare One](https://one.dash.cloudflare.com/), note the team domain, `<team>.cloudflareaccess.com`, under **Settings > Team name and domain**.
2. Under **Integrations > Identity providers**, add **Google Workspace** for `essorsystems.com`. It needs an OAuth client from the Google Cloud console; Cloudflare's form shows the redirect URL to register.
3. Under **Access controls > Applications**, add a **self-hosted** application for `essorsystems.com/admin`. Give it one **Allow** policy: _Include_ > _Emails ending in_ > `@essorsystems.com`. Under login methods, keep only Google Workspace.
4. Copy the application's **Audience (AUD) tag**. Set it and the team domain as `CF_ACCESS_AUD` and `CF_ACCESS_TEAM_DOMAIN` in `wrangler.jsonc`, then deploy.

Sign out with the button on the dashboard, which opens `/cdn-cgi/access/logout`. A request that reaches `/admin` without a valid Access token, such as on `localhost` or before Access is set up, is redirected to `/admin/login`. That page reads no data: it links to the Google sign-in on the public domain and explains what is missing.

## Deploy to Cloudflare

```sh
bunx wrangler login
bunx wrangler d1 create essor-analytics   # add the printed database_id to wrangler.jsonc
bun run db:migrate:remote
bunx wrangler secret put RESEND_API_KEY
bunx wrangler secret put CONTACT_FROM_EMAIL
bun run deploy
```

Then attach the `essorsystems.com` domain to the Worker in the Cloudflare dashboard and set up Cloudflare Access as described above. If you change the public domain, update `site` and `security.allowedDomains` in `astro.config.ts` before rebuilding. Run `bun run db:migrate:remote` again whenever a file is added to `migrations/`.

## Check the implementation

```sh
bun run fmt:check
bun run lint
bun test
bun run check
bun run build
```

The tests run the D1 migrations and queries against in-memory SQLite. They cover the analytics rankings, event validation and caps, and the Cloudflare Access token checks. The contact tests simulate the email provider and never send live email.

`bun install` enables the pre-commit hook in `.githooks/pre-commit`. Before each commit, it formats staged files with Oxfmt, then runs Oxlint on staged JavaScript, TypeScript, and Astro files. Run `bun run fmt` to format the project or `bun run lint:fix` to apply safe lint fixes. Oxlint checks scripts in Astro files, so keep running `bun run check` for Astro template and type diagnostics.

The privacy page and 404 page are generated as static HTML. StyleX compiles through Astro's Vite pipeline. The site uses Arial with a system sans-serif fallback.
