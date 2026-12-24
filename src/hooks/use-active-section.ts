"use client";

import { useCallback, useEffect } from "react";

import { SECTION_IDS } from "@/constants";
import { useSmoothScroll } from "@/hooks/use-smooth-scroll";
import {
  reportActiveSection,
  useSectionChoreography,
} from "@/lib/motion/section-choreography";
import { getOffsetInScrollContainer } from "@/lib/scroll/scroll-container";
import {
  getScrollMotionFrame,
  subscribeScrollMotion,
} from "@/lib/scroll/scroll-motion-engine";

interface SharedObservation {
  count: number;
  disconnect: () => void;
}

interface SectionThreshold {
  id: string;
  activateAt: number;
}

const sharedObservations = new Map<string, SharedObservation>();

function computeThresholds(sectionIds: readonly string[]): SectionThreshold[] {
  const viewportH =
    typeof window !== "undefined" ? window.innerHeight || 900 : 900;
  const offsets = new Map<string, number>();

  for (const id of sectionIds) {
    const el = document.getElementById(id);
    if (el) {
      offsets.set(id, getOffsetInScrollContainer(el));
    }
  }

  const videoTop = offsets.get(SECTION_IDS.video);
  const projectsTop = offsets.get(SECTION_IDS.projects);

  const thresholds: SectionThreshold[] = [];
  for (let i = 0; i < sectionIds.length; i += 1) {
    const id = sectionIds[i]!;
    const top = offsets.get(id);
    if (top === undefined) continue;

    if (i === 0) {
      thresholds.push({ id, activateAt: 0 });
    } else if (
      id === SECTION_IDS.projects &&
      videoTop !== undefined &&
      projectsTop !== undefined
    ) {
      // Sync navbar PROJECTS pill with the right-to-left tree wipe (~68% crossed)
      // so VIDEOS stays active during its dwell zone and early wipe.
      thresholds.push({
        id,
        activateAt: videoTop + (projectsTop - videoTop) * 0.68,
      });
    } else {
      thresholds.push({
        id,
        activateAt: Math.max(0, top - viewportH * 0.42),
      });
    }
  }

  return thresholds;
}

function ensureSharedObservation(sectionIds: readonly string[]): () => void {
  const key = sectionIds.join("|");
  const existing = sharedObservations.get(key);
  if (existing) {
    existing.count += 1;
    return () => releaseSharedObservation(key);
  }

  let thresholds = computeThresholds(sectionIds);
  let lastReported: string | null = null;

  const evaluate = (scroll: number) => {
    if (thresholds.length === 0) return;
    let active = thresholds[0]!.id;
    for (let i = 0; i < thresholds.length; i += 1) {
      if (scroll >= thresholds[i]!.activateAt) {
        active = thresholds[i]!.id;
      } else {
        break;
      }
    }
    if (active !== lastReported) {
      lastReported = active;
      reportActiveSection(active);
    }
  };

  const refresh = () => {
    thresholds = computeThresholds(sectionIds);
    evaluate(getScrollMotionFrame().scroll);
  };

  const unsubScroll = subscribeScrollMotion((frame) => {
    evaluate(frame.scroll);
  });

  const main = document.getElementById("main-content");
  let mutations: MutationObserver | null = null;
  if (main && typeof MutationObserver !== "undefined") {
    mutations = new MutationObserver(refresh);
    mutations.observe(main, { childList: true, subtree: true });
  }

  window.addEventListener("resize", refresh);
  window.addEventListener("orientationchange", refresh);

  // Initial sync
  evaluate(getScrollMotionFrame().scroll);

  const entry: SharedObservation = {
    count: 1,
    disconnect: () => {
      unsubScroll();
      mutations?.disconnect();
      window.removeEventListener("resize", refresh);
      window.removeEventListener("orientationchange", refresh);
    },
  };
  sharedObservations.set(key, entry);
  return () => releaseSharedObservation(key);
}

function releaseSharedObservation(key: string): void {
  const entry = sharedObservations.get(key);
  if (!entry) return;
  entry.count -= 1;
  if (entry.count <= 0) {
    sharedObservations.delete(key);
    entry.disconnect();
  }
}

export function useActiveSection(sectionIds: readonly string[]) {
  const { activeId, navigating, navigationTargetId } = useSectionChoreography();
  const { scrollTo } = useSmoothScroll();

  useEffect(() => ensureSharedObservation(sectionIds), [sectionIds]);

  const scrollToSection = useCallback(
    (href: string) => {
      scrollTo(href);
    },
    [scrollTo],
  );

  const displayId =
    navigating && navigationTargetId ? navigationTargetId : activeId;

  return { activeId, displayId, scrollToSection };
}
