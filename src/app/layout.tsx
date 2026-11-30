import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Claude Sharing",
  description: "Sistem manajemen transaksi, slot, dan keuangan usaha Claude Sharing",
  applicationName: "Claude Sharing",
  appleWebApp: { capable: true, title: "Claude Sharing", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body
        style={{ ["--font-sans" as string]: 'Inter, "Segoe UI", Roboto, "Helvetica Neue", -apple-system, BlinkMacSystemFont, Arial, sans-serif' }}
        className="font-sans"
      >
        {children}
      </body>
    </html>
  );
}
