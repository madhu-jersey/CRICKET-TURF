import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="min-h-dvh bg-page text-ink">
      <div className="mx-auto flex min-h-dvh max-w-2xl flex-col items-start justify-center px-5">
      <h1 className="font-display text-5xl font-semibold leading-tight">Out of the ground</h1>
      <p className="mt-3 text-lg text-muted">This page doesn&apos;t exist. The link may be old or typed wrongly.</p>
      <Link href="/" className={buttonClass("primary", "lg", "mt-8")}>Go to the home page</Link>
      </div>
    </main>
  );
}
