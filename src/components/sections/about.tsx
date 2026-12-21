"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { m } from "framer-motion";

import { AnimatedText } from "@/components/motion/animated-text";
import { Parallax3D } from "@/components/motion/parallax-3d";
import { SECTION_IDS } from "@/constants";
import { aboutPortrait } from "@/data";
import { useCinematicSection } from "@/hooks/use-cinematic-section";
import { usePerformanceTier } from "@/hooks/use-performance-tier";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { getOptimizedMediaUrl } from "@/lib/cloudinary";
import { BLUR_PLACEHOLDER_DATA_URL } from "@/lib/media/image-placeholder";
import {
  type PortfolioItemRow,
  fetchPortfolioItems,
  mapRowsToAboutData,
} from "@/lib/portfolio-items";
import { getScrollContainer } from "@/lib/scroll/scroll-container";
import { cn } from "@/lib/utils";

const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

interface AboutProps {
  initialRows?: PortfolioItemRow[];
  serverLoaded?: boolean;
}

/**
 * About section — unified clay-glass card with portrait and editorial copy.
 */
export function About({ initialRows, serverLoaded = false }: AboutProps = {}) {
  const sectionRef = useRef<HTMLElement>(null);
  const [revealed, setRevealed] = useState(false);
  const [portrait, setPortrait] = useState<{ src: string | null; alt: string }>(
    () => {
      if (initialRows && initialRows.length > 0) {
        const mapped = mapRowsToAboutData(initialRows);
        if (mapped.portrait) return mapped.portrait;
      }
      return aboutPortrait;
    },
  );
  const prefersReducedMotion = useReducedMotion();
  const tier = usePerformanceTier();

  useEffect(() => {
    if (serverLoaded) return;
    let active = true;
    void fetchPortfolioItems("about").then((rows) => {
      if (!active || rows.length === 0) return;
      const mapped = mapRowsToAboutData(rows);
      if (mapped.portrait) setPortrait(mapped.portrait);
    });
    return () => {
      active = false;
    };
  }, [serverLoaded]);

  useCinematicSection(sectionRef, "services");

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setRevealed(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      {
        root: getScrollContainer(),
        rootMargin: "0px 0px 240px 0px",
        threshold: 0.02,
      },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      id={SECTION_IDS.about}
      aria-labelledby="about-heading"
      className="relative flex min-h-[100dvh] w-full items-center justify-center pt-[max(clamp(84px,11vh,120px),env(safe-area-inset-top))] pb-[max(3rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:py-12 md:pt-[clamp(84px,11vh,120px)]"
    >
      <Parallax3D depth={11} tilt={1.8} className="flex w-full justify-center">
        <m.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
          animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
          transition={{
            duration: prefersReducedMotion ? 0 : 0.85,
            ease: APPLE_EASE,
          }}
          className={cn(
            "w-[min(92vw,1160px)] rounded-[26px] p-6 sm:p-8 md:rounded-[28px] md:p-[clamp(28px,4vw,48px)]",
            tier === "low" ? "clay-glass--lite" : "clay-glass",
          )}
        >
          <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[260px_minmax(0,1fr)] md:gap-10 lg:gap-12">
            {/* Portrait — left on desktop, stacked above on mobile */}
            <div className="mx-auto w-full max-w-[180px] sm:max-w-[220px] md:mx-0 md:max-w-[260px]">
              <div
                data-portrait-placeholder="true"
                className={cn(
                  "relative aspect-[4/5] w-full overflow-hidden rounded-[20px] border border-[rgba(255,255,255,0.7)] bg-[#E8EEF5] shadow-[0_14px_32px_rgba(15,23,42,0.14)]",
                  !portrait.src && "border-dashed",
                )}
              >
                {portrait.src ? (
                  <Image
                    src={getOptimizedMediaUrl(portrait.src, "image", 800)}
                    alt={portrait.alt}
                    fill
                    sizes="(max-width: 640px) 180px, (max-width: 768px) 220px, 260px"
                    className="object-cover"
                    loading="lazy"
                    placeholder="blur"
                    blurDataURL={BLUR_PLACEHOLDER_DATA_URL}
                  />
                ) : null}
              </div>
            </div>

            {/* Editorial Copy — right on desktop, centered below on mobile */}
            <div className="flex min-w-0 flex-col items-center gap-4 text-center md:items-start md:gap-5 md:text-left">
              <h2
                id="about-heading"
                className="font-condensed text-[clamp(1.85rem,3.6vw,3.1rem)] leading-[1.02] font-normal tracking-[-0.02em] text-[#12151A] uppercase"
              >
                <AnimatedText
                  segments="JUST A GUY, FIGURING THINGS OUT."
                  level="word"
                />
              </h2>

              <p className="max-w-[52ch] font-sans text-[0.95rem] leading-[1.68] text-[#18202B] sm:text-[1.02rem]">
                I&apos;m just a curious mix of ideas, experiments, and late
                nights trying to build something meaningful. I learn by
                shipping, make mistakes along the way, and keep sharpening the
                craft. This little corner of the internet is where I put some of
                that work.
              </p>

              <p className="font-sans text-[12px] font-semibold tracking-[0.08em] text-[#18202B]/70 uppercase">
                Video Editing • Web Dev • Branding
              </p>
            </div>
          </div>
        </m.div>
      </Parallax3D>
    </section>
  );
}
