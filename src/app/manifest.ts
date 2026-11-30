import type { MetadataRoute } from "next";

/** Agar bisa "Tambahkan ke Layar Utama" di Android/iOS dan terbuka seperti aplikasi. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Claude Sharing Management",
    short_name: "Claude Sharing",
    description: "Pencatatan transaksi, slot, dan keuangan Claude Sharing",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
