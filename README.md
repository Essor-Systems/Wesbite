# Essor Systems

French agency website for transport and logistics companies. It runs on Cloudflare Workers and stores contact messages and its A/B test log in Cloudflare D1.

- **UI:** [SolidJS 2](https://github.com/solidjs/solid) rendered by [TanStack Start](https://tanstack.com/start) (Router, server functions, middleware), with [TanStack Query](https://tanstack.com/query) for the admin dashboard.
- **Styling:** [StyleX](https://stylexjs.com), icons from [Lucide](https://lucide.dev).
- **Server:** [Effect](https://effect.website) v4 services and layers. Errors are typed, time comes from Effect's `Clock`.
- **Database:** [Drizzle ORM](https://orm.drizzle.team) 1.0 with its Effect driver for D1. The schema is in `src/server/db/schema.ts`.
- **Tooling:** Bun, Vite 8, TypeScript, Oxlint and Oxfmt.

> Solid 2, TanStack Start for Solid 2 and Drizzle 1.0 are release candidates. `@tanstack/solid-start` and `@tanstack/solid-router` are pinned to `2.0.0-rc.10`, because `rc.11` imports a `request-scope` module that its own pinned `@tanstack/start-server-core` does not contain yet. Move the pin once a fixed release is out.
>
> `patches/` holds a one-line fix to `@solidjs/vite-plugin` 3.0.1: under `vite dev`, requests shared a pending asset lookup, which the Workers runtime cannot settle once the first request has ended, so pages logged `LAZY_ASSET_UNMAPPED`. When upgrading the plugin, drop the patch if the release no longer needs it.

## Run locally

```sh
bun install
bun run db:migrate
bun run dev
```

`bun run db:migrate` creates the tables in a local D1 database under `.wrangler/`. No Cloudflare account is needed for local development. Open the local URL printed by Vite.

## Local settings

Copy `.env.example` to `.dev.vars` for local development. The site needs no secrets.

- `ADMIN_LOCAL_ACCESS=true` opens `/admin` locally without Cloudflare Access. It only works under `vite dev`; production builds drop it. `bun run dev` listens on every network interface, so anyone on your network can open the dashboard while it is on.

`vite preview` runs the built Worker from `dist/server/wrangler.json`, so it reads `dist/server/.dev.vars`, which the build copies from `.dev.vars`. The bypass is off there.

## How it is organised

```
src/
  routes/        File-based routes: /, /confidentialite, /admin/*, /api/events, /api/contact
  components/    Solid components (Site frame, ContactForm, landing pages, admin header)
  functions/     Server functions (createServerFn): thin transport over the Effect services
  server/        Server-only code: Effect services, Drizzle schema, runtime layer, scheduled jobs
  shared/        Plain code that runs on both sides: schemas, statistics, formatting, constants
  queries/       TanStack Query options for the admin dashboard
  styles/        StyleX modules
  start.ts       Global request middleware: CSRF check, admin response headers
  worker.ts      The Worker entry: TanStack's handler plus the cron trigger
```

Server code is built from Effect services, each with a `layer`: `Database` (Drizzle on D1), `Analytics`, `Messages`, `Erasures`, `AdminAccess` (Cloudflare Access), `Mailer` (the optional email binding) and `Background` (`waitUntil`). `src/server/runtime.server.ts` composes the layers once per isolate. Server functions call `runServer(program)`.

### Database and migrations

Wrangler applies the SQL files in `migrations/`. The first three were written by hand and are already applied in production; the Drizzle schema matches them exactly, and `drizzle/00000000000000_baseline` records that state.

To change the schema, edit `src/server/db/schema.ts`, then:

```sh
bun run db:generate        # diffs the schema, writes drizzle/<timestamp>_<name>/ and migrations/NNNN_<name>.sql
bun run db:migrate         # applies it to the local database
```

`bun run db:check` fails if the schema and the migrations differ. Name a migration with `bun run db:generate -- --name add_something`.

## The A/B test

The homepage serves one of four versions:

- **A, `video`:** the full-screen video hero with the About section and contact form.
- **B, `offer`:** the conversion-focused page with headline, proof image, form, and three objections.
- **C, `calculator`:** visitors estimate the hours their team loses each year, and can carry the estimate into their message.
- **D, `roadmap`:** the project told as a delivery route, with a truck that follows the scroll and the form as the destination.

The `startVisit` server function assigns new visitors to a version at random and remembers it in the `essor_variant` cookie for 13 months. Add `?variant=` with `video`, `offer`, `calculator` or `roadmap` to preview a version; this also switches that browser to it. Each load of the page starts a new measured visit.

The browser reports page views, link clicks, scroll depth, active time, form starts, and filled field names to `/api/events` (`src/lib/tracker.ts`). It never sends what visitors type. The server records each contact form outcome. Events are kept 25 months, the CNIL limit for audience measurement.

## Contact messages

The contact form stores each message in the `contact_messages` table before it confirms anything to the visitor, so a request is never lost to an email failure. A resubmitted form keeps its submission ID and is stored once. `/admin/messages` lists the messages, newest first, with reply and call links, and refreshes every 30 seconds.

With JavaScript, the form posts through the `sendContact` server function and updates in place, keeping what the visitor typed when something needs fixing. Without JavaScript, it posts to `/api/contact`, which redirects back to the page with the outcome in the address. Both run the same code (`src/server/contact.server.ts`).

After a message is stored, the Worker emails a notification to `contact@essorsystems.com` through a Cloudflare [`send_email` binding](https://developers.cloudflare.com/email-service/configuration/send-bindings/) named `CONTACT_EMAIL`, with the visitor as reply-to. The visitor does not wait for it. A failed notification is retried by the scheduled job, up to 8 attempts within 3 days, and its status is shown next to the message.

The binding is not enabled yet: Cloudflare only sends from a domain onboarded to Email Sending, which requires the Workers Paid plan (5 USD per month). The free alternative, Email Routing, would move essorsystems.com's incoming mail away from Google Workspace. Until then, check `/admin/messages`; it says when notifications are off. To enable them:

1. Upgrade the account to Workers Paid.
2. In the dashboard, under **Compute > Email Service > Email Sending**, onboard `essorsystems.com`. This adds records under `cf-bounce.essorsystems.com` and leaves the Google Workspace MX records alone.
3. Uncomment the `send_email` line in `wrangler.jsonc` and push to `main`. The sender is `CONTACT_FROM_EMAIL`.

Messages are deleted 3 years after they were sent, the CNIL guideline for prospects.

## Scheduled job

`src/worker.ts` wraps TanStack Start's request handler and adds a cron trigger that runs every 15 minutes (`scheduledJobs` in `src/server/jobs.server.ts`). It retries contact notifications, then deletes messages and events past their retention periods. Every task runs even if another fails. To run it locally, serve the build with `bunx wrangler dev -c dist/server/wrangler.json --persist-to .wrangler/state` and open `/cdn-cgi/handler/scheduled`.

## The admin dashboard

`/admin` has three pages: the A/B results, the contact messages, and personal data erasure. The results page ranks the versions by successful form submissions per visit and by average active time per visit. It shows whether the leading version's submission rate is significantly higher than every other version's (two-proportion z-tests with a Bonferroni correction), event counts per version, and the latest 100 events. It refreshes every minute.

Two kinds of accounts can open it: `@essorsystems.com` addresses, and members of the Essor Systems Cloudflare account, whatever their address. [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/applications/configure-apps/self-hosted-public-app/) handles sign-in, so the site stores no passwords. The sign-in page offers two methods: a one-time code that Access emails to an `@essorsystems.com` address, or **Cloudflare**, which signs in with a Cloudflare account and only accepts members of this account.

Access is checked twice. Cloudflare Access stops unauthenticated visitors before they reach the Worker. The Worker then verifies the `Cf-Access-Jwt-Assertion` token itself: in the `/admin` route guard, and again in a middleware attached to every admin server function, so the data stays protected even if a route changes. It checks the signature against the team's public keys, the issuer, the application audience, the expiry, and then the account. An `@essorsystems.com` address passes. Any other address passes only if Access reports that it signed in with the Cloudflare account members login (`CF_ACCESS_MEMBER_IDP`), which the Worker asks Access's `get-identity` endpoint once per token. This keeps the dashboard closed if Access is misconfigured or the Worker is reached another way, such as its `workers.dev` URL.

`src/start.ts` adds two global checks. Anything that changes data (server functions, `/api/contact`, `/api/events`) must come from this site: it uses TanStack Start's CSRF middleware, which reads `Sec-Fetch-Site`, `Origin` and `Referer`. Admin pages answer only `GET` and `HEAD`, and are never cached, indexed or framed.

### Erasure requests (RGPD)

When someone asks for their data to be deleted, open `/admin/donnees` (or **Effacer les données de cette personne** under a message, or a visit ID in the event log) and search by email address, phone number, or a message, visit, or browser ID. The page lists what will be deleted before anything is: the person's contact messages, and every measurement event from the visits and browsers linked to them. Deleting needs a confirmation. Each erasure is recorded in the `erasures` table with its date, the admin who ran it, and the counts, but nothing about the person, as proof that the request was handled. After an erasure, delete the person's emails from the contact@essorsystems.com mailbox and confirm to them within a month. D1's Time Travel backups expire on their own within 30 days.

### Cloudflare Access

The Access application **Essor Systems admin** protects `essorsystems.com/admin` for the team `malix-labs.cloudflareaccess.com`. Its policy **Essor Systems staff** allows addresses ending in `@essorsystems.com` and members of the Cloudflare account. Its login methods are the one-time PIN and **Cloudflare account members**. `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, and `CF_ACCESS_MEMBER_IDP` in `wrangler.jsonc` must match the team domain, the application's Audience (AUD) tag, and the ID of the Cloudflare account members login method.

To add Google Workspace sign-in later, create an OAuth client from an `@essorsystems.com` account in the Google Cloud console, add it under Zero Trust **Integrations > Identity providers**, and allow it in the application's login methods.

Sign out with the button on the dashboard, which opens `/cdn-cgi/access/logout`. A request that reaches `/admin` without a valid Access token, such as on `localhost` or before Access is set up, is redirected to `/admin/login`. That page reads no data: it links to the sign-in on the public domain and explains what is missing. Its "Changer de compte" link, which opens the Access logout, appears only on requests that came through Access.

## Environments

Only two environments are deployed. Every other branch is tried on localhost with `bun run dev`.

|               | Production                  | Preview                                  |
| ------------- | --------------------------- | ---------------------------------------- |
| Worker        | `wesbite`                   | `wesbite-preview`                        |
| Deployed from | `main`                      | `preview`                                |
| Database      | `essor-analytics`           | `essor-analytics-preview` (no real data) |
| Migrations    | `bun run db:migrate:remote` | `bun run db:migrate:preview`             |
| Deploy        | `bun run deploy`            | `bun run deploy:preview`                 |

The preview Worker is the `env.preview` block of `wrangler.jsonc`: it does not inherit vars, bindings or triggers, so each is repeated there, and `CLOUDFLARE_ENV=preview` makes `vite build` use it.

GitHub Actions (`.github/workflows/ci.yml`) is the only pipeline that deploys. Every pull request and every push to `main` or `preview` runs the format, lint, type, schema and build checks, plus a dry-run deploy of both Workers. A push to `main` or `preview` that passes them then applies new migrations to that environment's database, deploys its Worker, and checks that the site answers. It uses the repository secret `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit, D1: Edit, Account Settings: Read, Essor Systems only).

The site is in stealth: a Cloudflare Access application (`wesbite - Cloudflare Workers`) puts the whole production Worker behind a login. The deploy check therefore expects `/` to redirect to Access. When the site goes public, remove that application's Worker destination and set `SITE_IS_PUBLIC` to `true` in the workflow, so the check expects a 200 again.

Cloudflare Workers Builds is not used. Neither Worker should have a Git connection in Cloudflare, which would deploy without the checks or the migrations.

- **Checks gate the deploy, not the merge.** GitHub's free plan has no branch protection for private repositories, so a failing pull request can still be merged. It is then not deployed.
- **Migrations run while the old code is still live**, and stay applied if the deploy fails. Each one must work with the code already deployed: add first, and remove in a later release.
- **To roll back**, revert the commit and push. `bunx wrangler rollback` is faster but restores only the code, not the database, and the next push replaces it.

To try a change on Cloudflare before it reaches production, fast-forward `preview` to the branch (`git push origin my-branch:preview --force-with-lease`), wait for its GitHub Actions run, then open a pull request to `main` as usual. The preview database never holds real data: do not copy production data into it.

## Deploy to Cloudflare

Pushing to `main` or `preview` deploys. To deploy by hand, for example when GitHub Actions is down, use an account with access to Essor Systems:

```sh
bunx wrangler login
bun run db:migrate:remote   # or db:migrate:preview
bun run deploy              # or deploy:preview
```

Apply new migrations to a database before the code that uses them reaches its Worker. `vite build` writes the deployable Worker to `dist/server` and a redirect in `.wrangler/deploy/config.json`, so `wrangler deploy` needs no flags, but it deploys whichever environment was built last. If you change the public domain, update `SITE_ORIGIN` and `TRUSTED_ORIGINS` in `src/shared/site.ts`.

After changing `wrangler.jsonc`, run `bun run cf-typegen` to refresh `src/worker-configuration.d.ts`.

## Check the implementation

```sh
bun run fmt:check
bun run lint
bun run check       # tsc --noEmit
bun run db:check
bun run build
```

Once the email binding is enabled, local development simulates it instead of sending live email.

`bun install` enables the pre-commit hook in `.githooks/pre-commit`. Before each commit, it formats staged files with Oxfmt, then runs Oxlint on staged JavaScript and TypeScript files. Run `bun run fmt` to format the project or `bun run lint:fix` to apply safe lint fixes.

The site uses Arial with a system sans-serif fallback. StyleX compiles through Vite: `vite dev` serves its CSS from `/virtual:stylex.css`, and builds emit it as the stylesheet generated from `src/styles/global.css`.
