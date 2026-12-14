"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { CheckIcon } from "@/components/ui/icons";
import { OtpVerify } from "@/components/booking/otp-verify";
import { useT } from "@/components/site/site-context";

export const PHONE_RE = /^[6-9]\d{9}$/;

/** Mobile number field with its 6-digit code check, shared by the slot and the monthly pass forms. */
export function PhoneCheck({
  phone,
  onPhone,
  verified,
  verifying,
  setVerifying,
  onVerified,
}: {
  phone: string; // 10 digits
  onPhone: (phone: string) => void;
  verified: boolean;
  verifying: boolean;
  setVerifying: (on: boolean) => void;
  onVerified: () => Promise<unknown>;
}) {
  const t = useT();
  const [touched, setTouched] = useState(false);
  const ok = PHONE_RE.test(phone);
  return (
    <>
      <label htmlFor="phone" className="mb-2 block text-[15px] font-medium">{t("Mobile number")}</label>
      <div className="flex">
        <span className="grid h-12 place-items-center rounded-l-lg border border-r-0 border-line bg-surface-low px-3.5 text-muted">+91</span>
        <Input
          id="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder={t("10-digit mobile number")}
          className="rounded-l-none tabular-nums"
          value={phone}
          maxLength={10}
          onChange={(e) => {
            onPhone(e.target.value.replace(/\D/g, "").slice(0, 10));
            setVerifying(false);
          }}
          onBlur={() => setTouched(true)}
          aria-invalid={touched && !ok}
          aria-describedby="phone-hint"
        />
      </div>
      <p id="phone-hint" className="mt-1.5 text-[13px] text-muted">
        {touched && !ok && phone.length > 0 ? (
          <span className="font-medium text-ember">{t("Please check the number — it should have 10 digits.")}</span>
        ) : verified ? null : (
          t("We will send a 6-digit code to this number.")
        )}
      </p>

      {verified ? (
        <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-good" data-testid="phone-verified">
          <CheckIcon className="size-5" strokeWidth={3} /> {t("Mobile number verified")}
        </p>
      ) : verifying ? (
        <div className="mt-4 rounded-lg bg-surface-low p-5">
          <OtpVerify
            key={phone}
            target={{ phone: `+91${phone}` }}
            onVerified={async () => {
              await onVerified();
              setVerifying(false);
            }}
            onChangeNumber={() => {
              setVerifying(false);
              document.getElementById("phone")?.focus();
            }}
          />
        </div>
      ) : (
        <Button type="button" variant="dark" className="mt-3 w-full" disabled={!ok} onClick={() => setVerifying(true)} data-testid="verify-phone">
          {t("Send code to my mobile")}
        </Button>
      )}
    </>
  );
}
