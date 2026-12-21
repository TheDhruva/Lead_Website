"use client";

import { useSyncExternalStore } from "react";

import { useReducedMotion } from "@/hooks/use-reduced-motion";

export type PerformanceTier = "high" | "balanced" | "low";

type DeviceCap = "ultra-low" | "low" | "balanced" | null;

let cachedCap: DeviceCap | undefined;

const SLOW_GPU_PATTERN =
  /swiftshader|llvmpipe|software\s*renderer|microsoft basic render|intel\(r\)\s*hd\s*graphics\s*(2000|3000|4000)/i;

function isSlowOrSoftwareGpu(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl") ?? canvas.getContext("experimental-webgl");
    if (!gl || !("getParameter" in gl)) return false;

    const webgl = gl as WebGLRenderingContext;
    const debugExt = webgl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(
      (debugExt
        ? webgl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL)
        : webgl.getParameter(webgl.RENDERER)) ?? "",
    );

    const loseExt = webgl.getExtension("WEBGL_lose_context");
    loseExt?.loseContext();

    return SLOW_GPU_PATTERN.test(renderer);
  } catch {
    return false;
  }
}

/** Static device signals — measured once, cached process-wide. */
function getDeviceCap(): DeviceCap {
  if (cachedCap !== undefined) return cachedCap;
  if (typeof navigator === "undefined") {
    cachedCap = null;
    return cachedCap;
  }

  const nav = navigator as Navigator & {
    deviceMemory?: unknown;
    connection?: {
      saveData?: boolean;
      effectiveType?: string;
    };
  };

  const memory =
    typeof nav.deviceMemory === "number" ? nav.deviceMemory : undefined;
  const cores =
    typeof navigator.hardwareConcurrency === "number"
      ? navigator.hardwareConcurrency
      : undefined;

  if (
    nav.connection?.saveData ||
    nav.connection?.effectiveType === "slow-2g" ||
    nav.connection?.effectiveType === "2g" ||
    (typeof memory === "number" && memory <= 2) ||
    (typeof cores === "number" && cores <= 2) ||
    isSlowOrSoftwareGpu()
  ) {
    cachedCap = "ultra-low";
    return cachedCap;
  }

  if (typeof memory === "number" && memory <= 4) {
    cachedCap = "low";
    return cachedCap;
  }

  cachedCap = typeof cores === "number" && cores <= 4 ? "balanced" : null;
  return cachedCap;
}

function subscribeDeviceCap(): () => void {
  // Static for the session — no subscription needed.
  return () => {};
}

/**
 * True only for genuinely constrained devices (≤2 GB RAM, ≤2 cores,
 * Save-Data/2G, software/ancient GPUs, or prefers-reduced-motion).
 * Used to fall back to a single static sky background without affecting
 * modern phones or normal computers.
 */
export function useIsUltraLowEnd(): boolean {
  const prefersReducedMotion = useReducedMotion();
  const deviceCap = useSyncExternalStore(
    subscribeDeviceCap,
    getDeviceCap,
    () => null,
  );
  return prefersReducedMotion || deviceCap === "ultra-low";
}

/**
 * Capability tier — never penalizes modern phones solely for being
 * touch/mobile. Uses hardware memory, CPU cores, network hints, and
 * software-GPU detection.
 */
export function usePerformanceTier(): PerformanceTier {
  const prefersReducedMotion = useReducedMotion();
  const deviceCap = useSyncExternalStore(
    subscribeDeviceCap,
    getDeviceCap,
    () => null,
  );

  if (prefersReducedMotion || deviceCap === "ultra-low") return "low";
  return deviceCap ?? "high";
}
