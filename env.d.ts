import type { AnyD1Database } from "drizzle-orm/d1";

// Worker bindings from wrangler.jsonc. Kept by hand: `wrangler types` output swaps the DOM fetch types app-wide.
declare global {
  interface CloudflareEnv {
    DB: AnyD1Database;
    AUTH_ISSUER: string;
    AUTH_JWKS_URL: string;
    /** Secret (wrangler secret put GAME_SECRET): long random key that signs the game's QR codes and the admin session. */
    GAME_SECRET?: string;
    /** Secret (wrangler secret put ADMIN_CODE): the code that opens /admin. */
    ADMIN_CODE?: string;
    /** Rate limit on admin sign-in tries (wrangler.jsonc ratelimits). */
    ADMIN_LOGIN_LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  }
}

export {};
