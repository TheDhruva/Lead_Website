"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

import { m } from "framer-motion";

import { AnimatedText } from "@/components/motion/animated-text";
import { Parallax3D } from "@/components/motion/parallax-3d";
import { Container } from "@/components/ui/container";
import { MEDIA_DESKTOP } from "@/constants/breakpoints";
import { services } from "@/data";
import { useCinematicSection } from "@/hooks/use-cinematic-section";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { BLUR_PLACEHOLDER_DATA_URL } from "@/lib/media/image-placeholder";
import { getScrollContainer } from "@/lib/scroll/scroll-container";
import { cn } from "@/lib/utils";
import { useAudio } from "@/providers/audio-provider";

type Service = (typeof services)[number];

/**
 * Desktop accordion panel — ONE semantic active state drives geometry
 * (flex-grow) and content (opacity/translate) together, so text can
 * never float apart from its card. CSS owns the transitions; React
 * owns the state. Fully reversible in every direction.
 */
function ServicePanel({
  service,
  isActive,
  index,
  revealed,
  prefersReducedMotion,
  onActivate,
}: {
  service: Service;
  isActive: boolean;
  index: number;
  revealed: boolean;
  prefersReducedMotion: boolean;
  /** Fired on hover/focus/click — parent holds the canonical state. */
  onActivate: (id: string) => void;
}) {
  return (
    <m.article
      onMouseEnter={() => onActivate(service.id)}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 28 }}
      animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
      transition={{
        duration: prefersReducedMotion ? 0 : 0.75,
        delay: prefersReducedMotion ? 0 : revealed ? 0.12 + index * 0.07 : 0,
        ease: [0.22, 1, 0.36, 1],
      }}
      style={{ flexGrow: isActive ? 3.2 : 1 }}
      className={cn(
        "service-acc group relative flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[24px] border-[1.5px] border-[rgba(255,255,255,0.42)] bg-[rgba(11,12,14,0.68)] backdrop-blur-xl",
        "shadow-[inset_0_3px_6px_rgba(255,255,255,0.34),inset_0_-6px_14px_rgba(0,0,0,0.55),0_20px_48px_rgba(11,12,14,0.28),0_6px_14px_rgba(11,12,14,0.14)]",
        "transition-[flex-grow,border-color,box-shadow] duration-[550ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
        "focus-within:ring-2 focus-within:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background-secondary)]",
        "hover:z-[1] hover:border-[rgba(255,255,255,0.56)] hover:shadow-[inset_0_3px_7px_rgba(255,255,255,0.42),inset_0_-6px_16px_rgba(0,0,0,0.6),0_26px_60px_rgba(11,12,14,0.34)]",
        "focus-within:z-[1] focus-within:border-[rgba(255,255,255,0.56)]",
        isActive &&
          "z-[1] border-[rgba(255,255,255,0.56)] shadow-[inset_0_3px_7px_rgba(255,255,255,0.42),inset_0_-6px_16px_rgba(0,0,0,0.6),0_26px_60px_rgba(11,12,14,0.34)]",
      )}
    >
      {/* keyboard + touch control — focusing/selecting joins the same
          active-service path as hover (visual + sound unified) */}
      <button
        type="button"
        aria-label={`${service.title}. Select to expand.`}
        aria-expanded={isActive}
        onFocus={() => onActivate(service.id)}
        onClick={() => onActivate(service.id)}
        className="absolute inset-0 z-20 h-full w-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      />
      {/* image — dimmer and quieter when inactive */}
      <div className="absolute inset-0 overflow-hidden">
        <div
          className={cn(
            "service-acc__media absolute inset-0 transition-opacity duration-500 ease-out motion-reduce:transition-none",
            isActive ? "opacity-90" : "opacity-35",
          )}
        >
          <Image
            src={service.image}
            alt={service.imageAlt}
            fill
            sizes="(max-width: 1024px) 33vw, 55vw"
            className="object-cover object-center"
            loading="lazy"
            placeholder="blur"
            blurDataURL={BLUR_PLACEHOLDER_DATA_URL}
          />
        </div>
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to top, rgba(11,12,14,0.88) 0%, rgba(11,12,14,0.38) 55%, rgba(255,255,255,0.12) 100%)",
          }}
        />
      </div>

      {/* quiet state — centered title only, clearly secondary */}
      <div
        className={cn(
          "relative z-10 flex h-full min-h-0 flex-col items-center justify-center p-4 text-center transition-opacity duration-300 ease-out motion-reduce:transition-none md:p-5",
          isActive ? "pointer-events-none opacity-0" : "opacity-100",
        )}
        aria-hidden="true"
      >
        <h3 className="font-headline-lg text-[18px] leading-[1.05] font-extrabold tracking-[-0.02em] text-white/95 md:text-[19px]">
          {service.title.toUpperCase()}
        </h3>
      </div>

      {/* focal state — fixed min-width text container prevents mid-resize reflow; 160ms delayed content fade-slide */}
      <div
        className={cn(
          "service-acc__focal relative z-10 flex h-full min-h-0 flex-col justify-end p-4 md:p-6 lg:p-7",
          isActive ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        aria-hidden="true"
      >
        <div className="min-w-[300px] lg:min-w-[380px]">
          <h3
            className={cn(
              "max-w-[22rem] font-headline-lg text-[clamp(2.2rem,3.5vw,4rem)] leading-[0.95] font-extrabold tracking-[-0.02em] text-balance text-white transition-[opacity,transform] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              isActive
                ? "translate-y-0 opacity-100 delay-[80ms]"
                : "translate-y-2 opacity-0",
            )}
          >
            {service.title}
          </h3>
          <div
            className={cn(
              "transition-[opacity,transform] duration-450 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              isActive
                ? "translate-y-0 opacity-100 delay-[160ms]"
                : "translate-y-[10px] opacity-0",
            )}
          >
            <p className="mt-3 max-w-[28rem] font-body-md text-[16px] leading-[1.5] font-medium text-white/90">
              {service.approach}
            </p>
            <ul className="mt-4 border-t border-white/15">
              {service.focus.map((tag) => (
                <li
                  key={tag}
                  className="border-b border-white/15 py-2 font-sans text-[11px] font-medium tracking-[0.04em] text-white/80"
                >
                  {tag}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </m.article>
  );
}

/**
 * Mobile — vertical stack with scroll-spy activation.
 * The card nearest the viewport center expands as the user scrolls —
 * no tap required. Tapping still toggles explicitly (keyboard/touch
 * control). One IntersectionObserver on the scroll container: no scroll
 * listeners, no RAF, no per-frame work.
 *
 * Ownership rule: an explicit tap wins for ~700ms — spy writes inside
 * the hold window are dropped so the observer can never immediately
 * undo the interaction. One timestamp ref, no timers.
 */
function MobileStack({
  activeId,
  onActiveChange,
  onExplicitChange,
}: {
  activeId: string | null;
  onActiveChange: (id: string | null) => void;
  onExplicitChange: (id: string | null) => void;
}) {
  const stackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stack = stackRef.current;
    const scrollContainer = getScrollContainer();
    if (!stack || !scrollContainer) return;

    const visibility = new Map<Element, boolean>();
    const observer = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          visibility.set(entry.target, entry.isIntersecting);
        }

        // Observer-supplied geometry only: entry.boundingClientRect and
        // rootBounds arrive with the callback — no getBoundingClientRect()
        // forced layout inside the hot path.
        const sample = entries[entries.length - 1];
        const rootBounds =
          sample?.rootBounds ??
          (typeof obs.root === "object" && obs.root instanceof Element
            ? obs.root.getBoundingClientRect()
            : null);
        if (!rootBounds) return;
        const rootCenter = rootBounds.top + rootBounds.height / 2;
        let nearestId: string | null = null;
        let nearestDistance = Number.POSITIVE_INFINITY;

        stack
          .querySelectorAll<HTMLElement>("[data-service-id]")
          .forEach((card) => {
            if (!visibility.get(card)) return;
            const known = entries.find((e) => e.target === card);
            const rect =
              known?.boundingClientRect ?? card.getBoundingClientRect();
            const distance = Math.abs(rect.top + rect.height / 2 - rootCenter);
            if (distance < nearestDistance) {
              nearestId = card.dataset.serviceId ?? null;
              nearestDistance = distance;
            }
          });

        onActiveChange(nearestId);
      },
      {
        root: scrollContainer,
        rootMargin: "-35% 0px -35% 0px",
        threshold: [0, 0.25, 0.5, 0.75, 1],
      },
    );

    stack.querySelectorAll<HTMLElement>("[data-service-id]").forEach((card) => {
      visibility.set(card, false);
      observer.observe(card);
    });

    return () => observer.disconnect();
  }, [onActiveChange]);

  return (
    <div ref={stackRef} className="flex flex-col gap-4">
      {services.map((service) => {
        const isExpanded = activeId === service.id;
        const panelId = `service-panel-${service.id}`;
        const buttonId = `service-button-${service.id}`;
        return (
          <div
            key={service.id}
            data-service-id={service.id}
            className={cn(
              "relative overflow-hidden rounded-[22px] border-[1.5px] border-[rgba(255,255,255,0.42)] bg-[rgba(11,12,14,0.7)] backdrop-blur-xl shadow-[inset_0_3px_6px_rgba(255,255,255,0.32),inset_0_-6px_14px_rgba(0,0,0,0.52),0_16px_38px_rgba(11,12,14,0.24)]",
              isExpanded &&
                "border-[rgba(255,255,255,0.56)] shadow-[inset_0_3px_7px_rgba(255,255,255,0.4),inset_0_-6px_16px_rgba(0,0,0,0.58),0_22px_52px_rgba(11,12,14,0.32)]",
            )}
          >
            <button
              type="button"
              id={buttonId}
              aria-expanded={isExpanded}
              aria-controls={panelId}
              onClick={() =>
                onExplicitChange(activeId === service.id ? null : service.id)
              }
              className="relative block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <span className="relative block min-h-[132px] w-full overflow-hidden">
                <Image
                  src={service.image}
                  alt=""
                  aria-hidden
                  fill
                  sizes="100vw"
                  className="object-cover"
                  loading="lazy"
                  placeholder="blur"
                  blurDataURL={BLUR_PLACEHOLDER_DATA_URL}
                />
                <span
                  aria-hidden
                  className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/10"
                />
                <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
                  <span className="font-headline-lg text-[24px] leading-[0.95] font-extrabold tracking-[-0.02em] text-white">
                    {service.title.toUpperCase()}
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/25 text-white transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
                      isExpanded && "rotate-45",
                    )}
                  >
                    <svg
                      viewBox="0 0 16 16"
                      className="h-3.5 w-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.75}
                      strokeLinecap="round"
                    >
                      <path d="M8 3v10M3 8h10" />
                    </svg>
                  </span>
                </span>
              </span>
            </button>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              className={cn(
                "grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
                isExpanded
                  ? "grid-rows-[1fr] opacity-100"
                  : "grid-rows-[0fr] opacity-0",
              )}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="px-5 pt-2 pb-5">
                  <p className="max-w-[26rem] text-[15px] leading-[1.5] font-medium text-white/85">
                    {service.approach}
                  </p>
                  <ul className="mt-4 border-t border-white/15">
                    {service.focus.map((t) => (
                      <li
                        key={t}
                        className="border-b border-white/15 py-2 font-sans text-[11px] font-medium tracking-[0.04em] text-white/80"
                      >
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Services() {
  const sectionRef = useRef<HTMLElement>(null);
  const [revealed, setRevealed] = useState(false);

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
      { root: getScrollContainer(), threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useCinematicSection(sectionRef, "services");
  const { play } = useAudio();
  // Canonical active service — desktop hover/focus/click and the
  // mobile scroll-spy/tap all read and write this ONE state, so both
  // breakpoints (and sound) can never disagree.
  const [activeId, setActiveId] = useState<string | null>(null);
  // Breakpoint-gated subtrees (matches lg:, same as Hero/Video/Projects
  // and the floating nav): only the visible layout mounts, so the hidden
  // breakpoint's next/image set never requests. Client-only section
  // (ssr:false), so matchMedia is correct on first paint — no SSR
  // mismatch. The 768–1023px band renders the mobile stack, keeping one
  // design language across the whole tablet range.
  const isDesktopLayout = useMediaQuery(MEDIA_DESKTOP);
  const prefersReducedMotion = useReducedMotion();
  const mountedRef = useRef(false);
  // Explicit-tap hold: spy writes older than this timestamp are dropped.
  const spyHoldUntilRef = useRef(0);

  // Scroll-spy path — ignored inside an explicit-tap hold window.
  // Stable identity: MobileStack's observer effect subscribes once.
  const handleSpyChange = useCallback((id: string | null) => {
    if (Date.now() < spyHoldUntilRef.current) return;
    setActiveId(id);
  }, []);

  // Explicit tap path — commits immediately and pins ownership ~700ms.
  const handleExplicitChange = useCallback((id: string | null) => {
    spyHoldUntilRef.current = Date.now() + 700;
    setActiveId(id);
  }, []);

  // The single change whisper for both breakpoints — never on mount,
  // never on repeat selection (state bails out when unchanged).
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (activeId) play("service-expand");
  }, [activeId, play]);

  return (
    <section
      ref={sectionRef}
      id="services"
      className="section-frame section-tone-services relative !h-auto !min-h-[820px] !max-h-none overflow-hidden py-16 md:min-h-[900px] md:py-20 lg:py-24"
      aria-labelledby="services-heading"
    >
      <Parallax3D depth={10} tilt={1.8} className="w-full">
        <Container className="relative z-10 w-full max-w-none">
          <m.h2
            id="services-heading"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
            animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.8,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="cinematic-layer cinematic-layer--title section-heading text-center font-condensed text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] font-normal tracking-[-0.01em] text-[#171515] uppercase"
          >
            <AnimatedText segments="Services" level="word" />
          </m.h2>

          {/* Desktop — state-driven accordion. Card height derives
            from viewport minus heading, navbar safe zone and
            breathing room, so cards always finish above the pill. */}
          {isDesktopLayout ? (
            <div className="hidden lg:block">
              <div
                className="cinematic-layer cinematic-layer--grid services-accordion flex h-[clamp(300px,calc(100svh-var(--nav-safe-top)-var(--floating-nav-clearance)-11rem),560px)] min-w-0 gap-3 lg:gap-5"
                onMouseLeave={() => setActiveId(null)}
              >
                {services.map((service, index) => (
                  <ServicePanel
                    key={service.id}
                    service={service}
                    index={index}
                    revealed={revealed}
                    prefersReducedMotion={prefersReducedMotion}
                    isActive={activeId === service.id}
                    onActivate={setActiveId}
                  />
                ))}
              </div>
            </div>
          ) : (
            /* Mobile — vertical scroll-spy stack (no carousel).
             Expansion keeps grid-rows (measured: discrete tap/spy commits,
             never continuous scroll work) — see implementation notes. */
            <div className="lg:hidden">
              <MobileStack
                activeId={activeId}
                onActiveChange={handleSpyChange}
                onExplicitChange={handleExplicitChange}
              />
              {/* breathing room for floating navbar */}
              <div
                className="h-[max(1rem,calc(var(--nav-height)+env(safe-area-inset-bottom)+8px))]"
                aria-hidden
              />
            </div>
          )}
        </Container>
      </Parallax3D>
    </section>
  );
}
