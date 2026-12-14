-- Monthly pickleball pass sold online. A pass is 30 ordinary bookings (same court, same hour, one per
-- day) that share a "passId", so the no_overlap constraint protects every day of it. Day 1 carries the
-- whole price and every payment; the other days are worth 0.
ALTER TABLE "Booking"
  ADD COLUMN "passId" text,
  ADD COLUMN "passDay" integer,
  ADD CONSTRAINT "Booking_pass_day" CHECK (("passId" IS NULL) = ("passDay" IS NULL) AND ("passDay" IS NULL OR "passDay" BETWEEN 1 AND 30)),
  ADD CONSTRAINT "Booking_pass_money" CHECK ("passDay" IS NULL OR "passDay" = 1 OR "totalAmount" = 0);
CREATE UNIQUE INDEX "Booking_pass_idx" ON "Booking" ("passId", "passDay") WHERE "passId" IS NOT NULL;

ALTER TABLE "Settings"
  ADD COLUMN "passDayPrice" integer NOT NULL DEFAULT 9000 CHECK ("passDayPrice" BETWEEN 100 AND 1000000),
  ADD COLUMN "passNightPrice" integer NOT NULL DEFAULT 13000 CHECK ("passNightPrice" BETWEEN 100 AND 1000000),
  ADD COLUMN "passAdvance" integer NOT NULL DEFAULT 2000 CHECK ("passAdvance" BETWEEN 100 AND 1000000);
