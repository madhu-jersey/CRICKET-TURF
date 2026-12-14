import { NextResponse } from "next/server";
import { AppError, handle, readJson } from "@/lib/errors";
import { createPassSchema } from "@/lib/validation";
import { clientIp } from "@/lib/ratelimit";
import { enforceIpLimit } from "@/lib/ip-limits";
import { getSettings } from "@/lib/booking/data";
import { getVerifiedPhone } from "@/lib/auth/phone";
import { createPassHold } from "@/lib/booking/service";

/** Holds a monthly pickleball pass (30 days, PENDING_PAYMENT) and creates its payment order. Requires a verified phone. */
export const POST = handle(async (req: Request) => {
  const phone = await getVerifiedPhone();
  if (!phone) throw new AppError("PHONE_NOT_VERIFIED", "Please verify your phone number again.");
  await enforceIpLimit("booking", clientIp(req), (await getSettings()).bookingPerIpHour);
  const input = createPassSchema.parse(await readJson(req));
  return NextResponse.json(await createPassHold({ ...input, phone }), { status: 201 });
});
