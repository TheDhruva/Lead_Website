"use client";

import { useEffect, useRef } from "react";

import { SECTION_IDS } from "@/constants";
import { usePerformanceTier } from "@/hooks/use-performance-tier";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { pointerEngine } from "@/lib/motion/pointer-engine";
import { getSectionChoreography } from "@/lib/motion/section-choreography";
import {
  getOffsetInScrollContainer,
  getScrollContainer,
} from "@/lib/scroll/scroll-container";
import {
  getScrollMotionFrame,
  subscribeScrollMotion,
} from "@/lib/scroll/scroll-motion-engine";
import { useTheatreIntro } from "@/providers/theatre-intro-provider";

const ASSET_BASE = "/series-reel";

interface Anchors {
  work: number;
  services: number;
  video: number;
  projects: number;
  projectsHoldEnd: number;
  about: number;
  contact: number;
  limit: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function setLayerStyle(
  el: HTMLElement | null,
  opacity: number,
  transform?: string,
): void {
  if (!el) return;
  el.style.opacity = String(opacity);
  el.style.visibility = opacity <= 0.002 ? "hidden" : "visible";
  if (transform !== undefined) {
    el.style.transform = transform;
  }
}

function segment(val: number, start: number, end: number): number {
  if (end <= start) return val >= end ? 1 : 0;
  return smoothstep((val - start) / (end - start));
}

function measureAnchors(limitFallback: number): Anchors {
  const container = getScrollContainer();
  const limit = container
    ? Math.max(1, container.scrollHeight - container.clientHeight)
    : Math.max(1, limitFallback);

  const readOffset = (id: string, fallbackRatio: number): number => {
    const el = document.getElementById(id);
    if (!el) return Math.round(limit * fallbackRatio);
    return Math.max(0, getOffsetInScrollContainer(el));
  };

  const viewportH = container?.clientHeight || window.innerHeight || 900;
  const work = readOffset(SECTION_IDS.work, 0);
  const services = Math.max(work + 1, readOffset(SECTION_IDS.services, 0.12));
  const video = Math.max(services + 1, readOffset(SECTION_IDS.video, 0.24));
  const projects = Math.max(video + 1, readOffset(SECTION_IDS.projects, 0.36));
  const about = Math.max(projects + 2, readOffset(SECTION_IDS.about, 0.8));
  const projectsHoldEnd = Math.max(
    projects + 1,
    Math.min(about - 1, about - viewportH),
  );
  const contact = Math.max(about + 1, readOffset(SECTION_IDS.contact, 0.9));

  return {
    work,
    services,
    video,
    projects,
    projectsHoldEnd,
    about,
    contact,
    limit: Math.max(contact + 1, limit),
  };
}

export function CinematicParallaxBackground() {
  const prefersReducedMotion = useReducedMotion();
  const tier = usePerformanceTier();
  const isLowTier = tier === "low";
  const { hasEntered, departing } = useTheatreIntro();
  const introRef = useRef({ hasEntered, departing });

  useEffect(() => {
    introRef.current = { hasEntered, departing };
  }, [hasEntered, departing]);

  const skyRef = useRef<HTMLImageElement>(null);
  const cloudLeftRef = useRef<HTMLImageElement>(null);
  const sunsetSkyRef = useRef<HTMLImageElement>(null);
  const sunsetWarmthRef = useRef<HTMLDivElement>(null);
  const meadowSunsetRef = useRef<HTMLImageElement>(null);
  const meadowRef = useRef<HTMLImageElement>(null);
  const treeSunsetLeftRef = useRef<HTMLImageElement>(null);
  const treeLeftRef = useRef<HTMLImageElement>(null);
  const palmRef = useRef<HTMLImageElement>(null);
  const palmRightRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    let destroyed = false;
    let anchors = measureAnchors(1);
    let targetScroll = getScrollMotionFrame().scroll;
    let smoothScroll = targetScroll;
    let ptrX = 0;
    let ptrY = 0;
    let diveProgress = introRef.current.hasEntered ? 1 : 0;
    let isDiving = false;
    let rafId = 0;
    let lastTickMs = performance.now();

    const applyScene = (scrollTop: number, dive: number) => {
      // Normalized progress between section anchors
      const pWorkToSvc = segment(scrollTop, anchors.work, anchors.services);
      const pSvcToVid = segment(scrollTop, anchors.services, anchors.video);
      const pVidToProj = segment(scrollTop, anchors.video, anchors.projects);
      // Hold during projects -> projectsHoldEnd, then exit into About
      const pProjToAbout = segment(
        scrollTop,
        anchors.projectsHoldEnd,
        anchors.about,
      );
      const pAboutToContact = segment(
        scrollTop,
        anchors.about,
        anchors.contact,
      );

      // 1. Blue Sky (stays continuous from Hero to Services, sliding slightly up & zooming out gently — always >= 1.01 scale)
      const skyIn = clamp01((dive - 0.25) / 0.75);
      const skyOut = 1 - pVidToProj;
      const skyOpacity = skyIn * skyOut;
      if (skyRef.current) {
        const skyScale =
          lerp(1.14, 1.08, dive) - pWorkToSvc * 0.04 - pSvcToVid * 0.03;
        const skyX = ptrX * 0.8;
        const skyY = -pWorkToSvc * 4 + ptrY * 0.6;
        setLayerStyle(
          skyRef.current,
          skyOpacity,
          `translate3d(${skyX.toFixed(2)}%, ${skyY.toFixed(2)}%, 0) scale(${skyScale.toFixed(4)})`,
        );
      }

      // 3. Left Cloud (appears on Hero behind text; right cloud lives in ForegroundRightCloud at z-20 above text)
      const cloudOpacity = skyIn * (1 - pWorkToSvc);
      if (cloudLeftRef.current) {
        const x = lerp(-18, -2, skyIn) - pWorkToSvc * 36 + ptrX * 2.8;
        const y = lerp(-10, 0, skyIn) - pWorkToSvc * 18 + ptrY * 2.0;
        setLayerStyle(
          cloudLeftRef.current,
          cloudOpacity,
          `translate3d(${x.toFixed(2)}%, ${y.toFixed(2)}%, 0)`,
        );
      }

      // 4. Sunset / City / Shoreline Background (zoomed in on Websites, zooms out through About, completely zoomed out at Contact)
      const sunsetOpacity = pVidToProj;
      if (sunsetSkyRef.current) {
        const scale = lerp(1.38, 1.18, pProjToAbout) - pAboutToContact * 0.17;
        const x = ptrX * 0.9;
        const y = lerp(12, 5, pProjToAbout) - pAboutToContact * 5 + ptrY * 0.7;
        setLayerStyle(
          sunsetSkyRef.current,
          sunsetOpacity,
          `translate3d(${x.toFixed(2)}%, ${y.toFixed(2)}%, 0) scale(${scale.toFixed(4)})`,
        );
      }
      if (sunsetWarmthRef.current) {
        const warmOp = pVidToProj * (1 - pProjToAbout) * 0.28;
        setLayerStyle(sunsetWarmthRef.current, warmOp);
      }

      // 5. Meadow (daytime fades out on Videos -> Websites, revealing sunset-graded Meadow behind it)
      const meadowX = ptrX * 1.4;
      const meadowY =
        lerp(100, 18, pWorkToSvc) +
        pSvcToVid * 4 +
        pProjToAbout * 42 +
        ptrY * 0.9;
      const meadowScale = lerp(1.06, 1.16, pWorkToSvc) - pSvcToVid * 0.14;
      const meadowTransform = `translate3d(${meadowX.toFixed(2)}%, ${meadowY.toFixed(2)}%, 0) scale(${meadowScale.toFixed(4)})`;
      const meadowDayOpacity = (1 - pVidToProj) * (1 - pProjToAbout);
      const meadowSunsetOpacity = pVidToProj * (1 - pProjToAbout);
      setLayerStyle(
        meadowSunsetRef.current,
        meadowSunsetOpacity,
        meadowTransform,
      );
      setLayerStyle(meadowRef.current, meadowDayOpacity, meadowTransform);

      // 6. Left Framing Tree (right-side foreground tree lives in ForegroundRightTree at z-20)
      const treeDayOpacity = pSvcToVid * (1 - pVidToProj) * (1 - pProjToAbout);
      const treeSunsetOpacity = pVidToProj * (1 - pProjToAbout);
      const treeLeftX =
        lerp(-18, 0, pSvcToVid) - pProjToAbout * 24 + ptrX * 2.4;
      const treeLeftY = ptrY * 1.6;
      const treeLeftTransform = `translate3d(${treeLeftX.toFixed(2)}%, ${treeLeftY.toFixed(2)}%, 0)`;

      setLayerStyle(
        treeSunsetLeftRef.current,
        treeSunsetOpacity,
        treeLeftTransform,
      );
      setLayerStyle(treeLeftRef.current, treeDayOpacity, treeLeftTransform);

      // 7. Contact Palm Trees (independent smooth scroll parallax behind #contact cards)
      const palmY = lerp(8, 0, pAboutToContact) + ptrY * 1.5;
      if (palmRef.current) {
        const palmLeftX = lerp(-18, 0, pAboutToContact) + ptrX * 2.2;
        setLayerStyle(
          palmRef.current,
          pAboutToContact,
          `translate3d(${palmLeftX.toFixed(2)}%, ${palmY.toFixed(2)}%, 0)`,
        );
      }
      if (palmRightRef.current) {
        const palmRightX = lerp(18, 0, pAboutToContact) + ptrX * 2.2;
        setLayerStyle(
          palmRightRef.current,
          pAboutToContact,
          `translate3d(${palmRightX.toFixed(2)}%, ${palmY.toFixed(2)}%, 0)`,
        );
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (destroyed) return;

      if (prefersReducedMotion) {
        applyScene(0, 1);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTickMs) / 1000));
      lastTickMs = now;
      const diff = targetScroll - smoothScroll;
      if (
        isLowTier ||
        getSectionChoreography().navigating ||
        Math.abs(diff) < 0.35
      ) {
        smoothScroll = targetScroll;
      } else {
        smoothScroll += diff * (1 - Math.exp(-24 * dt));
      }

      applyScene(smoothScroll, diveProgress);

      if (!isLowTier && Math.abs(targetScroll - smoothScroll) >= 0.35) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (rafId || destroyed) return;
      lastTickMs = performance.now();
      rafId = requestAnimationFrame(tick);
    };

    // Initial paint
    applyScene(smoothScroll, diveProgress);

    const unsubscribeScroll = subscribeScrollMotion((next) => {
      if (prefersReducedMotion || !introRef.current.hasEntered) return;
      if (isDiving && next.scroll > 2) {
        isDiving = false;
        diveProgress = 1;
      }
      if (next.limit > 0 && Math.abs(next.limit - anchors.limit) > 4) {
        anchors = measureAnchors(next.limit);
      }
      targetScroll = next.scroll;
      scheduleTick();
    });

    const unsubscribePointer = prefersReducedMotion
      ? () => {}
      : pointerEngine.subscribe((frame) => {
          ptrX = frame.nx;
          ptrY = frame.ny;
          scheduleTick();
        });

    const handleResize = () => {
      anchors = measureAnchors(getScrollMotionFrame().limit);
      targetScroll = getScrollMotionFrame().scroll;
      smoothScroll = targetScroll;
      applyScene(smoothScroll, diveProgress);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    const mainEl = document.getElementById("main-content");
    if (mainEl) resizeObserver.observe(mainEl);
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);

    // Intro-to-Hero atmospheric dive (0 -> 1 over 2200ms)
    let diveRaf = 0;
    const startDive = () => {
      if (destroyed || prefersReducedMotion || isDiving) return;
      isDiving = true;
      const startTime = performance.now();
      const durationMs = 2200;
      const step = (now: number) => {
        if (destroyed || !isDiving) return;
        const rawT = Math.min(1, (now - startTime) / durationMs);
        diveProgress = 1 - Math.pow(1 - rawT, 3);
        applyScene(smoothScroll, diveProgress);
        if (rawT < 1) {
          diveRaf = requestAnimationFrame(step);
        } else {
          isDiving = false;
          diveProgress = 1;
          applyScene(smoothScroll, 1);
        }
      };
      diveRaf = requestAnimationFrame(step);
    };

    const divePoll = window.setInterval(() => {
      if (introRef.current.departing && !isDiving && diveProgress < 1) {
        window.clearInterval(divePoll);
        startDive();
      } else if (introRef.current.hasEntered && !isDiving) {
        window.clearInterval(divePoll);
        diveProgress = 1;
        anchors = measureAnchors(getScrollMotionFrame().limit);
        targetScroll = getScrollMotionFrame().scroll;
        smoothScroll = targetScroll;
        applyScene(smoothScroll, 1);
      }
    }, 50);

    return () => {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (diveRaf) cancelAnimationFrame(diveRaf);
      window.clearInterval(divePoll);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
      unsubscribeScroll();
      unsubscribePointer();
      resizeObserver.disconnect();
    };
  }, [prefersReducedMotion, isLowTier]);

  return (
    <div className="global-canvas__layers" aria-hidden="true">
      {/* Sunset / City / Shoreline base (revealed for Projects -> Contact) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={sunsetSkyRef}
        src={`${ASSET_BASE}/background.webp`}
        srcSet={`${ASSET_BASE}/background-mobile.webp 960w, ${ASSET_BASE}/background.webp 1774w`}
        sizes="100vw"
        alt=""
        width={1774}
        height={887}
        decoding="async"
        className="absolute inset-y-0 -left-[4%] h-full w-[108%] max-w-none object-cover"
        style={{ opacity: 0, visibility: "hidden" }}
      />

      {/* Daytime Blue Sky */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={skyRef}
        src={`${ASSET_BASE}/sky.webp`}
        srcSet={`${ASSET_BASE}/sky-mobile.webp 960w, ${ASSET_BASE}/sky.webp 1920w`}
        sizes="100vw"
        alt=""
        width={1920}
        height={1072}
        fetchPriority="high"
        decoding="async"
        className="absolute inset-y-0 -left-[4%] h-[108%] w-[108%] max-w-none object-cover"
        style={{ opacity: 0, visibility: "hidden" }}
      />

      {/* Hero Left Flanking Cloud (behind text; right cloud lives in ForegroundRightCloud at z-20) */}
      <div className="pointer-events-none absolute inset-0 animate-cloud-wave">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={cloudLeftRef}
          src={`${ASSET_BASE}/cloud.webp`}
          srcSet={`${ASSET_BASE}/cloud-mobile.webp 960w, ${ASSET_BASE}/cloud.webp 1254w`}
          sizes="(max-width: 639px) 56vw, 52vw"
          alt=""
          width={1254}
          height={1254}
          fetchPriority="high"
          decoding="async"
          className="pointer-events-none absolute top-[6%] -left-[4%] w-[clamp(170px,48vw,700px)] object-contain max-sm:top-[16%] max-sm:-left-[10vw] max-sm:w-[clamp(160px,50vw,240px)]"
          style={{ opacity: 0, visibility: "hidden" }}
        />
      </div>

      {/* Rolling Grass Meadow (Sunset copy behind, Daytime on top) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={meadowSunsetRef}
        src={`${ASSET_BASE}/meadow-sunset.webp`}
        srcSet={`${ASSET_BASE}/meadow-sunset-mobile.webp 960w, ${ASSET_BASE}/meadow-sunset.webp 1920w`}
        sizes="100vw"
        alt=""
        width={1920}
        height={1072}
        decoding="async"
        className="absolute inset-y-0 -left-[4%] h-full w-[108%] max-w-none object-cover object-bottom"
        style={{ opacity: 0, visibility: "hidden" }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={meadowRef}
        src={`${ASSET_BASE}/meadow.webp`}
        srcSet={`${ASSET_BASE}/meadow-mobile.webp 960w, ${ASSET_BASE}/meadow.webp 1920w`}
        sizes="100vw"
        alt=""
        width={1920}
        height={1072}
        decoding="async"
        className="absolute inset-y-0 -left-[4%] h-full w-[108%] max-w-none object-cover object-bottom"
        style={{ opacity: 0, visibility: "hidden" }}
      />

      {/* Subtle warm tint over meadow during sunset (skipped on low-tier GPUs) */}
      {!isLowTier ? (
        <div
          ref={sunsetWarmthRef}
          className="absolute inset-0 bg-gradient-to-b from-amber-500/20 via-rose-500/15 to-transparent mix-blend-soft-light"
          style={{ opacity: 0, visibility: "hidden" }}
        />
      ) : null}

      {/* Left Canopy Tree — Sunset copy behind, Daytime on top (right tree lives in VideoShowcase at z-20) */}
      {!isLowTier ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          ref={treeSunsetLeftRef}
          src={`${ASSET_BASE}/tree-sunset.webp`}
          srcSet={`${ASSET_BASE}/tree-sunset-mobile.webp 680w, ${ASSET_BASE}/tree-sunset.webp 1122w`}
          sizes="(max-width: 767px) 100vw, 94vw"
          alt=""
          width={1122}
          height={1402}
          decoding="async"
          className="pointer-events-none absolute -top-[89.9vh] -left-[58.5vw] h-[186.5vh] w-[93.3vw] max-w-none object-fill max-md:-left-[68vw] max-md:w-[100vw]"
          style={{ opacity: 0, visibility: "hidden" }}
        />
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={treeLeftRef}
        src={`${ASSET_BASE}/tree.webp`}
        srcSet={`${ASSET_BASE}/tree-mobile.webp 680w, ${ASSET_BASE}/tree.webp 1122w`}
        sizes="(max-width: 767px) 100vw, 94vw"
        alt=""
        width={1122}
        height={1402}
        decoding="async"
        className="pointer-events-none absolute -top-[89.9vh] -left-[58.5vw] h-[186.5vh] w-[93.3vw] max-w-none object-fill max-md:-left-[68vw] max-md:w-[100vw]"
        style={{ opacity: 0, visibility: "hidden" }}
      />

      {/* Contact Palm Trees — exact Framer Palm 1 (left) & Palm 2 (right) placement */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={palmRef}
        src={`${ASSET_BASE}/palm.webp`}
        alt=""
        width={686}
        height={1080}
        decoding="async"
        className="pointer-events-none absolute -bottom-[46.7vh] -left-[36vw] h-[162vh] w-[64.4vw] max-w-none object-fill max-md:-bottom-[32dvh] max-md:-left-[44vw] max-md:h-[115dvh] max-md:w-[70vw]"
        style={{ opacity: 0, visibility: "hidden" }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={palmRightRef}
        src={`${ASSET_BASE}/palm-2.webp`}
        srcSet={`${ASSET_BASE}/palm-2-mobile.webp 800w, ${ASSET_BASE}/palm-2.webp 1920w`}
        sizes="(max-width: 767px) 75vw, 1080px"
        alt=""
        width={1920}
        height={2898}
        decoding="async"
        className="pointer-events-none absolute -top-[26vh] -right-[36vw] h-[180vh] w-[75vw] max-w-[1080px] object-contain max-md:-top-[16dvh] max-md:-right-[44vw] max-md:h-[125dvh] max-md:w-[75vw]"
        style={{ opacity: 0, visibility: "hidden" }}
      />
    </div>
  );
}

/**
 * Fixed foreground right tree — synchronized 1:1 with the left tree in
 * CinematicParallaxBackground (same anchors, same smoothScroll, same
 * cross-fade from daytime to sunset on Videos -> Websites without moving),
 * while sitting at z-20 so components passing beneath it are overlapped.
 */
export function ForegroundRightTree() {
  const prefersReducedMotion = useReducedMotion();
  const tier = usePerformanceTier();
  const isLowTier = tier === "low";
  const { hasEntered } = useTheatreIntro();
  const hasEnteredRef = useRef(hasEntered);

  useEffect(() => {
    hasEnteredRef.current = hasEntered;
  }, [hasEntered]);

  const rightTreeSunsetRef = useRef<HTMLImageElement>(null);
  const rightTreeRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    let destroyed = false;
    let anchors = measureAnchors(1);
    let targetScroll = getScrollMotionFrame().scroll;
    let smoothScroll = targetScroll;
    let ptrX = 0;
    let ptrY = 0;
    let rafId = 0;
    let lastTickMs = performance.now();

    const applyTree = (scrollTop: number) => {
      const pSvcToVid = segment(scrollTop, anchors.services, anchors.video);
      const pVidToProj = segment(scrollTop, anchors.video, anchors.projects);
      const pProjToAbout = segment(
        scrollTop,
        anchors.projectsHoldEnd,
        anchors.about,
      );

      const x = 18 * (1 - pSvcToVid) + pProjToAbout * 24 + ptrX * 3.6;
      const y = ptrY * 2.2;
      const transform = `translate3d(${x.toFixed(2)}%, ${y.toFixed(2)}%, 0)`;
      const dayOpacity = pSvcToVid * (1 - pVidToProj) * (1 - pProjToAbout);
      const sunsetOpacity = pVidToProj * (1 - pProjToAbout);

      setLayerStyle(rightTreeRef.current, dayOpacity, transform);
      setLayerStyle(rightTreeSunsetRef.current, sunsetOpacity, transform);
    };

    const tick = (now: number) => {
      rafId = 0;
      if (destroyed) return;
      if (prefersReducedMotion) {
        applyTree(0);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTickMs) / 1000));
      lastTickMs = now;
      const diff = targetScroll - smoothScroll;
      if (
        isLowTier ||
        getSectionChoreography().navigating ||
        Math.abs(diff) < 0.35
      ) {
        smoothScroll = targetScroll;
      } else {
        smoothScroll += diff * (1 - Math.exp(-24 * dt));
      }
      applyTree(smoothScroll);
      if (!isLowTier && Math.abs(targetScroll - smoothScroll) >= 0.35) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (rafId || destroyed) return;
      lastTickMs = performance.now();
      rafId = requestAnimationFrame(tick);
    };

    applyTree(smoothScroll);

    const unsub = subscribeScrollMotion((next) => {
      if (prefersReducedMotion || !hasEnteredRef.current) return;
      if (next.limit > 0 && Math.abs(next.limit - anchors.limit) > 4) {
        anchors = measureAnchors(next.limit);
      }
      targetScroll = next.scroll;
      scheduleTick();
    });

    const unsubPointer = prefersReducedMotion
      ? () => {}
      : pointerEngine.subscribe((frame) => {
          ptrX = frame.nx;
          ptrY = frame.ny;
          scheduleTick();
        });

    const handleResize = () => {
      anchors = measureAnchors(getScrollMotionFrame().limit);
      targetScroll = getScrollMotionFrame().scroll;
      smoothScroll = targetScroll;
      applyTree(smoothScroll);
    };

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(handleResize)
        : null;
    const mainEl = document.getElementById("main-content");
    if (ro && mainEl) ro.observe(mainEl);
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);

    return () => {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      unsub();
      unsubPointer();
      ro?.disconnect();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
    };
  }, [prefersReducedMotion, isLowTier]);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
      aria-hidden="true"
    >
      {!isLowTier ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          ref={rightTreeSunsetRef}
          src={`${ASSET_BASE}/tree-sunset.webp`}
          srcSet={`${ASSET_BASE}/tree-sunset-mobile.webp 680w, ${ASSET_BASE}/tree-sunset.webp 1122w`}
          sizes="(max-width: 767px) 115vw, 131vw"
          alt=""
          width={1122}
          height={1402}
          decoding="async"
          style={{
            opacity: 0,
            visibility: "hidden",
            maskImage:
              "linear-gradient(to bottom, transparent 0%, black 14%, black 100%)",
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent 0%, black 14%, black 100%)",
          }}
          className="pointer-events-none absolute -top-[140vh] -right-[84.2vw] h-[260.5vh] w-[130.3vw] max-w-none object-fill select-none max-md:-right-[95vw] max-md:w-[115vw]"
        />
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={rightTreeRef}
        src={`${ASSET_BASE}/tree.webp`}
        srcSet={`${ASSET_BASE}/tree-mobile.webp 680w, ${ASSET_BASE}/tree.webp 1122w`}
        sizes="(max-width: 767px) 115vw, 131vw"
        alt=""
        width={1122}
        height={1402}
        decoding="async"
        style={{
          opacity: 0,
          visibility: "hidden",
          maskImage:
            "linear-gradient(to bottom, transparent 0%, black 14%, black 100%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 0%, black 14%, black 100%)",
        }}
        className="pointer-events-none absolute -top-[140vh] -right-[84.2vw] h-[260.5vh] w-[130.3vw] max-w-none object-fill select-none max-md:-right-[95vw] max-md:w-[115vw]"
      />
    </div>
  );
}

/**
 * Fixed foreground right cloud — synchronized 1:1 with the left cloud in
 * CinematicParallaxBackground (same diveProgress, same smoothScroll, same
 * pWorkToSvc sideways drift), while sitting at z-20 above Hero text.
 */
export function ForegroundRightCloud() {
  const prefersReducedMotion = useReducedMotion();
  const tier = usePerformanceTier();
  const isLowTier = tier === "low";
  const { hasEntered, departing } = useTheatreIntro();
  const introRef = useRef({ hasEntered, departing });

  useEffect(() => {
    introRef.current = { hasEntered, departing };
  }, [hasEntered, departing]);

  const cloudRightRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    let destroyed = false;
    let anchors = measureAnchors(1);
    let targetScroll = getScrollMotionFrame().scroll;
    let smoothScroll = targetScroll;
    let ptrX = 0;
    let ptrY = 0;
    let diveProgress = introRef.current.hasEntered ? 1 : 0;
    let isDiving = false;
    let rafId = 0;
    let lastTickMs = performance.now();

    const applyCloud = (scrollTop: number, dive: number) => {
      if (!cloudRightRef.current) return;
      const pWorkToSvc = segment(scrollTop, anchors.work, anchors.services);
      const skyIn = clamp01((dive - 0.25) / 0.75);
      const cloudOpacity = skyIn * (1 - pWorkToSvc);
      const x = lerp(18, 2, skyIn) + pWorkToSvc * 36 + ptrX * 4.2;
      const y = lerp(-10, 0, skyIn) - pWorkToSvc * 18 + ptrY * 2.8;
      setLayerStyle(
        cloudRightRef.current,
        cloudOpacity,
        `translate3d(${x.toFixed(2)}%, ${y.toFixed(2)}%, 0)`,
      );
    };

    const tick = (now: number) => {
      rafId = 0;
      if (destroyed) return;
      if (prefersReducedMotion) {
        applyCloud(0, 1);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTickMs) / 1000));
      lastTickMs = now;
      const diff = targetScroll - smoothScroll;
      if (
        isLowTier ||
        getSectionChoreography().navigating ||
        Math.abs(diff) < 0.35
      ) {
        smoothScroll = targetScroll;
      } else {
        smoothScroll += diff * (1 - Math.exp(-24 * dt));
      }
      applyCloud(smoothScroll, diveProgress);
      if (!isLowTier && Math.abs(targetScroll - smoothScroll) >= 0.35) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (rafId || destroyed) return;
      lastTickMs = performance.now();
      rafId = requestAnimationFrame(tick);
    };

    applyCloud(smoothScroll, diveProgress);

    const unsub = subscribeScrollMotion((next) => {
      if (prefersReducedMotion || !introRef.current.hasEntered) return;
      if (isDiving && next.scroll > 2) {
        isDiving = false;
        diveProgress = 1;
      }
      if (next.limit > 0 && Math.abs(next.limit - anchors.limit) > 4) {
        anchors = measureAnchors(next.limit);
      }
      targetScroll = next.scroll;
      scheduleTick();
    });

    const unsubPointer = prefersReducedMotion
      ? () => {}
      : pointerEngine.subscribe((frame) => {
          ptrX = frame.nx;
          ptrY = frame.ny;
          scheduleTick();
        });

    const handleResize = () => {
      anchors = measureAnchors(getScrollMotionFrame().limit);
      targetScroll = getScrollMotionFrame().scroll;
      smoothScroll = targetScroll;
      applyCloud(smoothScroll, diveProgress);
    };

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(handleResize)
        : null;
    const mainEl = document.getElementById("main-content");
    if (ro && mainEl) ro.observe(mainEl);
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);

    let diveRaf = 0;
    const startDive = () => {
      if (destroyed || prefersReducedMotion || isDiving) return;
      isDiving = true;
      const startTime = performance.now();
      const durationMs = 2200;
      const step = (now: number) => {
        if (destroyed || !isDiving) return;
        const rawT = Math.min(1, (now - startTime) / durationMs);
        diveProgress = 1 - Math.pow(1 - rawT, 3);
        applyCloud(smoothScroll, diveProgress);
        if (rawT < 1) {
          diveRaf = requestAnimationFrame(step);
        } else {
          isDiving = false;
          diveProgress = 1;
          applyCloud(smoothScroll, 1);
        }
      };
      diveRaf = requestAnimationFrame(step);
    };

    const divePoll = window.setInterval(() => {
      if (introRef.current.departing && !isDiving && diveProgress < 1) {
        window.clearInterval(divePoll);
        startDive();
      } else if (introRef.current.hasEntered && !isDiving) {
        window.clearInterval(divePoll);
        diveProgress = 1;
        anchors = measureAnchors(getScrollMotionFrame().limit);
        targetScroll = getScrollMotionFrame().scroll;
        smoothScroll = targetScroll;
        applyCloud(smoothScroll, 1);
      }
    }, 50);

    return () => {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (diveRaf) cancelAnimationFrame(diveRaf);
      window.clearInterval(divePoll);
      unsub();
      unsubPointer();
      ro?.disconnect();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
    };
  }, [prefersReducedMotion, isLowTier]);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
      aria-hidden="true"
    >
      <div className="pointer-events-none absolute inset-0 animate-cloud-wave-alt">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={cloudRightRef}
          src={`${ASSET_BASE}/cloud.webp`}
          srcSet={`${ASSET_BASE}/cloud-mobile.webp 960w, ${ASSET_BASE}/cloud.webp 1254w`}
          sizes="(max-width: 639px) 52vw, 46vw"
          alt=""
          width={1254}
          height={1254}
          fetchPriority="high"
          decoding="async"
          className="pointer-events-none absolute -right-[2%] bottom-[12%] w-[clamp(170px,44vw,680px)] object-contain select-none max-sm:top-auto max-sm:bottom-[18%] max-sm:-right-[10vw] max-sm:w-[clamp(160px,48vw,230px)]"
          style={{ opacity: 0, visibility: "hidden" }}
        />
      </div>
    </div>
  );
}
