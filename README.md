# Essor Systems

French agency website for transport and logistics companies, built with Bun, TypeScript, Astro, Vite, StyleX, and Effect.

## Run locally

```sh
bun install
bun run dev
```

Open the local URL printed by Astro. The landing page follows your browser's light or dark theme. The contact form is at the bottom of the homepage, at `/#contact`.

## Enable contact emails

1. Verify your sender domain in [Resend](https://resend.com/domains).
2. Copy `.env.example` to `.env`.
3. Set `RESEND_API_KEY` to your Resend API key.
4. Set `CONTACT_FROM_EMAIL` to an address on your verified domain, such as `Essor Systems <website@essorsystems.com>`.
5. Restart the server and submit the contact form.
6. Check the Resend delivery status and the inbox at `contact@essorsystems.com`.

The recipient is fixed on the server. The visitor's address becomes the reply-to address. Both configuration values stay on the server. If configuration is missing or delivery cannot be confirmed, the form displays an error and preserves the visitor's entries.

## Check the implementation

```sh
bun run fmt:check
bun run lint
bun test
bun run check
bun run build
```

`bun install` enables the pre-commit hook in `.githooks/pre-commit`. Before each commit, it formats staged files with Oxfmt, then runs Oxlint on staged JavaScript, TypeScript, and Astro files. Formatting changes are staged automatically, while unstaged changes are preserved. Run `bun run fmt` to format the project or `bun run lint:fix` to apply safe lint fixes.

Oxfmt formats Astro templates and scripts. Oxlint checks scripts in Astro files, so keep running `bun run check` for Astro template and type diagnostics.

The contact tests simulate the external email provider. They verify validation, origin checks, body limits, the honeypot, retries, and delivery failures. They do not send live email.

## Run the production build

```sh
bun run build
HOST=0.0.0.0 PORT=4321 bun run start
```

Deploy the complete `dist` directory with the package dependencies and Bun available. Set the email configuration in the host's environment. The homepage needs a server process for the contact form. Uploading only `dist/client` does not provide the homepage or form delivery.

The privacy page and 404 page are generated as static HTML. The homepage renders on the server, with an About section below the video at `/#about`. Its contact form works without browser JavaScript. StyleX compiles through Astro's Vite pipeline. The site uses Arial with a system sans-serif fallback.

For HTTPS, use a reverse proxy that preserves the original `Host` header. The contact handler accepts the configured public origin, `https://essorsystems.com`, and the server's own origin. If you change the public domain, update `site` and `security.allowedDomains` in `astro.config.ts` before rebuilding.
