"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

// Chunk Three.js baru diunduh saat <Scene /> pertama kali dirender.
const Scene = dynamic(() => import("./Scene"), {
  ssr: false,
  loading: () => <Placeholder />,
});

function Placeholder() {
  // Ukuran sama dengan Scene supaya tidak ada layout shift.
  return <div aria-hidden="true" className="h-[320px] w-full md:h-[420px]" />;
}

/**
 * SceneLoader
 * - Memakai next/dynamic dengan ssr:false (hanya boleh di client component).
 * - Scene baru dirender saat wrapper mendekati viewport, jadi hero tidak
 *   memuat Three.js.
 */
export default function SceneLoader() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px 0px" }
    );

    io.observe(el);
    return () => io.disconnect();
  }, []);

  return <div ref={ref}>{near ? <Scene /> : <Placeholder />}</div>;
}
