"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { m } from "framer-motion";
import { ArrowUpRight, X } from "lucide-react";
import { createPortal } from "react-dom";

import { AnimatedText } from "@/components/motion/animated-text";
import { Parallax3D } from "@/components/motion/parallax-3d";
import { MEDIA_DESKTOP } from "@/constants/breakpoints";
import { projectRows } from "@/data";
import { useCinematicSection } from "@/hooks/use-cinematic-section";
import { useMediaQuery } from "@/hooks/use-media-query";
import { usePerformanceTier } from "@/hooks/use-performance-tier";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useSectionEnterSound } from "@/hooks/use-section-enter-sound";
import { getOptimizedMediaUrl } from "@/lib/cloudinary";
import { fetchPortfolioItems, mapRowToProject } from "@/lib/portfolio-items";
import { getScrollContainer } from "@/lib/scroll/scroll-container";
import { lockScrollPanel, unlockScrollPanel } from "@/lib/scroll/scroll-lock";
import { cn } from "@/lib/utils";
import { useAudio } from "@/providers/audio-provider";
import type { Project } from "@/types";

interface GalleryItem extends Project {
  number: string;
}

function hasWebsiteLink(href?: string): boolean {
  return Boolean(href && /^https?:\/\//i.test(href));
}

function sortLinkedFirst<T extends { href?: string }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => Number(hasWebsiteLink(b.href)) - Number(hasWebsiteLink(a.href)),
  );
}

const defaultGallery: GalleryItem[] = (() => {
  const ordered: Project[] = sortLinkedFirst([
    projectRows[0]!.website,
    projectRows[1]!.website,
    projectRows[2]!.website,
    projectRows[1]!.brands[1]!,
    projectRows[0]!.brands[0]!,
    projectRows[0]!.brands[1]!,
    projectRows[1]!.brands[0]!,
  ]);
  return ordered.map((p, i) => ({
    ...p,
    number: String(i + 1).padStart(2, "0"),
  }));
})();

function buildColumns(items: GalleryItem[]): GalleryItem[][] {
  if (items.length <= 2) return [items];
  const cols: GalleryItem[][] = [[], [], []];
  items.forEach((item, idx) => {
    cols[Math.floor(idx / 2) % 3]!.push(item);
  });
  return cols.filter((col) => col.length > 0);
}

const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

interface NaturalSize {
  width: number;
  height: number;
}

function BentoAccordionCard({
  project,
  index,
  isHovered,
  isDesktopLayout,
  isLowTier,
  restWeight,
  onDimensions,
  onActivate,
  onOpenLightbox,
}: {
  project: GalleryItem;
  index: number;
  isHovered: boolean;
  isDesktopLayout: boolean;
  isLowTier: boolean;
  restWeight: number;
  onDimensions: (id: string, size: NaturalSize) => void;
  onActivate: (id: string | null) => void;
  onOpenLightbox: (project: GalleryItem) => void;
}) {
  const [naturalSize, setNaturalSize] = useState<NaturalSize | null>(null);
  const hasWebsiteLink = Boolean(
    project.href && /^https?:\/\//i.test(project.href),
  );

  const handleImageLoad = useCallback(
    (event: React.SyntheticEvent<HTMLImageElement>) => {
      const img = event.currentTarget;
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        const size = { width: img.naturalWidth, height: img.naturalHeight };
        setNaturalSize(size);
        onDimensions(project.id, size);
      }
    },
    [onDimensions, project.id],
  );

  return (
    <article
      onMouseEnter={() => {
        if (isDesktopLayout) onActivate(project.id);
      }}
      style={
        isDesktopLayout
          ? {
              flexGrow: isHovered ? 2.4 : restWeight,
              flexShrink: 1,
              flexBasis: 0,
            }
          : undefined
      }
      className={cn(
        "group relative flex min-h-[210px] min-w-0 flex-col overflow-hidden rounded-[26px] border-[1.5px] border-[rgba(246,246,244,0.26)] p-[7px] shadow-[inset_0_2px_4px_rgba(255,255,255,0.22),inset_0_-5px_12px_rgba(0,0,0,0.55),0_22px_52px_rgba(24,6,12,0.34),0_6px_14px_rgba(24,6,12,0.18)] sm:min-h-[230px] lg:min-h-0",
        isLowTier
          ? "bg-[rgba(46,12,20,0.92)]"
          : "bg-[rgba(46,12,20,0.70)] backdrop-blur-xl",
        "transition-[flex-grow,border-color,box-shadow] duration-[550ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
        isHovered &&
          "z-[2] border-[rgba(246,246,244,0.44)] shadow-[inset_0_2px_5px_rgba(255,255,255,0.30),inset_0_-6px_14px_rgba(0,0,0,0.62),0_28px_68px_rgba(24,6,12,0.44)]",
      )}
    >
      {/* Entire card is clickable: external link opens website, otherwise opens enlarged image */}
      {hasWebsiteLink ? (
        <a
          href={project.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`View ${project.title} website`}
          onFocus={() => onActivate(project.id)}
          className="absolute inset-0 z-20 h-full w-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#F6F6F4]/80 focus-visible:ring-inset"
        />
      ) : (
        <button
          type="button"
          aria-label={`Enlarge ${project.title} image`}
          onFocus={() => onActivate(project.id)}
          onClick={() => onOpenLightbox(project)}
          className="absolute inset-0 z-20 h-full w-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#F6F6F4]/80 focus-visible:ring-inset"
        />
      )}

      {/* Native-resolution-locked image stage nested inside Clay-Glass bezel */}
      <div className="absolute inset-[7px] flex items-center justify-center overflow-hidden rounded-[19px] bg-[#0B0C0E]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={getOptimizedMediaUrl(project.image, "image", 1400)}
          alt={project.imageAlt}
          width={1400}
          height={900}
          onLoad={handleImageLoad}
          loading={index <= 1 ? "eager" : "lazy"}
          decoding="async"
          style={{
            maxWidth: naturalSize ? `${naturalSize.width}px` : "100%",
            maxHeight: naturalSize ? `${naturalSize.height}px` : "100%",
          }}
          className={cn(
            "h-full w-full object-cover transition-[opacity,transform] duration-[550ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            project.variant === "website" ? "object-top" : "object-center",
            isHovered ? "scale-100 opacity-100" : "scale-[1.03] opacity-90",
          )}
        />

        {/* Bottom dark gradient scrim + subtle top clay-glass inner rim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 shadow-[inset_0_2px_4px_rgba(255,255,255,0.26),inset_0_-6px_14px_rgba(0,0,0,0.45)]"
          style={{
            background:
              "linear-gradient(to top, rgba(11, 12, 14, 0.92) 0%, rgba(11, 12, 14, 0.36) 52%, rgba(255, 255, 255, 0.06) 100%)",
          }}
        />
      </div>

      {/* Bottom editorial overlay — Headline + View button always clear */}
      <div className="pointer-events-none relative z-10 mt-auto flex items-end justify-between gap-3 p-4 sm:p-5">
        <h3 className="min-w-0 truncate font-condensed text-[clamp(1.1rem,1.6vw,1.5rem)] leading-[1.05] font-normal tracking-[-0.01em] text-[#F6F6F4] uppercase drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]">
          {project.title}
        </h3>

        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F6F6F4] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.08em] text-[#111111] uppercase shadow-[0_4px_14px_rgba(0,0,0,0.35)] transition-transform duration-200 group-hover:scale-105">
          <span>VIEW</span>
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}

export function WebsitesShowcase() {
  const ref = useRef<HTMLElement>(null);
  const [galleryItems, setGalleryItems] =
    useState<GalleryItem[]>(defaultGallery);
  const [revealed, setRevealed] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [lightboxProject, setLightboxProject] = useState<GalleryItem | null>(
    null,
  );
  const lightboxCloseRef = useRef<HTMLButtonElement>(null);
  const [dimensions, setDimensions] = useState<Record<string, NaturalSize>>({});
  const isDesktopLayout = useMediaQuery(MEDIA_DESKTOP);
  const prefersReducedMotion = useReducedMotion();
  const tier = usePerformanceTier();
  const isLowTier = tier === "low";
  const { play } = useAudio();
  const playRef = useRef(play);

  useCinematicSection(ref, "projects");
  useSectionEnterSound(ref, "service-expand");

  useEffect(() => {
    playRef.current = play;
  });

  useEffect(() => {
    const el = ref.current;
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

  const handleDimensions = useCallback((id: string, size: NaturalSize) => {
    setDimensions((prev) => {
      const existing = prev[id];
      if (
        existing &&
        existing.width === size.width &&
        existing.height === size.height
      ) {
        return prev;
      }
      return { ...prev, [id]: size };
    });
  }, []);

  const handleActivate = useCallback((id: string | null) => {
    setHoveredId((prev) => {
      if (id && prev !== id) {
        playRef.current("service-expand");
      }
      return id;
    });
  }, []);

  const handleOpenLightbox = useCallback((project: GalleryItem) => {
    playRef.current("ui-click");
    setLightboxProject(project);
  }, []);

  useEffect(() => {
    if (!lightboxProject) return;
    lockScrollPanel();
    const prevFocus = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => {
      lightboxCloseRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setLightboxProject(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKeyDown);
      unlockScrollPanel();
      prevFocus?.focus?.();
    };
  }, [lightboxProject]);

  useEffect(() => {
    let active = true;
    void fetchPortfolioItems("websites").then((rows) => {
      if (!active || rows.length === 0) return;
      const mapped = sortLinkedFirst(rows.map(mapRowToProject)).map(
        (project, idx) => ({
          ...project,
          number: String(idx + 1).padStart(2, "0"),
        }),
      );
      setGalleryItems(mapped);
    });
    return () => {
      active = false;
    };
  }, []);

  const columns = useMemo(() => buildColumns(galleryItems), [galleryItems]);

  // Compute resting flex weight from each PNG's natural aspect ratio (height / width)
  const restWeights = useMemo(() => {
    const weights: Record<string, number> = {};
    galleryItems.forEach((item, idx) => {
      const size = dimensions[item.id];
      if (size && size.width > 0) {
        const ratio = size.height / size.width;
        // Clamp so cards stay balanced inside the single-viewport rectangular canvas
        weights[item.id] = Math.min(1.65, Math.max(0.65, ratio));
      } else {
        // Subtle staggered bento rhythm before/when square images load
        weights[item.id] = idx % 2 === 0 ? 0.85 : 1.15;
      }
    });
    return weights;
  }, [dimensions, galleryItems]);

  return (
    <section
      ref={ref}
      id="projects"
      className="section-frame section-tone-projects relative flex !h-auto !min-h-[100dvh] !max-h-none flex-col items-center justify-center overflow-x-clip px-4 pt-[max(5rem,var(--nav-safe-top))] pb-10 lg:h-[100dvh] lg:overflow-hidden"
      aria-labelledby="projects-heading"
    >
      <Parallax3D
        depth={10}
        tilt={1.8}
        className="flex w-full flex-col items-center"
      >
        <m.header
          initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
          animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
          transition={{
            duration: prefersReducedMotion ? 0 : 0.8,
            ease: APPLE_EASE,
          }}
          className="mb-5 w-full text-center md:mb-6"
        >
          <h2
            id="projects-heading"
            className="font-condensed text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] font-normal tracking-[-0.01em] text-[#111111] uppercase"
          >
            <AnimatedText segments="WEBSITES" level="word" />
          </h2>
        </m.header>

        {/* Rectangular Imaginary Canvas — single-viewport bento grid where cards expand/shrink on hover */}
        <m.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
          animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
          transition={{
            duration: prefersReducedMotion ? 0 : 0.85,
            delay: prefersReducedMotion ? 0 : 0.1,
            ease: APPLE_EASE,
          }}
          onMouseLeave={() => {
            if (isDesktopLayout) setHoveredId(null);
          }}
          className="flex h-auto w-[min(94vw,1160px)] flex-col gap-3.5 md:gap-4 lg:h-[min(64vh,560px)] lg:flex-row lg:gap-5"
        >
          {columns.map((colItems, colIdx) => {
            const colHasHover = colItems.some((item) => item.id === hoveredId);
            const colFlex = hoveredId ? (colHasHover ? 1.85 : 0.78) : 1;

            return (
              <div
                key={colIdx}
                style={
                  isDesktopLayout
                    ? {
                        flexGrow: colFlex,
                        flexShrink: 1,
                        flexBasis: 0,
                      }
                    : undefined
                }
                className="flex min-h-0 min-w-0 flex-col gap-3.5 transition-[flex-grow] duration-[550ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:grid sm:grid-cols-2 md:gap-4 lg:flex lg:flex-col lg:gap-5"
              >
                {colItems.map((project, itemOffset) => {
                  const isHovered = hoveredId === project.id;
                  const siblingHovered = colHasHover && !isHovered;
                  const restWeight = restWeights[project.id] ?? 1;

                  return (
                    <BentoAccordionCard
                      key={project.id}
                      project={project}
                      index={colIdx * 2 + itemOffset}
                      isHovered={isHovered}
                      isDesktopLayout={isDesktopLayout}
                      isLowTier={isLowTier}
                      restWeight={siblingHovered ? 0.62 : restWeight}
                      onDimensions={handleDimensions}
                      onActivate={handleActivate}
                      onOpenLightbox={handleOpenLightbox}
                    />
                  );
                })}
              </div>
            );
          })}
        </m.div>
      </Parallax3D>

      {lightboxProject && typeof document !== "undefined"
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={lightboxProject.title}
              className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-8"
            >
              <button
                type="button"
                aria-label="Close enlarged image"
                onClick={() => setLightboxProject(null)}
                style={
                  !isLowTier
                    ? {
                        WebkitBackdropFilter: "blur(12px)",
                        backdropFilter: "blur(12px)",
                      }
                    : undefined
                }
                className={cn(
                  "absolute inset-0 cursor-default",
                  isLowTier ? "bg-black/90" : "bg-black/80",
                )}
              />
              <div className="relative z-10 flex max-h-[90dvh] max-w-[92vw] flex-col items-center gap-3">
                <button
                  ref={lightboxCloseRef}
                  type="button"
                  aria-label="Close"
                  onClick={() => setLightboxProject(null)}
                  className="inline-flex h-10 w-10 cursor-pointer items-center justify-center self-end rounded-full border border-white/25 bg-black/60 text-[#F6F6F4] transition-colors hover:bg-black/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6F6F4]/80"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
                <div className="overflow-hidden rounded-[22px] border border-[rgba(246,246,244,0.24)] bg-[#0B0C0E] p-1.5 shadow-[0_28px_80px_rgba(0,0,0,0.65)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getOptimizedMediaUrl(
                      lightboxProject.image,
                      "image",
                      1800,
                    )}
                    alt={lightboxProject.imageAlt}
                    className="max-h-[75dvh] w-auto max-w-[88vw] rounded-[16px] object-contain"
                  />
                </div>
                <p className="font-condensed text-lg tracking-wide text-[#F6F6F4] uppercase sm:text-xl">
                  {lightboxProject.title}
                </p>
              </div>
            </div>,
            document.body,
          )
        : null}
    </section>
  );
}
