"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";
import SceneBoundary from "./SceneBoundary";
import ScenePoster from "./ScenePoster";

// Three.js baru diunduh saat <Scene /> pertama dirender.
const Scene = dynamic(() => import("./Scene"), { ssr: false });

const TONE_BAND = 120; // px: lebar zona perubahan warna di sekitar batas terang/gelap
const FADE_BAND = 0.12; // reduced-motion: lebar fade singkat di titik pergantian
const INK_RGB = [20, 20, 20]; // --ink
const LIGHT_RGB = [217, 214, 209]; // --bg yang diredupkan (sama dengan Scene.tsx)

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") || canvas.getContext("webgl")) as
      | WebGLRenderingContext
      | WebGL2RenderingContext
      | null;
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * SceneStage membungkus About + Contact dan memiliki SATU canvas.
 * Canvas bergerak di antara <SceneAnchor id="about" /> dan
 * <SceneAnchor id="contact" /> mengikuti scroll, dan warna tile
 * menyesuaikan latar (terang → gelap).
 *
 * Fallback (design.md bagian 7):
 * - prefers-reduced-motion: tanpa interaksi kursor, pindah anchor dengan fade singkat.
 * - perangkat sentuh / tanpa hover: pose statis, tanpa interaksi kursor.
 * - WebGL tidak ada atau gagal: poster SVG statis.
 */
export default function SceneStage({ children }: { children: ReactNode }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const toneRef = useRef(0);
  const reduceRef = useRef(false);

  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [interactive, setInteractive] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    const box = boxRef.current;
    if (!wrap || !box) return;

    const aboutEl = wrap.querySelector<HTMLElement>('[data-scene-anchor="about"]');
    const contactEl = wrap.querySelector<HTMLElement>('[data-scene-anchor="contact"]');
    if (!aboutEl || !contactEl) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(
          "[SceneStage] Anchor tidak ditemukan:",
          !aboutEl ? 'data-scene-anchor="about"' : "",
          !contactEl ? 'data-scene-anchor="contact"' : "",
          "- pastikan <SceneAnchor id=...> ada di About.tsx dan Contact.tsx."
        );
      }
      return;
    }

    // Posisi canvas dihitung dalam koordinat pembungkus, bukan viewport,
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
      const span = cCenter - aCenter;
      const s = span > 0 ? (viewCenter - aCenter) / span : 0;

      // t: 0 = di anchor About, 1 = di anchor Contact.
      let t: number;
      let opacity = 1;
      if (reduceRef.current) {
        // Pergantian langsung di titik tengah, dengan fade singkat.
        t = s >= 0.5 ? 1 : 0;
        opacity = smooth(Math.abs(s - 0.5) / FADE_BAND);
      } else {
        t = smooth(s);
      }

      const left = lerp(a.left - w.left, c.left - w.left, t);
      const top = lerp(aTop, cTop, t);
      const width = lerp(a.width, c.width, t);
      const height = lerp(a.height, c.height, t);

      box.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      box.style.width = `${width}px`;
      box.style.height = `${height}px`;
      box.style.opacity = String(opacity);
      box.style.visibility = "visible";

      // Batas terang/gelap ≈ titik tengah celah antara dua anchor.
      const boundary = (aTop + a.height + cTop) / 2;
      const tone = reduceRef.current
        ? t
        : smooth((top + height / 2 - (boundary - TONE_BAND)) / (TONE_BAND * 2));
      toneRef.current = tone;

      // Warna tile untuk poster fallback.
      const rgb = INK_RGB.map((v, i) => Math.round(lerp(v, LIGHT_RGB[i], tone)));
      box.style.setProperty("--tile-color", `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`);
    };

    // Preferensi pengguna: reduced-motion dan perangkat sentuh.
    const mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqFine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const readPrefs = () => {
      reduceRef.current = mqReduce.matches;
      setInteractive(mqFine.matches && !mqReduce.matches);
      update();
    };
    readPrefs();
    mqReduce.addEventListener("change", readPrefs);
    mqFine.addEventListener("change", readPrefs);

    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const ro = new ResizeObserver(update);
    ro.observe(wrap);

    // Muat Three.js hanya saat About mendekati viewport.
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        if (hasWebGL()) setLoaded(true);
        else setFailed(true);
      },
      { rootMargin: "300px 0px" }
    );
    io.observe(aboutEl);

    return () => {
      mqReduce.removeEventListener("change", readPrefs);
      mqFine.removeEventListener("change", readPrefs);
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
        {failed ? (
          <ScenePoster />
        ) : loaded ? (
          <SceneBoundary fallback={<ScenePoster />}>
            <Scene
              toneRef={toneRef}
              interactive={interactive}
              onFail={() => setFailed(true)}
            />
          </SceneBoundary>
        ) : null}
      </div>
    </div>
  );
}
