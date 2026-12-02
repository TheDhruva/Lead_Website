"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { m } from "framer-motion";
import { ArrowUpRight } from "lucide-react";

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
import { cn } from "@/lib/utils";
import { useAudio } from "@/providers/audio-provider";
import type { Project } from "@/types";

interface GalleryItem extends Project {
  number: string;
}

const defaultGallery: GalleryItem[] = (() => {
  const flat: Project[] = [
    projectRows[0]!.website,
    projectRows[0]!.brands[1]!,
    projectRows[1]!.brands[0]!,
    projectRows[1]!.brands[1]!,
    projectRows[1]!.website,
    projectRows[0]!.brands[0]!,
    projectRows[2]!.website,
  ];
  const ordered = [
    flat[0],
    flat[2],
    flat[3],
    flat[4],
    flat[1],
    flat[5],
    flat[6],
  ] as Project[];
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
  prefersReducedMotion,
  isLowTier,
  restWeight,
  onDimensions,
  onActivate,
}: {
  project: GalleryItem;
  index: number;
  isHovered: boolean;
  isDesktopLayout: boolean;
  prefersReducedMotion: boolean;
  isLowTier: boolean;
  restWeight: number;
  onDimensions: (id: string, size: NaturalSize) => void;
  onActivate: (id: string | null) => void;
}) {
  const [naturalSize, setNaturalSize] = useState<NaturalSize | null>(null);
  const isExternal = Boolean(project.href?.startsWith("http"));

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
      {/* Unified hover/focus/tap control */}
      <button
        type="button"
        aria-label={`${project.title}. Expand project details.`}
        aria-expanded={isHovered}
        onFocus={() => onActivate(project.id)}
        onClick={() => onActivate(isHovered ? null : project.id)}
        className="absolute inset-0 z-20 h-full w-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#F6F6F4]/80 focus-visible:ring-inset"
      />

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
            isHovered ? "scale-100 opacity-100" : "scale-[1.03] opacity-85",
          )}
        />

        {/* Bottom dark gradient scrim + subtle top clay-glass inner rim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 shadow-[inset_0_2px_4px_rgba(255,255,255,0.26),inset_0_-6px_14px_rgba(0,0,0,0.45)]"
          style={{
            background:
              "linear-gradient(to top, rgba(11, 12, 14, 0.9) 0%, rgba(11, 12, 14, 0.34) 55%, rgba(255, 255, 255, 0.08) 100%)",
          }}
        />
      </div>

      {/* Top badge */}
      <div className="pointer-events-none relative z-10 flex items-center justify-between p-3.5 sm:p-4">
        <span
          className={cn(
            "rounded-full border border-white/20 px-2.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.12em] text-[#F6F6F4] uppercase",
            isLowTier ? "bg-black/65" : "bg-black/35 backdrop-blur-md",
          )}
        >
          {project.category}
        </span>
        <span className="font-mono text-[10.5px] font-semibold tracking-[0.12em] text-[#F6F6F4]/75 tabular-nums">
          {project.number}
        </span>
      </div>

      {/* Bottom editorial overlay */}
      <div className="pointer-events-none relative z-10 mt-auto flex flex-col justify-end p-4 sm:p-5">
        <h3 className="truncate font-condensed text-[clamp(1.05rem,1.6vw,1.5rem)] leading-[1.05] font-normal tracking-[-0.01em] text-[#F6F6F4] uppercase">
          {project.title}
        </h3>

        {/* Extra details smoothly reveal when hovered/expanded (GPU grid + opacity/transform) */}
        <div
          className={cn(
            "grid transition-[grid-template-rows,opacity] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            prefersReducedMotion ? "duration-0" : "duration-[420ms]",
            isHovered
              ? "mt-2 grid-rows-[1fr] opacity-100 delay-[90ms]"
              : "mt-0 grid-rows-[0fr] opacity-0 delay-0",
          )}
        >
          <div className="min-h-0 overflow-hidden">
            <p className="line-clamp-2 max-w-[40ch] font-mono text-[11.5px] leading-[1.45] text-[#F6F6F4]/80">
              {project.description}
            </p>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {project.tags.map((tag) => (
                  <span
                    key={tag}
                    className={cn(
                      "rounded-full border border-white/20 px-2 py-0.5 font-mono text-[9.5px] font-medium text-[#F6F6F4]/90",
                      isLowTier
                        ? "bg-white/15"
                        : "bg-white/10 backdrop-blur-sm",
                    )}
                  >
                    {tag}
                  </span>
                ))}
              </div>

              {project.href ? (
                <a
                  href={project.href}
                  target={isExternal ? "_blank" : undefined}
                  rel={isExternal ? "noopener noreferrer" : undefined}
                  onClick={(e) => e.stopPropagation()}
                  className={cn(
                    "relative z-30 inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-full bg-[#F6F6F4] px-3.5 py-1.5 font-mono text-[10px] font-semibold tracking-[0.08em] text-[#111111] uppercase transition-opacity duration-200 hover:opacity-85 lg:min-h-0 lg:px-3 lg:py-1",
                    isHovered ? "pointer-events-auto" : "pointer-events-none",
                  )}
                >
                  <span>VIEW</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </div>
        </div>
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

  useEffect(() => {
    let active = true;
    void fetchPortfolioItems("websites").then((rows) => {
      if (!active || rows.length === 0) return;
      const mapped = rows.map((row, idx) => ({
        ...mapRowToProject(row),
        number: String(idx + 1).padStart(2, "0"),
      }));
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
                      prefersReducedMotion={prefersReducedMotion}
                      isLowTier={isLowTier}
                      restWeight={siblingHovered ? 0.62 : restWeight}
                      onDimensions={handleDimensions}
                      onActivate={handleActivate}
                    />
                  );
                })}
              </div>
            );
          })}
        </m.div>
      </Parallax3D>
    </section>
  );
}
