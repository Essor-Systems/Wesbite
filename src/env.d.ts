declare module 'cloudflare:workers' {
  export const env: {
    readonly DB: import('@cloudflare/workers-types').D1Database;
    /** Optional: without it, contact messages are stored but nobody is emailed. */
    readonly CONTACT_EMAIL?: import('@cloudflare/workers-types').SendEmail;
    readonly CONTACT_FROM_EMAIL?: string;
  };
}

declare namespace App {
  interface Locals {
    variant?: import('./lib/experiment').Variant;
    visitorId?: string | undefined;
    admin?: import('./lib/admin-session').AdminIdentity;
  }
}
