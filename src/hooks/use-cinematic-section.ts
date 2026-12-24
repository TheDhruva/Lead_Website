"use client";

import { type RefObject, useEffect } from "react";

import { MEDIA_DESKTOP } from "@/constants/breakpoints";
import { useMediaQuery } from "@/hooks/use-media-query";
import { usePerformanceTier } from "@/hooks/use-performance-tier";
import {
  type CinematicSectionPreset,
  registerCinematicSection,
  unregisterCinematicSection,
} from "@/lib/motion/cinematic-scroll-coordinator";

export type { CinematicSectionPreset };

export function useCinematicSection(
  ref: RefObject<HTMLElement | null>,
  preset: CinematicSectionPreset,
): void {
  const tier = usePerformanceTier();
  const isDesktop = useMediaQuery(MEDIA_DESKTOP);
  const cinematicDisabled =
    preset !== "projects" || tier === "low" || !isDesktop;

  useEffect(() => {
    const el = ref.current;
    if (!el || cinematicDisabled) {
      if (el) unregisterCinematicSection(el);
      return;
    }

    registerCinematicSection(el, preset);

    return () => {
      unregisterCinematicSection(el);
    };
  }, [ref, preset, cinematicDisabled]);
}
