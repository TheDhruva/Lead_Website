"use client";

import { AnimatePresence, m } from "framer-motion";
import { Volume2, VolumeX } from "lucide-react";

import { usePerformanceTier } from "@/hooks/use-performance-tier";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils";
import { useAudio } from "@/providers/audio-provider";

const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

interface MuteButtonProps {
  className?: string;
}

export function MuteButton({ className }: MuteButtonProps) {
  const prefersReducedMotion = useReducedMotion();
  const tier = usePerformanceTier();
  const { muted, toggleMute, play, unlockAudio, unlocked } = useAudio();
  const glassBlur =
    tier === "high"
      ? "blur(14px) saturate(160%)"
      : tier === "balanced"
        ? "blur(8px)"
        : undefined;

  const isOff = !unlocked || muted;

  return (
    <m.button
      type="button"
      aria-label={
        !unlocked
          ? "Start ambient audio"
          : muted
            ? "Unmute ambient audio"
            : "Mute ambient audio"
      }
      title={
        !unlocked
          ? "Start ambient audio"
          : muted
            ? "Unmute ambient audio"
            : "Mute ambient audio"
      }
      aria-pressed={unlocked ? !muted : false}
      initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{
        duration: prefersReducedMotion ? 0 : 0.35,
        ease: APPLE_EASE,
      }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
      onClick={() => {
        if (!unlocked) {
          unlockAudio();
          return;
        }

        play("ui-click");
        toggleMute();
      }}
      style={
        glassBlur
          ? { WebkitBackdropFilter: glassBlur, backdropFilter: glassBlur }
          : undefined
      }
      className={cn(
        "relative inline-flex h-[40px] w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-full",
        // Glassmorphism + Claymorphism hybrid: translucent frosted shell + soft inflated 3D inner/outer depth
        "border border-[rgba(255,255,255,0.65)]",
        tier === "low"
          ? "bg-[rgba(246,246,244,0.92)]"
          : "bg-[rgba(255,255,255,0.42)] hover:bg-[rgba(255,255,255,0.58)]",
        "shadow-[inset_0_2px_4px_rgba(255,255,255,0.88),inset_0_-3px_6px_rgba(17,17,17,0.12),0_6px_14px_rgba(17,17,17,0.10),0_2px_4px_rgba(17,17,17,0.06)]",
        "active:shadow-[inset_0_2px_5px_rgba(17,17,17,0.16),inset_0_-1px_2px_rgba(255,255,255,0.65),0_2px_6px_rgba(17,17,17,0.08)]",
        "text-[#111111] transition-[background-color,box-shadow,transform] duration-200",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]",
        className,
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        {isOff ? (
          <m.span
            key="off"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.8 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.16,
              ease: APPLE_EASE,
            }}
            className="flex items-center justify-center"
          >
            <VolumeX
              className="h-4 w-4 text-[#111111]/75"
              strokeWidth={1.85}
              aria-hidden="true"
            />
          </m.span>
        ) : (
          <m.span
            key="on"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.8 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.16,
              ease: APPLE_EASE,
            }}
            className="flex items-center justify-center"
          >
            <Volume2
              className="h-4 w-4 text-[#111111]"
              strokeWidth={1.85}
              aria-hidden="true"
            />
          </m.span>
        )}
      </AnimatePresence>
    </m.button>
  );
}
