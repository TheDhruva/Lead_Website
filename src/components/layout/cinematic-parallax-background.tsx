"use client";

import { useEffect, useRef } from "react";

import { SECTION_IDS } from "@/constants";
import { MEDIA_COARSE_POINTER, MEDIA_DESKTOP } from "@/constants/breakpoints";
import { useMediaQuery } from "@/hooks/use-media-query";
import {
  useIsUltraLowEnd,
  usePerformanceTier,
} from "@/hooks/use-performance-tier";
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

/* ─────────────────────────────────────────────────────────────
   Synchronized VIDEOS <-> WEBSITES Transition Timing Constants
   Single unified timeline: 850ms, cubic-bezier(0.16, 1, 0.3, 1)
   ───────────────────────────────────────────────────────────── */
export const PAN_TRANSITION_DURATION_MS = 850;
export const PAN_EASING_TUPLE = [0.16, 1, 0.3, 1] as const;
const SKY_SCALE_START = 1.04;
const MOUNTAINS_DRIFT_X_PX = 45;
const CLIFF_DRIFT_X_PX = 120;

const PRELOAD_TRANSITION_DESKTOP = [
  `${ASSET_BASE}/alpine-sky.webp`,
  `${ASSET_BASE}/alpine-mountains.webp`,
  `${ASSET_BASE}/alpine-cliff.webp`,
  `${ASSET_BASE}/tree.webp`,
];

const PRELOAD_TRANSITION_MOBILE = [
  `${ASSET_BASE}/alpine-sky-mobile.webp`,
  `${ASSET_BASE}/alpine-mountains-mobile.webp`,
  `${ASSET_BASE}/alpine-cliff-mobile.webp`,
  `${ASSET_BASE}/tree-mobile.webp`,
];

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

function appleEaseOut(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

/** Approximation of CSS cubic-bezier(0.16, 1, 0.3, 1) for scroll-linked transforms. */
function easePan(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 4);
}

function setLayerStyle(
  el: HTMLElement | null,
  opacity: number,
  transform?: string,
): void {
  if (!el) return;
  el.style.opacity = String(opacity);
  const nextVis = opacity <= 0.002 ? "hidden" : "visible";
  if (el.style.visibility !== nextVis) {
    el.style.visibility = nextVis;
  }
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
  const isDesktop = useMediaQuery(MEDIA_DESKTOP);
  const isCoarsePointer = useMediaQuery(MEDIA_COARSE_POINTER);
  const isLowTier = tier === "low";
  const snapScroll = isLowTier || isCoarsePointer;
  const isUltraLow = useIsUltraLowEnd();
  const { hasEntered, departing } = useTheatreIntro();
  const introRef = useRef({ hasEntered, departing });

  useEffect(() => {
    introRef.current = { hasEntered, departing };
  }, [hasEntered, departing]);

  useEffect(() => {
    if (typeof window === "undefined" || isUltraLow || !isDesktop) return;
    const urls =
      window.innerWidth < 768
        ? PRELOAD_TRANSITION_MOBILE
        : PRELOAD_TRANSITION_DESKTOP;

    const runPreload = () => {
      urls.forEach((src) => {
        const img = new window.Image();
        img.src = src;
        if (typeof img.decode === "function") {
          void img.decode().catch(() => {});
        }
      });
    };

    const win = window as Window & {
      requestIdleCallback?: (
        cb: () => void,
        opts?: { timeout: number },
      ) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === "function") {
      const idleId = win.requestIdleCallback(runPreload, { timeout: 1200 });
      return () => win.cancelIdleCallback?.(idleId);
    }
    const timer = window.setTimeout(runPreload, 400);
    return () => window.clearTimeout(timer);
  }, [isUltraLow]);

  const skyRef = useRef<HTMLImageElement>(null);
  const cloudLeftRef = useRef<HTMLImageElement>(null);
  const alpineWrapRef = useRef<HTMLDivElement>(null);
  const alpineSkyRef = useRef<HTMLImageElement>(null);
  const alpineMountainsRef = useRef<HTMLImageElement>(null);
  const alpineMistRef = useRef<HTMLDivElement>(null);
  const alpineCliffRef = useRef<HTMLImageElement>(null);
  const meadowRef = useRef<HTMLImageElement>(null);
  const treeLeftRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (isUltraLow || !isDesktop) return;
    let destroyed = false;
    let anchors = measureAnchors(1);
    let targetScroll = getScrollMotionFrame().scroll;
    let ptrX = 0;
    let ptrY = 0;
    let diveProgress = introRef.current.hasEntered ? 1 : 0;
    let isDiving = false;
    let rafId = 0;

    const applyScene = (scrollTop: number, dive: number) => {
      // Normalized progress between section anchors
      const pWorkToSvc = segment(scrollTop, anchors.work, anchors.services);
      const pSvcToVid = segment(scrollTop, anchors.services, anchors.video);
      const videoWipeStart =
        anchors.video + (anchors.projects - anchors.video) * 0.28;
      const pVidToProj = segment(scrollTop, videoWipeStart, anchors.projects);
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

      // Synchronized 850ms pan timeline (0 -> 1 across VIDEOS <-> WEBSITES)
      const wipeT = clamp01(pVidToProj);
      const panT = easePan(wipeT);
      // Single shared viewport coordinate (vw) for both the wipe seam and the tree center
      const seamVw = lerp(116, -20, panT);
      const wipeLinePct = Math.max(0, Math.min(100, seamVw));
      const incomingT = panT;
      // Outgoing daytime sky & meadow stay solid on the left of the seam, hidden completely once wipe finishes
      const outgoingFade = wipeT >= 0.98 ? 0 : 1;

      // 1. Blue Sky (Hero -> Videos, covered on right by Alpine clip-path, hidden once wipe completes)
      const skyIn = clamp01((dive - 0.25) / 0.75);
      const skyOpacity = skyIn * outgoingFade;
      if (skyRef.current) {
        const skyScale =
          lerp(1.14, 1.08, dive) - pWorkToSvc * 0.04 - pSvcToVid * 0.03;
        const skyX = ptrX * 0.8 - panT * 4.5;
        const skyY = -pWorkToSvc * 4 + ptrY * 0.6;
        setLayerStyle(
          skyRef.current,
          skyOpacity,
          `translate3d(${skyX.toFixed(2)}%, ${skyY.toFixed(2)}%, 0) scale(${skyScale.toFixed(4)})`,
        );
      }

      // 3. Left Cloud (Hero only)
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

      // 4. Meadow (Services -> Videos, hidden once wipe completes)
      const meadowX = ptrX * 1.4 - panT * 7;
      const meadowY =
        lerp(100, 18, pWorkToSvc) + pSvcToVid * 4 + panT * 4 + ptrY * 0.9;
      const meadowScale = lerp(1.06, 1.16, pWorkToSvc) - pSvcToVid * 0.14;
      const meadowTransform = `translate3d(${meadowX.toFixed(2)}%, ${meadowY.toFixed(2)}%, 0) scale(${meadowScale.toFixed(4)})`;
      setLayerStyle(meadowRef.current, outgoingFade, meadowTransform);

      // 5. Left Framing Tree (exits left ahead of the right-tree wipe, hidden once wipe completes)
      const treeDayOpacity =
        wipeT >= 0.98 ? 0 : pSvcToVid * (1 - easePan(clamp01(wipeT / 0.5)));
      const treeLeftX = lerp(-18, 0, pSvcToVid) - panT * 26 + ptrX * 2.4;
      const treeLeftY = ptrY * 1.6;
      setLayerStyle(
        treeLeftRef.current,
        treeDayOpacity,
        `translate3d(${treeLeftX.toFixed(2)}%, ${treeLeftY.toFixed(2)}%, 0)`,
      );

      // 6. Incoming WEBSITES Depth-Layered Alpine Stack (clipped to right of sweeping tree seam)
      const alpineWrap = alpineWrapRef.current;
      if (alpineWrap) {
        if (wipeT <= 0.002) {
          alpineWrap.style.visibility = "hidden";
          alpineWrap.style.opacity = "0";
          alpineWrap.style.clipPath = "inset(0 0 0 100%)";
        } else if (wipeT >= 0.98) {
          alpineWrap.style.visibility = "visible";
          alpineWrap.style.opacity = "1";
          alpineWrap.style.clipPath = "none";
        } else {
          alpineWrap.style.visibility = "visible";
          alpineWrap.style.opacity = isCoarsePointer ? String(incomingT) : "1";
          alpineWrap.style.clipPath =
            prefersReducedMotion || isCoarsePointer
              ? "none"
              : `inset(0 0 0 ${wipeLinePct.toFixed(2)}%)`;
        }
      }

      // Background Sky.png (FAR — slowest depth): scale(1.04) -> scale(1)
      if (alpineSkyRef.current) {
        const s =
          lerp(SKY_SCALE_START, 1.02, pProjToAbout) - pAboutToContact * 0.02;
        const x = ptrX * 0.35;
        const y =
          lerp(0, -1.5, pProjToAbout) - pAboutToContact * 1.5 + ptrY * 0.25;
        setLayerStyle(
          alpineSkyRef.current,
          wipeT > 0.002 ? 1 : 0,
          `translate3d(${x.toFixed(2)}%, ${y.toFixed(2)}%, 0) scale(${s.toFixed(4)})`,
        );
      }

      // Mid-background Mountains.png (MID — settles lower across About -> Contact)
      if (alpineMountainsRef.current) {
        const s = lerp(1.08, 1.03, pProjToAbout) - pAboutToContact * 0.03;
        const driftX = lerp(MOUNTAINS_DRIFT_X_PX, 0, incomingT);
        const x = ptrX * 0.9;
        const y = lerp(0, 6, pProjToAbout) + pAboutToContact * 8 + ptrY * 0.6;
        setLayerStyle(
          alpineMountainsRef.current,
          wipeT > 0.002 ? 1 : 0,
          `translate3d(calc(${x.toFixed(2)}% + ${driftX.toFixed(1)}px), ${y.toFixed(2)}%, 0) scale(${s.toFixed(4)})`,
        );
      }

      if (alpineMistRef.current) {
        const mistOp = incomingT * (1 - pAboutToContact * 0.55) * 0.55;
        setLayerStyle(alpineMistRef.current, mistOp);
      }

      // Anchor Terrain Cliff.png (CLOSE — already lower/left/smaller from Websites,
      // shifts further left/down on About, slides completely out left on Contact)
      if (alpineCliffRef.current) {
        const cliffPull = appleEaseOut(pProjToAbout);
        const cliffExit = appleEaseOut(pAboutToContact);
        const s = lerp(0.9, 0.84, cliffPull) - cliffExit * 0.06;
        const driftX = lerp(CLIFF_DRIFT_X_PX, 0, incomingT);
        const x = -6 - cliffPull * 8 - cliffExit * 44 + ptrX * 2.4;
        const y = 12 + cliffPull * 6 + cliffExit * 22 + ptrY * 1.5;
        const cliffOp = wipeT > 0.002 ? 1 - cliffExit : 0;
        setLayerStyle(
          alpineCliffRef.current,
          cliffOp,
          `translate3d(calc(${x.toFixed(2)}% + ${driftX.toFixed(1)}px), ${y.toFixed(2)}%, 0) scale(${s.toFixed(4)})`,
        );
      }
    };

    const tick = () => {
      rafId = 0;
      if (destroyed) return;

      if (prefersReducedMotion) {
        applyScene(0, 1);
        return;
      }

      applyScene(targetScroll, diveProgress);
    };

    const scheduleTick = () => {
      if (destroyed) return;
      if (snapScroll) {
        if (prefersReducedMotion) {
          applyScene(0, 1);
        } else {
          applyScene(targetScroll, diveProgress);
        }
        return;
      }
      if (rafId) return;
      rafId = requestAnimationFrame(tick);
    };

    // Initial paint
    applyScene(targetScroll, diveProgress);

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

    const unsubscribePointer =
      prefersReducedMotion || snapScroll
        ? () => {}
        : pointerEngine.subscribe((frame) => {
            ptrX = frame.nx;
            ptrY = frame.ny;
            scheduleTick();
          });

    const handleResize = () => {
      anchors = measureAnchors(getScrollMotionFrame().limit);
      targetScroll = getScrollMotionFrame().scroll;
      applyScene(targetScroll, diveProgress);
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
        applyScene(targetScroll, diveProgress);
        if (rawT < 1) {
          diveRaf = requestAnimationFrame(step);
        } else {
          isDiving = false;
          diveProgress = 1;
          applyScene(targetScroll, 1);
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
        applyScene(targetScroll, 1);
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
  }, [
    prefersReducedMotion,
    isLowTier,
    snapScroll,
    isCoarsePointer,
    isUltraLow,
    isDesktop,
  ]);

  if (isUltraLow || !isDesktop) {
    return (
      <div className="global-canvas__layers" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`${ASSET_BASE}/sky.webp`}
          srcSet={`${ASSET_BASE}/sky-mobile.webp 960w, ${ASSET_BASE}/sky.webp 1920w`}
          sizes="100vw"
          alt=""
          width={1920}
          height={1072}
          fetchPriority="high"
          decoding="async"
          className="h-full w-full object-cover"
        />
        {!isUltraLow && (
          <>
            <div className="pointer-events-none absolute inset-0 animate-cloud-wave">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`${ASSET_BASE}/cloud.webp`}
                srcSet={`${ASSET_BASE}/cloud-mobile.webp 960w, ${ASSET_BASE}/cloud.webp 1254w`}
                sizes="(max-width: 639px) 56vw, 52vw"
                alt=""
                width={1254}
                height={1254}
                fetchPriority="high"
                decoding="async"
                className="pointer-events-none absolute top-[12%] -left-[10vw] w-[clamp(160px,50vw,320px)] object-contain opacity-95"
              />
            </div>
            <div className="pointer-events-none absolute inset-0 animate-cloud-wave-alt">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`${ASSET_BASE}/cloud.webp`}
                srcSet={`${ASSET_BASE}/cloud-mobile.webp 960w, ${ASSET_BASE}/cloud.webp 1254w`}
                sizes="(max-width: 639px) 52vw, 46vw"
                alt=""
                width={1254}
                height={1254}
                fetchPriority="high"
                decoding="async"
                className="pointer-events-none absolute right-[-10vw] bottom-[16%] w-[clamp(160px,48vw,300px)] object-contain opacity-95 select-none"
              />
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      className={
        tier === "high"
          ? "global-canvas__layers world-color-grade"
          : "global-canvas__layers"
      }
      aria-hidden="true"
    >
      {/* Daytime Blue Sky (Hero -> Videos) */}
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

      {/* Rolling Daytime Grass Meadow (Services -> Videos) */}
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

      {/* Left Canopy Tree — Daytime (right tree sweeps across in ForegroundRightTree) */}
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
        className="pointer-events-none absolute -top-[89.9vh] -left-[58.5vw] h-[186.5vh] w-[93.3vw] max-w-none object-fill max-md:-left-[72vw] max-md:w-[116vw]"
        style={{ opacity: 0, visibility: "hidden" }}
      />

      {/* Alpine World — revealed behind the sweeping right tree (Websites -> About -> Contact) */}
      <div
        ref={alpineWrapRef}
        className="pointer-events-none absolute inset-0 overflow-hidden will-change-[opacity]"
        style={{
          opacity: 0,
          visibility: "hidden",
        }}
      >
        {/* 1. Alpine Sky */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={alpineSkyRef}
          src={`${ASSET_BASE}/alpine-sky.webp`}
          srcSet={`${ASSET_BASE}/alpine-sky-mobile.webp 960w, ${ASSET_BASE}/alpine-sky.webp 1672w`}
          sizes="100vw"
          alt=""
          width={1672}
          height={941}
          decoding="async"
          className="absolute inset-y-0 -left-[4%] h-[108%] w-[108%] max-w-none origin-center object-cover"
          style={{ opacity: 0, visibility: "hidden" }}
        />

        {/* 2. Distant Mountains */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={alpineMountainsRef}
          src={`${ASSET_BASE}/alpine-mountains.webp`}
          srcSet={`${ASSET_BASE}/alpine-mountains-mobile.webp 960w, ${ASSET_BASE}/alpine-mountains.webp 2172w`}
          sizes="100vw"
          alt=""
          width={2172}
          height={724}
          decoding="async"
          className="absolute bottom-0 -left-[6%] h-auto w-[112%] max-w-none origin-bottom object-contain object-bottom max-md:-left-[20%] max-md:w-[140%]"
          style={{ opacity: 0, visibility: "hidden" }}
        />

        {/* Soft aerial mist separating distant peaks from foreground cliff */}
        <div
          ref={alpineMistRef}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-white/55 via-[#dff4ff]/28 to-transparent"
          style={{ opacity: 0, visibility: "hidden" }}
        />

        {/* 3. Foreground Cliff (bottom-left, slightly smaller, slides in grounded below tree) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={alpineCliffRef}
          src={`${ASSET_BASE}/alpine-cliff.webp`}
          srcSet={`${ASSET_BASE}/alpine-cliff-mobile.webp 960w, ${ASSET_BASE}/alpine-cliff.webp 2152w`}
          sizes="(max-width: 767px) 95vw, 78vw"
          alt=""
          width={2152}
          height={731}
          decoding="async"
          className="absolute bottom-0 -left-[16%] h-auto w-[94vw] max-w-none origin-bottom-left object-contain object-bottom max-md:-left-[14%] max-md:w-[112vw]"
          style={{ opacity: 0, visibility: "hidden" }}
        />
      </div>
    </div>
  );
}

/**
 * Fixed foreground right tree — enters on Services -> Videos, then sweeps
 * right -> left across the viewport during Videos -> Websites as a wipe
 * transition revealing the Alpine world behind it.
 */
export function ForegroundRightTree() {
  const prefersReducedMotion = useReducedMotion();
  const tier = usePerformanceTier();
  const isDesktop = useMediaQuery(MEDIA_DESKTOP);
  const isCoarsePointer = useMediaQuery(MEDIA_COARSE_POINTER);
  const isLowTier = tier === "low";
  const snapScroll = isLowTier || isCoarsePointer;
  const isUltraLow = useIsUltraLowEnd();
  const { hasEntered } = useTheatreIntro();
  const hasEnteredRef = useRef(hasEntered);

  useEffect(() => {
    hasEnteredRef.current = hasEntered;
  }, [hasEntered]);

  const rightTreeRef = useRef<HTMLImageElement>(null);
  const bridgeScrimRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isUltraLow || !isDesktop) return;
    let destroyed = false;
    let anchors = measureAnchors(1);
    let targetScroll = getScrollMotionFrame().scroll;
    let ptrY = 0;
    let rafId = 0;

    const applyTree = (scrollTop: number) => {
      const pSvcToVid = segment(scrollTop, anchors.services, anchors.video);
      const videoWipeStart =
        anchors.video + (anchors.projects - anchors.video) * 0.28;
      const pVidToProj = clamp01(
        segment(scrollTop, videoWipeStart, anchors.projects),
      );
      const panT = easePan(pVidToProj);

      // Shared seamVw (116vw -> -20vw) locks tree center 1:1 with alpineWrap clipPath;
      // vanishes cleanly once past midpoint into Websites (0.45 -> 0.72)
      const seamVw = lerp(138, 116, pSvcToVid) - (116 - lerp(116, -20, panT));
      const y = ptrY * 1.6;
      const transform = `translate3d(calc(${seamVw.toFixed(2)}vw - 50%), ${y.toFixed(2)}%, 0)`;
      const treeFadeOut =
        pVidToProj <= 0.45
          ? 1
          : 1 - easePan(clamp01((pVidToProj - 0.45) / 0.27));
      const dayOpacity = prefersReducedMotion
        ? 0
        : pVidToProj >= 0.75
          ? 0
          : pSvcToVid * treeFadeOut;

      setLayerStyle(rightTreeRef.current, dayOpacity, transform);

      // Subtle atmospheric hue bridge behind canopy edge peaking at ~425ms
      const bridgeOp = prefersReducedMotion
        ? 0
        : Math.sin(pVidToProj * Math.PI) * 0.36;
      setLayerStyle(bridgeScrimRef.current, bridgeOp);
    };

    const tick = () => {
      rafId = 0;
      if (destroyed) return;
      if (prefersReducedMotion) {
        applyTree(0);
        return;
      }
      applyTree(targetScroll);
    };

    const scheduleTick = () => {
      if (destroyed) return;
      if (snapScroll) {
        if (prefersReducedMotion) {
          applyTree(0);
        } else {
          applyTree(targetScroll);
        }
        return;
      }
      if (rafId) return;
      rafId = requestAnimationFrame(tick);
    };

    applyTree(targetScroll);

    const unsub = subscribeScrollMotion((next) => {
      if (prefersReducedMotion || !hasEnteredRef.current) return;
      if (next.limit > 0 && Math.abs(next.limit - anchors.limit) > 4) {
        anchors = measureAnchors(next.limit);
      }
      targetScroll = next.scroll;
      scheduleTick();
    });

    const unsubPointer =
      prefersReducedMotion || snapScroll
        ? () => {}
        : pointerEngine.subscribe((frame) => {
            ptrY = frame.ny;
            scheduleTick();
          });

    const handleResize = () => {
      anchors = measureAnchors(getScrollMotionFrame().limit);
      targetScroll = getScrollMotionFrame().scroll;
      applyTree(targetScroll);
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
  }, [
    prefersReducedMotion,
    isLowTier,
    snapScroll,
    isCoarsePointer,
    isUltraLow,
    isDesktop,
  ]);

  if (isUltraLow || !isDesktop) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
      aria-hidden="true"
    >
      {/* Subtle cyan-sky tint bridging VIDEOS sky and WEBSITES mountain lighting */}
      <div
        ref={bridgeScrimRef}
        className="pointer-events-none absolute inset-0 bg-gradient-to-l from-[#c7ecff]/42 via-[#dff4ff]/28 to-transparent"
        style={{ opacity: 0, visibility: "hidden" }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={rightTreeRef}
        src={`${ASSET_BASE}/tree.webp`}
        srcSet={`${ASSET_BASE}/tree-mobile.webp 680w, ${ASSET_BASE}/tree.webp 1122w`}
        sizes="(max-width: 767px) 125vw, 138vw"
        alt=""
        width={1122}
        height={1402}
        decoding="async"
        style={{
          opacity: 0,
          visibility: "hidden",
        }}
        className="pointer-events-none absolute -top-[140vh] left-0 h-[260.5vh] w-[136vw] max-w-none object-fill select-none max-md:w-[144vw]"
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
  const isDesktop = useMediaQuery(MEDIA_DESKTOP);
  const isCoarsePointer = useMediaQuery(MEDIA_COARSE_POINTER);
  const isLowTier = tier === "low";
  const snapScroll = isLowTier || isCoarsePointer;
  const isUltraLow = useIsUltraLowEnd();
  const { hasEntered, departing } = useTheatreIntro();
  const introRef = useRef({ hasEntered, departing });

  useEffect(() => {
    introRef.current = { hasEntered, departing };
  }, [hasEntered, departing]);

  const cloudRightRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (isUltraLow || !isDesktop) return;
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
        snapScroll ||
        getSectionChoreography().navigating ||
        Math.abs(diff) < 0.35
      ) {
        smoothScroll = targetScroll;
      } else {
        smoothScroll += diff * (1 - Math.exp(-24 * dt));
      }
      applyCloud(smoothScroll, diveProgress);
      if (!snapScroll && Math.abs(targetScroll - smoothScroll) >= 0.35) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (destroyed) return;
      if (snapScroll) {
        if (prefersReducedMotion) {
          applyCloud(0, 1);
        } else {
          applyCloud(targetScroll, diveProgress);
        }
        return;
      }
      if (rafId) return;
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
  }, [
    prefersReducedMotion,
    isLowTier,
    snapScroll,
    isCoarsePointer,
    isUltraLow,
    isDesktop,
  ]);

  if (isUltraLow || !isDesktop) return null;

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
