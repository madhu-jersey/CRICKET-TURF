import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth/admin";
import { LoginForm } from "@/components/admin/login-form";
import { InstallApp } from "@/components/admin/install-app";
import { env } from "@/lib/env";
import { isLocalHost } from "@/lib/local-host";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getAdminSession()) redirect("/admin");
  // The seeded logins only work on a local run; a hosted demo has its own owner login.
  const showDemoLogins = env.demoMode && isLocalHost((await headers()).get("host"));
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm">
        <p className="text-[15px] text-muted">Boundary Box Arena</p>
        <h1 className="mt-1 font-display text-4xl font-semibold">Staff &amp; owner login</h1>
        <LoginForm demo={showDemoLogins} />
        <InstallApp variant="card" className="mt-4" />
      </div>
    </main>
  );
}
