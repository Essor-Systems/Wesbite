// Bindings that `wrangler types` cannot know about: they are commented out in wrangler.jsonc
// until Cloudflare Email Sending is enabled, so the generated types leave them out.
declare namespace Cloudflare {
  interface Env {
    /** Optional: without it, contact messages are stored but nobody is emailed. */
    CONTACT_EMAIL?: import('~/server/mailer.server').EmailBinding;
  }
}
