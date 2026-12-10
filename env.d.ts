import type { AnyD1Database } from "drizzle-orm/d1";

// Worker bindings from wrangler.jsonc. Kept by hand: `wrangler types` output swaps the DOM fetch types app-wide.
declare global {
  interface CloudflareEnv {
    DB: AnyD1Database;
    AUTH_ISSUER: string;
    AUTH_JWKS_URL: string;
  }
}

export {};
