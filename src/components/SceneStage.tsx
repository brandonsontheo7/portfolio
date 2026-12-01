"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";

// Three.js baru diunduh saat <Scene /> pertama dirender.
const Scene = dynamic(() => import("./Scene"), { ssr: false });

const TONE_BAND = 120; // px: lebar zona perubahan warna di sekitar batas terang/gelap

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * SceneStage membungkus About + Contact dan memiliki SATU canvas.
 * Canvas bergerak di antara <SceneAnchor id="about" /> dan
 * <SceneAnchor id="contact" /> mengikuti scroll, dan warna tile
 * menyesuaikan latar (terang → gelap).
 */
export default function SceneStage({ children }: { children: ReactNode }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const toneRef = useRef(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    const box = boxRef.current;
    if (!wrap || !box) return;

    const aboutEl = wrap.querySelector<HTMLElement>('[data-scene-anchor="about"]');
    const contactEl = wrap.querySelector<HTMLElement>('[data-scene-anchor="contact"]');
    if (!aboutEl || !contactEl) return;

    // Posisi canvas: dihitung dalam koordinat pembungkus, bukan viewport,
    // sehingga ikut ter-scroll secara native dan tidak bergetar.
    const update = () => {
      const w = wrap.getBoundingClientRect();
      const a = aboutEl.getBoundingClientRect();
      const c = contactEl.getBoundingClientRect();

      const aTop = a.top - w.top;
      const cTop = c.top - w.top;
      const aCenter = aTop + a.height / 2;
      const cCenter = cTop + c.height / 2;

      // Pusat viewport dalam koordinat pembungkus.
      const viewCenter = window.innerHeight / 2 - w.top;

      // t: 0 = di anchor About, 1 = di anchor Contact.
      const span = cCenter - aCenter;
      const t = span > 0 ? smooth((viewCenter - aCenter) / span) : 0;

      const left = lerp(a.left - w.left, c.left - w.left, t);
      const top = lerp(aTop, cTop, t);
      const width = lerp(a.width, c.width, t);
      const height = lerp(a.height, c.height, t);

      box.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      box.style.width = `${width}px`;
      box.style.height = `${height}px`;
      box.style.visibility = "visible";

      // Batas terang/gelap ≈ titik tengah celah antara dua anchor.
      const boundary = (aTop + a.height + cTop) / 2;
      toneRef.current = smooth((top + height / 2 - (boundary - TONE_BAND)) / (TONE_BAND * 2));
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const ro = new ResizeObserver(update);
    ro.observe(wrap);

    // Muat Three.js hanya saat About mendekati viewport.
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setLoaded(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px 0px" }
    );
    io.observe(aboutEl);

    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return (
    <div ref={wrapRef} className="relative">
      {children}
      <div
        ref={boxRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 z-[5]"
        style={{ visibility: "hidden" }}
      >
        {loaded ? <Scene toneRef={toneRef} /> : null}
      </div>
    </div>
  );
}
