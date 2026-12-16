/** npm run venue:setup — see db/venue-setup.ts. Needs DATABASE_URL (a live, migrated database). */
import { setupVenue } from "../db/venue-setup";
import * as schema from "../db/schema";
import type { DB } from "../db/client";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("venue:setup needs DATABASE_URL.");
  process.exit(1);
}
const { default: postgres } = await import("postgres");
const { drizzle } = await import("drizzle-orm/postgres-js");
const client = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
try {
  const r = await setupVenue(drizzle(client, { schema }) as unknown as DB);
  console.log(r ? `Venue set up: ${JSON.stringify(r)}. Review prices, hours and business details in the admin.` : "Venue already set up; nothing changed.");
} finally {
  await client.end();
}
