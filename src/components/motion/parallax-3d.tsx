"use client";

import { type ReactNode, useEffect, useRef } from "react";

import { usePerformanceTier } from "@/hooks/use-performance-tier";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { pointerEngine } from "@/lib/motion/pointer-engine";
import { cn } from "@/lib/utils";

interface Parallax3DProps {
  children: ReactNode;
  className?: string;
  /** Translation strength in px at full pointer deflection (-1..1). */
  depth?: number;
  /** 3D tilt angle in degrees at full pointer deflection. */
  tilt?: number;
}

/**
 * Lightweight 3D mouse parallax wrapper driven directly by the shared
 * pointerEngine (zero React re-renders, sleeps automatically when idle).
 */
export function Parallax3D({
  children,
  className,
  depth = 12,
  tilt = 2.6,
}: Parallax3DProps) {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const tier = usePerformanceTier();
  const disabled = prefersReducedMotion || tier === "low";

  useEffect(() => {
    if (disabled) return;
    if (
      typeof window !== "undefined" &&
      !window.matchMedia("(pointer: fine)").matches
    ) {
      return;
    }
    return pointerEngine.subscribe((frame) => {
      const el = ref.current;
      if (!el) return;
      const tx = frame.nx * depth;
      const ty = frame.ny * (depth * 0.72);
      const rx = -frame.ny * tilt;
      const ry = frame.nx * (tilt * 1.15);
      el.style.transform = `perspective(1100px) translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    });
  }, [disabled, depth, tilt]);

  return (
    <div ref={ref} className={cn(className)}>
      {children}
    </div>
  );
}
