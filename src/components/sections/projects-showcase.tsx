"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { m, useMotionValue, useTransform } from "framer-motion";
import { ArrowUpRight, X } from "lucide-react";
import { createPortal } from "react-dom";

import { Parallax3D } from "@/components/motion/parallax-3d";
import { MEDIA_DESKTOP } from "@/constants/breakpoints";
import { projectRows } from "@/data";
import { useCinematicSection } from "@/hooks/use-cinematic-section";
import { useMediaQuery } from "@/hooks/use-media-query";
import { usePerformanceTier } from "@/hooks/use-performance-tier";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useSectionEnterSound } from "@/hooks/use-section-enter-sound";
import { getOptimizedMediaUrl } from "@/lib/cloudinary";
import {
  type PortfolioItemRow,
  fetchPortfolioItems,
  mapRowToProject,
} from "@/lib/portfolio-items";
import { getOffsetInScrollContainer } from "@/lib/scroll/scroll-container";
import { lockScrollPanel, unlockScrollPanel } from "@/lib/scroll/scroll-lock";
import { subscribeScrollMotion } from "@/lib/scroll/scroll-motion-engine";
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
        "group relative flex min-h-[210px] min-w-0 flex-col overflow-hidden rounded-[24px] p-[4px] sm:min-h-[230px] lg:min-h-0",
        isLowTier ? "clay-glass--lite" : "clay-glass",
        "transition-[flex-grow,border-color,box-shadow,background-color] duration-[550ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
        isHovered &&
          "z-[2] border-white/85 bg-[rgba(244,249,255,0.78)] shadow-[inset_0_1px_2px_rgba(255,255,255,0.85),inset_0_-6px_14px_rgba(15,23,42,0.10),0_24px_52px_rgba(15,23,42,0.20)]",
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

      {/* Native-resolution-locked image stage with thin claymorphed inner rim */}
      <div className="absolute inset-[4px] flex items-center justify-center overflow-hidden rounded-[20px] bg-[#0B0C0E]">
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

        {/* Lighter bottom gradient scrim + subtle claymorphed inner rim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 shadow-[inset_0_2px_4px_rgba(255,255,255,0.26),inset_0_-4px_10px_rgba(0,0,0,0.38)]"
          style={{
            background:
              "linear-gradient(to top, rgba(11, 12, 14, 0.78) 0%, rgba(11, 12, 14, 0.28) 38%, rgba(11, 12, 14, 0) 64%)",
          }}
        />
      </div>

      {/* Bottom editorial overlay — Headline wraps cleanly instead of truncating */}
      <div className="pointer-events-none relative z-10 mt-auto flex items-end justify-between gap-2.5 p-3.5 sm:p-4">
        <h3 className="min-w-0 line-clamp-2 font-condensed text-[clamp(0.95rem,1.25vw,1.25rem)] leading-[1.06] font-normal tracking-[-0.01em] text-[#F6F6F4] uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
          {project.title}
        </h3>

        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#12151A] px-3 py-1 font-sans text-[10px] font-semibold tracking-[0.08em] text-[#F8FAFC] uppercase shadow-[0_4px_14px_rgba(15,23,42,0.22)] transition-[transform,background-color] duration-200 group-hover:scale-105 group-hover:bg-[#2E6F40]">
          <span>VIEW</span>
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}

interface ProjectsShowcaseProps {
  initialRows?: PortfolioItemRow[];
  serverLoaded?: boolean;
}

export function ProjectsShowcase({
  initialRows,
  serverLoaded = false,
}: ProjectsShowcaseProps = {}) {
  const ref = useRef<HTMLElement>(null);
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>(() => {
    if (initialRows && initialRows.length > 0) {
      return sortLinkedFirst(initialRows.map(mapRowToProject)).map(
        (project, idx) => ({
          ...project,
          number: String(idx + 1).padStart(2, "0"),
        }),
      );
    }
    return defaultGallery;
  });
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

  const disableShowcaseMotion =
    prefersReducedMotion || isLowTier || !isDesktopLayout;
  const enterProgress = useMotionValue(disableShowcaseMotion ? 1 : 0);
  const headingX = useTransform(enterProgress, [0, 1], [100, 0]);
  const headingOpacity = useTransform(enterProgress, [0, 0.35, 1], [0, 0.7, 1]);
  const col0X = useTransform(enterProgress, [0, 0.78, 1], [180, 0, 0]);
  const col0Opacity = useTransform(
    enterProgress,
    [0, 0.35, 0.85, 1],
    [0, 0.65, 1, 1],
  );
  const col1X = useTransform(enterProgress, [0.1, 0.88, 1], [220, 0, 0]);
  const col1Opacity = useTransform(
    enterProgress,
    [0.1, 0.45, 0.92, 1],
    [0, 0.6, 1, 1],
  );
  const col2X = useTransform(enterProgress, [0.2, 1], [260, 0]);
  const col2Opacity = useTransform(enterProgress, [0.2, 0.55, 1], [0, 0.55, 1]);
  const colMotions = [
    { x: col0X, opacity: col0Opacity },
    { x: col1X, opacity: col1Opacity },
    { x: col2X, opacity: col2Opacity },
  ];

  useEffect(() => {
    if (disableShowcaseMotion) {
      enterProgress.set(1);
      return;
    }

    const measure = () => {
      const projEl = ref.current;
      const vidEl = document.getElementById("video");
      if (!projEl) return null;
      const end = getOffsetInScrollContainer(projEl);
      const start = vidEl
        ? getOffsetInScrollContainer(vidEl)
        : Math.max(0, end - window.innerHeight);
      return {
        start,
        span: Math.max(100, end - start),
      };
    };

    let bounds = measure();
    const refreshBounds = () => {
      bounds = measure();
    };
    const mainEl = document.getElementById("main-content");
    let resizeObserver: ResizeObserver | null = null;
    if (mainEl && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(refreshBounds);
      resizeObserver.observe(mainEl);
    }
    window.addEventListener("resize", refreshBounds);
    window.addEventListener("orientationchange", refreshBounds);

    const unsub = subscribeScrollMotion((next) => {
      if (!bounds) {
        enterProgress.set(1);
        return;
      }
      const raw = (next.scroll - bounds.start) / bounds.span;
      const clamped = raw < 0 ? 0 : raw > 1 ? 1 : raw;
      // Reveal right-to-left once the tree wipe passes 50%
      const shifted = clamped <= 0.5 ? 0 : (clamped - 0.5) / 0.5;
      const eased = 1 - Math.pow(1 - shifted, 3);
      enterProgress.set(eased);
    });

    return () => {
      unsub();
      resizeObserver?.disconnect();
      window.removeEventListener("resize", refreshBounds);
      window.removeEventListener("orientationchange", refreshBounds);
    };
  }, [disableShowcaseMotion, enterProgress]);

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
    if (serverLoaded) return;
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
  }, [serverLoaded]);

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
      className="section-frame section-tone-projects relative flex !h-auto !min-h-[100dvh] !max-h-none flex-col items-center justify-center overflow-x-clip px-4 pt-[max(clamp(84px,11vh,120px),env(safe-area-inset-top))] pb-10 lg:block lg:min-h-[145dvh] lg:px-0 lg:pt-0 lg:pb-0"
      aria-labelledby="projects-heading"
    >
      <div className="flex w-full flex-col items-center lg:sticky lg:top-0 lg:min-h-[100dvh] lg:justify-center lg:overflow-x-clip lg:px-4 lg:pt-[max(clamp(84px,11vh,120px),env(safe-area-inset-top))] lg:pb-10">
        <Parallax3D
          depth={10}
          tilt={1.8}
          className="flex w-full flex-col items-center"
        >
          <m.header
            style={
              disableShowcaseMotion
                ? undefined
                : { x: headingX, opacity: headingOpacity }
            }
            className="mb-5 w-full text-center md:mb-6"
          >
            <h2
              id="projects-heading"
              className="font-condensed text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] font-normal tracking-[-0.02em] text-[#12151A] uppercase"
            >
              PROJECTS
            </h2>
          </m.header>

          {/* Rectangular Imaginary Canvas — single-viewport bento grid where cards expand/shrink on hover */}
          <div
            onMouseLeave={() => {
              if (isDesktopLayout) setHoveredId(null);
            }}
            className="flex h-auto w-[min(94vw,1160px)] flex-col gap-3.5 md:gap-4 lg:h-[min(64vh,560px)] lg:flex-row lg:gap-5"
          >
            {columns.map((colItems, colIdx) => {
              const colHasHover = colItems.some(
                (item) => item.id === hoveredId,
              );
              const colFlex = hoveredId ? (colHasHover ? 1.85 : 0.78) : 1;

              const colMotion = colMotions[colIdx] ?? colMotions[0]!;

              return (
                <m.div
                  key={colIdx}
                  style={{
                    ...(disableShowcaseMotion ? {} : colMotion),
                    ...(isDesktopLayout
                      ? {
                          flexGrow: colFlex,
                          flexShrink: 1,
                          flexBasis: 0,
                        }
                      : {}),
                  }}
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
                </m.div>
              );
            })}
          </div>
        </Parallax3D>
      </div>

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
