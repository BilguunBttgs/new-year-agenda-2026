import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

// Gives `next dev` the Worker bindings (DB, vars) from wrangler.jsonc. The local D1 is empty: create the table there with
// npx wrangler d1 execute pinebaatars-production --local --file db/0000_new_year_resolution.sql
initOpenNextCloudflareForDev();
