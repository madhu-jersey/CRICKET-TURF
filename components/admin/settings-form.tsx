"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { adminApi } from "@/lib/admin/client";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label, Select } from "@/components/ui/field";
import { SETTINGS_FIELDS } from "@/lib/admin/settings-fields";

type S = Record<(typeof SETTINGS_FIELDS)[number], string>;

const box = "grid grid-cols-2 gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5";
const box1 = "grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5";
const legend = "px-1 text-[15px] font-bold";

function Num({ f, id, label, min, max, hint }: { f: (k: keyof S) => object; id: keyof S; label: string; min: number; max: number; hint?: string }) {
  return (
    <div>
      <Label htmlFor={`s-${id}`}>{label}</Label>
      <Input type="number" min={min} max={max} {...f(id)} className="h-10 min-h-11 md:min-h-0" />
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export type SettingsSection = "pass" | "business" | "advanced";

export function SettingsForm({
  section,
  initial,
  providers,
  otpToday,
}: {
  section: SettingsSection;
  initial: S;
  providers: { payment: string; messaging: string; otp: string; demo: boolean };
  otpToday: { new: { used: number; cap: number }; returning: { used: number; cap: number } };
}) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [boost, setBoost] = useState("100");
  const [boostMsg, setBoostMsg] = useState<string | null>(null);
  const f = (k: keyof S) => ({ id: `s-${k}`, value: s[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setS({ ...s, [k]: e.target.value }) });

  const raiseCap = async () => {
    setBoostMsg(null);
    try {
      const r = await adminApi<{ boost: number }>("/api/admin/otp-cap", { method: "POST", json: { amount: Number(boost) } });
      setBoostMsg(`Today's limits are now raised by ${r.boost} in total.`);
      router.refresh();
    } catch (e) {
      setBoostMsg((e as Error).message);
    }
  };

  return (
    <form
      className="grid max-w-2xl gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        setOk(false);
        try {
          await adminApi("/api/admin/settings", { method: "PUT", json: s });
          setOk(true);
          router.refresh();
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {section === "advanced" && <fieldset className={box}>
        <legend className={legend}>Booking rules</legend>
        <div>
          <Label htmlFor="s-advanceType">Advance paid online</Label>
          <Select {...f("advanceType")} className="h-10 min-h-11 md:min-h-0 text-sm">
            <option value="FIXED">Fixed amount (₹)</option>
            <option value="PERCENT">Percent of total</option>
          </Select>
        </div>
        <Num f={f} id="advanceValue" label={s.advanceType === "FIXED" ? "Advance (₹)" : "Advance (%)"} min={0} max={100000} />
        <Num f={f} id="holdMinutes" label="Minutes to pay before a slot is released" min={2} max={60} />
        <Num f={f} id="maxDaysAhead" label="Customers can book this many days ahead" min={1} max={90} />
        <Num f={f} id="newCustomerDiscountPercent" label="First-booking discount (%, 0 = none)" min={0} max={50} />
      </fieldset>}

      {section === "pass" && <fieldset className={box}>
        <legend className={legend}>Monthly pickleball pass</legend>
        <Num f={f} id="passDayPrice" label="Day price, 30 days (₹)" min={100} max={1000000} hint="Daily hours before 6 PM" />
        <Num f={f} id="passNightPrice" label="Night price, 30 days (₹)" min={100} max={1000000} hint="Daily hours from 6 PM" />
        <Num f={f} id="passAdvance" label="Paid online to book (₹)" min={100} max={1000000} hint="The rest is paid at the venue on day 1." />
        <p className="col-span-2 text-xs text-muted">New prices are used for new passes only. Passes already booked keep their price.</p>
      </fieldset>}

      {section === "advanced" && <fieldset className={box}>
        <legend className={legend}>Cancelling and refunds</legend>
        <Num f={f} id="cancelCutoffHours" label="Online cancelling closes (hours before start)" min={0} max={168} hint="0 = customers can cancel online until the slot starts." />
        <Num f={f} id="refundCutoffHours" label="Refund cutoff (hours before start)" min={0} max={168} />
        <Num f={f} id="refundPercentBeforeCutoff" label="Refund % if cancelled before the cutoff" min={0} max={100} />
        <Num f={f} id="refundPercentAfterCutoff" label="Refund % if cancelled after the cutoff" min={0} max={100} />
        <p className="col-span-2 text-xs text-muted">These numbers drive the refund-policy page, the booking page, the booking status page and the WhatsApp messages — nothing else to update.</p>
      </fieldset>}

      {section === "advanced" && <fieldset className={box}>
        <legend className={legend}>Limits against misuse</legend>
        <Num f={f} id="maxActiveBookingsPerPhone" label="Max upcoming bookings per number" min={1} max={20} />
        <Num f={f} id="maxBookingsPerPhonePerDay" label="Max new bookings per number per day" min={1} max={50} />
        <Num f={f} id="noShowBlockThreshold" label="Block after this many no-shows (0 = never)" min={0} max={20} />
        <Num f={f} id="autoCompleteHours" label="Mark played automatically this many hours after the slot ends (0 = off)" min={0} max={72} hint="Staff can still change a booking to no-show afterwards." />
        <div />
        <Num f={f} id="otpDailyCapNew" label="Login codes per day — new numbers" min={10} max={100000} hint={`Today: ${otpToday.new.used} / ${otpToday.new.cap}`} />
        <Num f={f} id="otpDailyCapReturning" label="Login codes per day — returning customers" min={10} max={100000} hint={`Today: ${otpToday.returning.used} / ${otpToday.returning.cap}`} />
        <div className="col-span-2 flex flex-wrap items-end gap-2 rounded-xl bg-surface-low p-3">
          <div>
            <Label htmlFor="boost">Raise today&apos;s login-code limits by</Label>
            <Input id="boost" type="number" min={1} max={10000} value={boost} onChange={(e) => setBoost(e.target.value)} className="h-10 w-28" />
          </div>
          <Button type="button" variant="dark" size="sm" className="h-10 min-h-11 md:min-h-0" onClick={raiseCap} data-testid="raise-cap">Raise today&apos;s limits</Button>
          {boostMsg && <p className="w-full text-xs text-muted" role="status">{boostMsg}</p>}
        </div>
        <p className="col-span-2 text-xs font-semibold text-muted">Per network (mobile carriers share IPs — keep these loose):</p>
        <Num f={f} id="otpSendPerIpHour" label="Codes sent per network per hour" min={1} max={10000} />
        <Num f={f} id="otpVerifyPerIpHour" label="Code checks per network per hour" min={1} max={10000} />
        <Num f={f} id="bookingPerIpHour" label="Booking attempts per network per hour" min={1} max={10000} />
        <Num f={f} id="cancelPerIpHour" label="Cancels per network per hour" min={1} max={10000} />
      </fieldset>}

      {section === "business" && <fieldset className={box1}>
        <legend className={legend}>Business details</legend>
        <div>
          <Label htmlFor="s-businessName">Business name</Label>
          <Input {...f("businessName")} className="h-10 min-h-11 md:min-h-0" />
        </div>
        <div>
          <Label htmlFor="s-address">Address</Label>
          <Input {...f("address")} className="h-10 min-h-11 md:min-h-0" />
        </div>
        <div>
          <Label htmlFor="s-mapLink">Google Maps link</Label>
          <Input type="url" {...f("mapLink")} className="h-10 min-h-11 md:min-h-0" />
        </div>
        <div>
          <Label htmlFor="s-phone">Contact phone (10 digits)</Label>
          <Input type="tel" inputMode="numeric" {...f("phone")} className="h-10 min-h-11 md:min-h-0" />
        </div>
        <div>
          <Label htmlFor="s-ownerAlertPhone">Your WhatsApp number for new-booking alerts (10 digits)</Label>
          <Input type="tel" inputMode="numeric" {...f("ownerAlertPhone")} className="h-10 min-h-11 md:min-h-0" />
          <p className="mt-1 text-xs text-muted">Leave it empty to get no alerts.</p>
        </div>
        {providers.demo && <div className="rounded-xl bg-surface-low p-3 text-xs text-muted">
          Providers (set by environment variables): payments <strong>{providers.payment}</strong> · WhatsApp <strong>{providers.messaging}</strong> · OTP <strong>{providers.otp}</strong> · demo mode <strong>{providers.demo ? "on" : "off"}</strong>
        </div>}
      </fieldset>}
      <div>
        {error && <Alert className="mb-3">{error}</Alert>}
        {ok && <Alert tone="success" className="mb-3">Saved.</Alert>}
        <Button type="submit" variant="dark" loading={busy} data-testid="save-settings">Save changes</Button>
      </div>
    </form>
  );
}
