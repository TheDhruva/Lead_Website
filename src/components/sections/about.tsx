"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { m } from "framer-motion";
import {
  ArrowUpRight,
  Code2,
  Film,
  Layers,
  PenTool,
  Sparkles,
  Terminal,
} from "lucide-react";

import { AnimatedText } from "@/components/motion/animated-text";
import { Parallax3D } from "@/components/motion/parallax-3d";
import { SECTION_IDS } from "@/constants";
import { aboutPortrait, builtProducts } from "@/data";
import { useCinematicSection } from "@/hooks/use-cinematic-section";
import { usePerformanceTier } from "@/hooks/use-performance-tier";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { getOptimizedMediaUrl } from "@/lib/cloudinary";
import { BLUR_PLACEHOLDER_DATA_URL } from "@/lib/media/image-placeholder";
import { fetchPortfolioItems, mapRowsToAboutData } from "@/lib/portfolio-items";
import { getScrollContainer } from "@/lib/scroll/scroll-container";
import { cn } from "@/lib/utils";
import type { BuiltProduct } from "@/types";

const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

const TOOLS_STACK = [
  { name: "Next.js", Icon: Layers },
  { name: "TypeScript", Icon: Code2 },
  { name: "Python", Icon: Terminal },
  { name: "Figma", Icon: PenTool },
  { name: "CapCut", Icon: Film },
  { name: "AI & Automation", Icon: Sparkles },
] as const;

function ProductMiniCard({ product }: { product: BuiltProduct }) {
  const isExternal = Boolean(product.href?.startsWith("http"));
  const badge = (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[rgba(246,246,244,0.14)] bg-[rgba(246,246,244,0.06)] px-2 py-0.5 font-mono text-[9.5px] font-medium tracking-[0.08em] text-[rgba(246,246,244,0.72)] uppercase">
      <span>{product.category}</span>
      {product.href ? (
        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
      ) : null}
    </span>
  );

  const inner = (
    <>
      <div className="flex items-center justify-between gap-2">
        <h4 className="truncate font-condensed text-[15px] leading-tight font-normal tracking-[0.01em] text-[#F6F6F4] uppercase">
          {product.name}
        </h4>
        {badge}
      </div>
      <p className="mt-1.5 line-clamp-1 font-mono text-[11.5px] leading-[1.4] text-[rgba(246,246,244,0.72)]">
        {product.description}
      </p>
    </>
  );

  const cardClasses =
    "flex flex-col justify-between rounded-[14px] border border-[rgba(246,246,244,0.18)] bg-[rgba(246,246,244,0.08)] backdrop-blur-sm px-3 py-2 shadow-[inset_0_1px_2px_rgba(255,255,255,0.14),inset_0_-2px_6px_rgba(0,0,0,0.35),0_8px_20px_rgba(0,0,0,0.18)] transition-[border-color,background-color,box-shadow] duration-200 hover:border-[rgba(246,246,244,0.3)] hover:bg-[rgba(246,246,244,0.12)] md:rounded-[16px] md:px-[14px] md:py-[12px]";

  if (product.href) {
    return (
      <a
        href={product.href}
        target={isExternal ? "_blank" : undefined}
        rel={isExternal ? "noopener noreferrer" : undefined}
        className={cardClasses}
      >
        {inner}
      </a>
    );
  }

  return <article className={cardClasses}>{inner}</article>;
}

/**
 * About section — single-viewport obsidian glass container over the pink
 * twilight cloudscape, keeping the dusk city skyline exclusive to Contact.
 */
export function About() {
  const sectionRef = useRef<HTMLElement>(null);
  const [revealed, setRevealed] = useState(false);
  const [portrait, setPortrait] = useState<{ src: string | null; alt: string }>(
    aboutPortrait,
  );
  const [products, setProducts] = useState<BuiltProduct[]>(builtProducts);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    let active = true;
    void fetchPortfolioItems("about").then((rows) => {
      if (!active || rows.length === 0) return;
      const mapped = mapRowsToAboutData(rows);
      if (mapped.portrait) setPortrait(mapped.portrait);
      if (mapped.products.length > 0) setProducts(mapped.products);
    });
    return () => {
      active = false;
    };
  }, []);
  const tier = usePerformanceTier();
  const blurRadius =
    tier === "high"
      ? "blur(16px)"
      : tier === "balanced"
        ? "blur(8px)"
        : undefined;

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
      { root: getScrollContainer(), threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      id={SECTION_IDS.about}
      aria-labelledby="about-heading"
      className="relative flex min-h-[100vh] min-h-[100dvh] w-full items-center justify-center pt-[max(5.5rem,env(safe-area-inset-top))] pb-[max(3rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:py-10"
    >
      <Parallax3D depth={11} tilt={1.8} className="flex w-full justify-center">
        <m.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
          animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
          transition={{
            duration: prefersReducedMotion ? 0 : 0.85,
            ease: APPLE_EASE,
          }}
          style={
            blurRadius
              ? { WebkitBackdropFilter: blurRadius, backdropFilter: blurRadius }
              : undefined
          }
          className={cn(
            "w-[min(92vw,1140px)] rounded-[22px] border border-[rgba(246,246,244,0.22)] p-4 shadow-[inset_0_2px_4px_rgba(255,255,255,0.16),inset_0_-5px_12px_rgba(0,0,0,0.45),0_26px_64px_rgba(11,12,14,0.36),0_6px_16px_rgba(11,12,14,0.18)] sm:p-5 md:mt-[56px] md:rounded-[26px] md:p-[clamp(20px,3vw,32px)]",
            tier === "low"
              ? "bg-[rgba(11,12,14,0.92)]"
              : "bg-[rgba(11,12,14,0.72)]",
          )}
        >
          <div className="grid grid-cols-1 items-center gap-3.5 md:grid-cols-[28fr_72fr] md:gap-8 lg:gap-10">
            {/* Left Column (~28% on desktop) — Compact 4:5 portrait frame */}
            <div className="mx-auto w-full max-w-[126px] sm:max-w-[175px] md:mx-0 md:max-w-[232px]">
              <div
                data-portrait-placeholder="true"
                className={cn(
                  "relative aspect-[4/5] max-h-[155px] w-full overflow-hidden rounded-[14px] border border-[rgba(246,246,244,0.14)] bg-[#141518] sm:max-h-[215px] md:max-h-[290px] md:rounded-[16px]",
                  !portrait.src && "border-dashed",
                )}
              >
                {portrait.src ? (
                  <Image
                    src={getOptimizedMediaUrl(portrait.src, "image", 800)}
                    alt={portrait.alt}
                    fill
                    sizes="(max-width: 768px) 232px, 260px"
                    className="object-cover"
                    loading="lazy"
                    placeholder="blur"
                    blurDataURL={BLUR_PLACEHOLDER_DATA_URL}
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-5 text-center">
                    <span className="font-mono text-[10.5px] font-semibold tracking-[0.16em] text-[rgba(246,246,244,0.6)] uppercase">
                      Portrait
                    </span>
                    <span className="font-mono text-[10px] text-[rgba(246,246,244,0.38)]">
                      4:5 · data/site.ts
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column (~72% on desktop) — Story, Tools & Built Products */}
            <div className="flex min-w-0 flex-col gap-2.5 md:gap-5">
              {/* 1. Eyebrow & Headline */}
              <div className="flex flex-col gap-1 md:gap-1.5">
                <span className="font-mono text-[10px] font-semibold tracking-[0.1em] text-[rgba(246,246,244,0.65)] uppercase md:text-[11px]">
                  ABOUT US
                </span>
                <h2
                  id="about-heading"
                  className="font-condensed text-[clamp(1.45rem,3.2vw,2.75rem)] leading-[1.04] font-normal tracking-[-0.01em] text-[#F6F6F4] uppercase"
                >
                  <AnimatedText
                    segments="CRAFTING WITH CLARITY & INTENT"
                    level="word"
                  />
                </h2>
              </div>

              {/* 2. Concise Bio Paragraph */}
              <p className="max-w-[56ch] font-mono text-[0.78rem] leading-[1.45] text-[rgba(246,246,244,0.82)] sm:text-[0.85rem] md:text-[0.925rem] md:leading-[1.5]">
                We build at the intersection of technology, design, and
                curiosity—turning complex ideas into fast, thoughtful digital
                products and brand systems that feel as good to use as they
                look.
              </p>

              {/* 3. Tools Icon Strip */}
              <div className="flex flex-col gap-1.5 md:gap-2">
                <span className="font-mono text-[9.5px] font-semibold tracking-[0.14em] text-[rgba(246,246,244,0.55)] uppercase md:text-[10px]">
                  TOOLS &amp; STACK
                </span>
                <div className="flex flex-wrap gap-1.5 md:gap-[8px]">
                  {TOOLS_STACK.map(({ name, Icon }) => (
                    <span
                      key={name}
                      className="inline-flex items-center gap-1.5 rounded-[8px] border border-[rgba(246,246,244,0.12)] bg-[rgba(246,246,244,0.08)] px-2.5 py-1 font-mono text-[10.5px] font-medium text-[#F6F6F4] md:gap-2 md:rounded-[10px] md:px-[12px] md:py-[6px] md:text-[11.5px]"
                    >
                      <Icon
                        className="h-3.5 w-3.5 shrink-0 md:h-4 md:w-4"
                        aria-hidden="true"
                      />
                      <span>{name}</span>
                    </span>
                  ))}
                </div>
              </div>

              {/* 4. Products Built Mini-Cards */}
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(210px,100%),1fr))] gap-2 md:gap-[12px]">
                {products.slice(0, 3).map((product) => (
                  <ProductMiniCard key={product.id} product={product} />
                ))}
              </div>
            </div>
          </div>
        </m.div>
      </Parallax3D>
    </section>
  );
}
