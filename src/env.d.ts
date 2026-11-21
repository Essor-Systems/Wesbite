declare module 'cloudflare:workers' {
  export const env: { readonly DB: import('@cloudflare/workers-types').D1Database };
}

declare namespace App {
  interface Locals {
    variant?: import('./lib/experiment').Variant;
    visitorId?: string | undefined;
    admin?: import('./lib/admin-session').AdminIdentity;
  }
}
