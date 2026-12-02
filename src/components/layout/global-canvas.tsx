"use client";

import { CinematicParallaxBackground } from "@/components/layout/cinematic-parallax-background";
import { SECTION_ORDER } from "@/constants";
import { useActiveSection } from "@/hooks/use-active-section";
import { cn } from "@/lib/utils";

/**
 * GlobalCanvas — one continuous atmosphere behind all content.
 *
 * Renders the high-resolution layered Series Reel parallax background
 * underneath the subtle wash layer (frame-sequence canvas kept in
 * cinematic-background-canvas.tsx as a saved fallback).
 *
 * Layer order: BACKGROUND (SERIES REEL LAYERS) → WASH → CONTENT → NAVIGATION.
 */
export function GlobalCanvas({ className }: { className?: string }) {
  const { activeId } = useActiveSection(SECTION_ORDER);

  return (
    <div
      className={cn("global-canvas", className)}
      data-wash={activeId}
      aria-hidden="true"
    >
      <CinematicParallaxBackground />
      <div className="global-canvas__wash" />
    </div>
  );
}
