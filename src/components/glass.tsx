"use client";

import { motion } from "framer-motion";

/** Latar halaman: hitam pekat dengan pendaran oranye (posisi tetap saat scroll). */
export function GlassBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#0a0a0a]">
      <div className="absolute left-1/2 top-1/3 h-[500px] w-[500px] -translate-x-1/2 rounded-full bg-orange-500/20 blur-3xl" />
      <div className="absolute bottom-0 right-0 h-[400px] w-[400px] rounded-full bg-orange-700/10 blur-3xl" />
    </div>
  );
}

/** Kartu yang terangkat sedikit saat di-hover dan muncul halus saat halaman dibuka. */
export function Lift({ children, className, index = 0 }: { children: React.ReactNode; className?: string; index?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -5 }}
      transition={{ type: "spring", stiffness: 300, damping: 20, delay: index * 0.05 }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
