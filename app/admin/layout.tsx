import type { Metadata, Viewport } from "next";
import { AppServiceWorker } from "@/components/admin/install-app";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
  // Lets staff install the dashboard as an app on their phone or computer.
  manifest: "/admin.webmanifest",
  appleWebApp: { capable: true, title: "BBA Staff", statusBarStyle: "default" },
  icons: { icon: "/icon.svg", apple: "/app/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="admin min-h-dvh bg-page text-ink">
      <AppServiceWorker />
      {children}
    </div>
  );
}
