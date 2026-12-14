import Link from "next/link";
import { siteConfig } from "@/config/site";
import { Logo } from "@/components/site/header";

export function SiteFooter({ address, phone }: { address: string; phone: string }) {
  const wa = `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(`Hi ${siteConfig.name}, I'd like to book a slot.`)}`;
  const phoneDisplay = phone.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
  const a = "flex min-h-11 items-center text-[15px] text-muted transition hover:text-ink md:min-h-9";
  const ext = { target: "_blank", rel: "noopener noreferrer" };
  return (
    <footer className="bg-surface pb-32 pt-14 md:pb-14 md:pt-20">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-[18px] md:px-8 md:grid-cols-[2fr_1fr_1fr_1fr]">
        <div className="col-span-2 md:col-span-1">
          <Logo />
          <address className="mt-4 max-w-xs text-[15px] not-italic leading-relaxed text-muted">
            {address}
            <span className="block">Open every day, 6 AM to 11 PM</span>
          </address>
        </div>
        <nav aria-label="Booking">
          <Link className={a} href="/book">Book a slot</Link>
          <Link className={a} href="/my-bookings">My bookings</Link>
          <Link className={a} href="/pass">Monthly pass</Link>
          <Link className={a} href="/#pricing">Pricing</Link>
          <Link className={a} href="/gallery">Gallery</Link>
        </nav>
        <nav aria-label="Contact">
          <a className={a} href={`tel:${phone}`}>{phoneDisplay}</a>
          <a className={a} href={wa} {...ext}>WhatsApp</a>
          <a className={a} href={siteConfig.social.instagram} {...ext}>Instagram</a>
          <a className={a} href={siteConfig.social.facebook} {...ext}>Facebook</a>
          <a className={a} href={siteConfig.social.youtube} {...ext}>YouTube</a>
        </nav>
        <nav aria-label="Policies" className="col-span-2 max-md:grid max-md:grid-cols-2 max-md:gap-x-6 md:col-span-1">
          <Link className={a} href="/refund-policy">Cancellation and refunds</Link>
          <Link className={a} href="/terms">Terms</Link>
          <Link className={a} href="/privacy">Privacy</Link>
          <Link className={a} href="/contact">Contact us</Link>
        </nav>
      </div>
      <p className="mx-auto mt-12 max-w-6xl px-[18px] md:px-8 text-[13px] text-haze">© {new Date().getFullYear()} {siteConfig.name}, {siteConfig.city}</p>
    </footer>
  );
}
