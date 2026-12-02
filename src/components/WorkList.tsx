"use client";

import Image from "next/image";
import { useState } from "react";
import { work } from "@/data/work";
import Reveal from "@/components/Reveal";

// Thumbnail statis 4:3 (design.md bagian 6). Tidak mengikuti kursor.
function Thumb({
  src,
  alt,
  sizes,
  className,
}: {
  src: string;
  alt: string;
  sizes: string;
  className: string;
}) {
  return (
    <span
      className={`relative aspect-[4/3] shrink-0 overflow-hidden rounded-[4px] bg-line ${className}`}
    >
      <Image src={src} alt={alt} fill sizes={sizes} className="object-cover" />
    </span>
  );
}

export default function WorkList() {
  const [activeId, setActiveId] = useState<string | null>(null);

  // Hover hanya untuk mouse (menghindari hover "menempel" di layar sentuh).
  const handleEnter = (e: React.PointerEvent, id: string) => {
    if (e.pointerType !== "mouse") return;
    setActiveId(id);
  };
  const handleLeave = () => setActiveId(null);

  // Navigasi keyboard saja; klik mouse sudah ditangani pointer events.
  const handleFocus = (e: React.FocusEvent<HTMLAnchorElement>, id: string) => {
    if (!e.currentTarget.matches(":focus-visible")) return;
    setActiveId(id);
  };

  return (
    <section
      id="work"
      data-work-root
      className="mx-auto max-w-page px-6 py-section-sm md:px-16 md:py-section"
    >
      <Reveal>
        <p className="label text-ink-muted">Selected work</p>
      </Reveal>

      <Reveal delay={0.1}>
        <ul className="mt-10 border-t border-line">
          {work.map((item, i) => {
            const isActive = activeId === item.id;
            const dimmed = activeId !== null && !isActive;
            const alt = `${item.title} case study preview`;

            const content = (
              <>
                <span className="flex min-w-0 flex-col gap-6">
                  <span className="flex items-center gap-5 md:gap-8">
                    <span
                      className={`label w-6 shrink-0 transition-colors duration-300 ${
                        isActive ? "text-accent" : "text-ink-muted"
                      }`}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>

                    {/* Desktop: thumbnail kecil di samping judul */}
                    {item.preview && (
                      <Thumb
                        src={item.preview}
                        alt={alt}
                        sizes="96px"
                        className="hidden w-24 md:block"
                      />
                    )}

                    <span
                      className={`text-work transition-transform duration-500 ease-out ${
                        isActive ? "translate-x-3" : "translate-x-0"
                      }`}
                    >
                      {item.title}
                      {item.href && (
                        <span
                          aria-hidden
                          className={`ml-3 inline-block transition-colors duration-300 ${
                            isActive ? "text-accent" : "text-ink-muted"
                          }`}
                        >
                          ↗
                        </span>
                      )}
                    </span>
                  </span>

                  {/* Mobile / sentuh: thumbnail inline di bawah judul */}
                  {item.preview && (
                    <Thumb
                      src={item.preview}
                      alt={alt}
                      sizes="(max-width: 768px) 360px, 1px"
                      className="block w-full max-w-[360px] md:hidden"
                    />
                  )}
                </span>

                <span className="hidden text-right md:block">
                  <span className="label block text-ink-muted">{item.role}</span>
                  {item.detail && (
                    <span className="label block text-accent">{item.detail}</span>
                  )}
                  <span className="block text-body text-ink-muted">{item.summary}</span>
                </span>
              </>
            );

            return (
              <li
                key={item.id}
                className={`relative border-b border-line transition-colors duration-300 ${
                  dimmed ? "text-ink-muted" : ""
                }`}
              >
                {/* Garis terracotta yang menyapu di bawah baris aktif */}
                <span
                  aria-hidden
                  className={`pointer-events-none absolute -bottom-px left-0 h-px w-full origin-left bg-accent transition-transform duration-500 ease-out ${
                    isActive ? "scale-x-100" : "scale-x-0"
                  }`}
                />
                {item.href ? (
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${item.title}, open case study (new tab)`}
                    onPointerEnter={(e) => handleEnter(e, item.id)}
                    onPointerLeave={handleLeave}
                    onFocus={(e) => handleFocus(e, item.id)}
                    onBlur={handleLeave}
                    className="flex items-center justify-between gap-8 py-8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    {content}
                  </a>
                ) : (
                  <div className="flex items-center justify-between gap-8 py-8 text-ink-muted">
                    {content}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Reveal>
    </section>
  );
}
