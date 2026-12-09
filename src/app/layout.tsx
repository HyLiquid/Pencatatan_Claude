import type { Metadata, Viewport } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
import { GlassBackground } from "@/components/glass";

export const metadata: Metadata = {
  title: "Claude Sharing",
  description: "Sistem manajemen transaksi, slot, dan keuangan usaha Claude Sharing",
  applicationName: "Claude Sharing",
  appleWebApp: { capable: true, title: "Claude Sharing", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0a0a0a",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="dark">
      <body
        style={{ ["--font-sans" as string]: '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", "Segoe UI", Roboto, "Helvetica Neue", -apple-system, BlinkMacSystemFont, Arial, sans-serif' }}
        className="font-sans"
      >
        <GlassBackground />
        {children}
      </body>
    </html>
  );
}
