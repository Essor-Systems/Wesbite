# Essor Systems

French agency website for transport and logistics companies, built with Bun, TypeScript, Astro, Vite, StyleX, and Effect. It runs on Cloudflare Workers and stores contact messages and its A/B test log in Cloudflare D1.

## Run locally

```sh
bun install
bun run db:migrate
bun run dev
```

`bun run db:migrate` creates the tables in a local D1 database under `.wrangler/`. No Cloudflare account is needed for local development. Open the local URL printed by Astro.

## Local settings

Copy `.env.example` to `.dev.vars` for local development. The site needs no secrets.

- `ADMIN_LOCAL_ACCESS=true` opens `/admin` locally without Cloudflare Access. It only works under `astro dev`; production builds drop it. `bun run dev` listens on every network interface, so anyone on your network can open the dashboard while it is on.

`astro preview` runs the built Worker from `dist/server/wrangler.json`, so it reads `dist/server/.dev.vars` instead. Copy the file there after building if you preview locally.

## The A/B test

The homepage serves one of two versions:

- **A, `video`:** the full-screen video hero with the About section and contact form.
- **B, `offer`:** the conversion-focused page with headline, proof image, form, and three objections.

The middleware assigns new visitors to a version at random and remembers it in the `essor_variant` cookie for 13 months. Add `?variant=video` or `?variant=offer` to preview a version; this also switches that browser to it.

The browser reports page views, link clicks, scroll depth, active time, form starts, and filled field names to `/api/events`. It never sends what visitors type. The server records each contact form outcome. Events are kept 25 months, the CNIL limit for audience measurement.

## Contact messages

The contact form stores each message in the `contact_messages` table before it confirms anything to the visitor, so a request is never lost to an email failure. A resubmitted form keeps its submission ID and is stored once. `/admin/messages` lists the messages, newest first, with reply and call links.

After a message is stored, the Worker emails a notification to `contact@essorsystems.com` through a Cloudflare [`send_email` binding](https://developers.cloudflare.com/email-service/configuration/send-bindings/) named `CONTACT_EMAIL`, with the visitor as reply-to. The visitor does not wait for it. A failed notification is retried by the scheduled job, up to 8 attempts within 3 days, and its status is shown next to the message.

The binding is not enabled yet: Cloudflare only sends from a domain onboarded to Email Sending, which requires the Workers Paid plan (5 USD per month). The free alternative, Email Routing, would move essorsystems.com's incoming mail away from Google Workspace. Until then, check `/admin/messages`; it says when notifications are off. To enable them:

1. Upgrade the account to Workers Paid.
2. In the dashboard, under **Compute > Email Service > Email Sending**, onboard `essorsystems.com`. This adds records under `cf-bounce.essorsystems.com` and leaves the Google Workspace MX records alone.
3. Uncomment the `send_email` line in `wrangler.jsonc` and push to `main`. The sender is `CONTACT_FROM_EMAIL`.

Messages are deleted 3 years after they were sent, the CNIL guideline for prospects.

## Scheduled job

`src/worker.ts` wraps Astro's request handler and adds a cron trigger that runs every 15 minutes. It retries contact notifications, then deletes messages and events past their retention periods. To run it locally, serve the build with `bunx wrangler dev -c dist/server/wrangler.json --persist-to .wrangler/state` and open `/cdn-cgi/handler/scheduled`.

## The admin dashboard

`/admin` has three pages: the A/B results, the contact messages, and personal data erasure. The results page ranks the versions by successful form submissions per visit and by average active time per visit. It shows whether the difference in submission rate is statistically significant, event counts per version, and the latest 100 events.

Two kinds of accounts can open it: `@essorsystems.com` addresses, and members of the Essor Systems Cloudflare account, whatever their address. [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/applications/configure-apps/self-hosted-public-app/) handles sign-in, so the site stores no passwords. The sign-in page offers two methods: a one-time code that Access emails to an `@essorsystems.com` address, or **Cloudflare**, which signs in with a Cloudflare account and only accepts members of this account.

Access is checked twice. Cloudflare Access stops unauthenticated visitors before they reach the Worker. The Worker then verifies the `Cf-Access-Jwt-Assertion` token on every `/admin` request, in the middleware and again in the page: the signature against the team's public keys, the issuer, the application audience, the expiry, and then the account. An `@essorsystems.com` address passes. Any other address passes only if Access reports that it signed in with the Cloudflare account members login (`CF_ACCESS_MEMBER_IDP`), which the Worker asks Access's `get-identity` endpoint once per token. This keeps the dashboard closed if Access is misconfigured or the Worker is reached another way, such as its `workers.dev` URL. `/admin` accepts only `GET` requests, except the erasure form, which also accepts a `POST` from the site's own origin.

### Erasure requests (RGPD)

When someone asks for their data to be deleted, open `/admin/donnees` (or **Effacer les données de cette personne** under a message, or a visit ID in the event log) and search by email address, phone number, or a message, visit, or browser ID. The page lists what will be deleted before anything is: the person's contact messages, and every measurement event from the visits and browsers linked to them. Deleting needs a confirmation. Each erasure is recorded in the `erasures` table with its date, the admin who ran it, and the counts, but nothing about the person, as proof that the request was handled. After an erasure, delete the person's emails from the contact@essorsystems.com mailbox and confirm to them within a month. D1's Time Travel backups expire on their own within 30 days.

### Cloudflare Access

The Access application **Essor Systems admin** protects `essorsystems.com/admin` for the team `malix-labs.cloudflareaccess.com`. Its policy **Essor Systems staff** allows addresses ending in `@essorsystems.com` and members of the Cloudflare account. Its login methods are the one-time PIN and **Cloudflare account members**. `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, and `CF_ACCESS_MEMBER_IDP` in `wrangler.jsonc` must match the team domain, the application's Audience (AUD) tag, and the ID of the Cloudflare account members login method.

To add Google Workspace sign-in later, create an OAuth client from an `@essorsystems.com` account in the Google Cloud console, add it under Zero Trust **Integrations > Identity providers**, and allow it in the application's login methods.

Sign out with the button on the dashboard, which opens `/cdn-cgi/access/logout`. A request that reaches `/admin` without a valid Access token, such as on `localhost` or before Access is set up, is redirected to `/admin/login`. That page reads no data: it links to the sign-in on the public domain and explains what is missing. Its "Changer de compte" link, which opens the Access logout, appears only on requests that came through Access.

## Deploy to Cloudflare

Cloudflare Workers Builds deploys the `wesbite` Worker automatically on every push to `main`. To deploy by hand from an account with access to Essor Systems:

```sh
bunx wrangler login
bun run db:migrate:remote
bun run deploy
```

Apply new migrations to the production database before merging the code that uses them. If you change the public domain, update `site` and `security.allowedDomains` in `astro.config.ts` before rebuilding.

## Check the implementation

```sh
bun run fmt:check
bun run lint
bun test
bun run check
bun run build
```

The tests run the D1 migrations and queries against in-memory SQLite. They cover the analytics rankings, event validation and caps, contact message storage and notification retries, and the Cloudflare Access token checks. The notification tests use a fake email binding and never send live email. Once the binding is enabled, `bun run dev` simulates it: it writes each email under `.wrangler/tmp/email/` instead of sending it.

`bun install` enables the pre-commit hook in `.githooks/pre-commit`. Before each commit, it formats staged files with Oxfmt, then runs Oxlint on staged JavaScript, TypeScript, and Astro files. Run `bun run fmt` to format the project or `bun run lint:fix` to apply safe lint fixes. Oxlint checks scripts in Astro files, so keep running `bun run check` for Astro template and type diagnostics.

The privacy page and 404 page are generated as static HTML. StyleX compiles through Astro's Vite pipeline. The site uses Arial with a system sans-serif fallback.
