// Cloudflare (OpenNext) build settings. Every page is dynamic, so prerendered files are read
// straight from the static assets — no R2 / KV cache to set up.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});
