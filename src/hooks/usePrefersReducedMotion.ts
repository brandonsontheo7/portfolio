"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/**
 * Pengganti useReducedMotion() dari framer-motion yang aman untuk SSR.
 *
 * Masalah di versi bawaan: saat hidrasi, client langsung membaca preferensi
 * pengguna (true), sedangkan server selalu merender versi beranimasi. Hasil
 * HTML-nya berbeda, sehingga muncul error "Hydration failed".
 *
 * Di sini, server dan render hidrasi sama-sama memakai `false`. Preferensi
 * asli baru dipakai setelah hidrasi selesai, jadi tidak ada ketidakcocokan.
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches, // client
    () => false // server dan render hidrasi
  );
}
