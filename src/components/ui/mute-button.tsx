"use client";

import { AnimatePresence, m } from "framer-motion";
import { Volume2, VolumeX } from "lucide-react";

import { MEDIA_DESKTOP } from "@/constants/breakpoints";
import { useMediaQuery } from "@/hooks/use-media-query";
import { usePerformanceTier } from "@/hooks/use-performance-tier";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils";
import { useAudio } from "@/providers/audio-provider";

const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

interface MuteButtonProps {
  className?: string;
  tone?: "light" | "dark";
}

export function MuteButton({ className, tone = "light" }: MuteButtonProps) {
  const isDark = tone === "dark";
  const prefersReducedMotion = useReducedMotion();
  const tier = usePerformanceTier();
  const isDesktop = useMediaQuery(MEDIA_DESKTOP);
  const { muted, toggleMute, play, unlockAudio, unlocked } = useAudio();
  const glassBlur = !isDesktop
    ? undefined
    : tier === "high"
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
        isDark
          ? "border border-[rgba(246,246,244,0.24)] text-[#F6F6F4]"
          : "border border-[rgba(255,255,255,0.65)] text-[#111111]",
        tier === "low"
          ? isDark
            ? "bg-[rgba(22,22,26,0.92)]"
            : "bg-[rgba(246,246,244,0.92)]"
          : isDark
            ? "bg-[rgba(246,246,244,0.12)] hover:bg-[rgba(246,246,244,0.20)]"
            : "bg-[rgba(255,255,255,0.42)] hover:bg-[rgba(255,255,255,0.58)]",
        isDark
          ? "shadow-[inset_0_1px_2px_rgba(255,255,255,0.22),inset_0_-3px_6px_rgba(0,0,0,0.45),0_6px_14px_rgba(0,0,0,0.24)]"
          : "shadow-[inset_0_2px_4px_rgba(255,255,255,0.88),inset_0_-3px_6px_rgba(17,17,17,0.12),0_6px_14px_rgba(17,17,17,0.10),0_2px_4px_rgba(17,17,17,0.06)]",
        "transition-[background-color,border-color,box-shadow,color,transform] duration-300",
        isDark
          ? "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6F6F4]/70"
          : "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]",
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
              className={cn(
                "h-4 w-4",
                isDark ? "text-[#F6F6F4]/75" : "text-[#111111]/75",
              )}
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
              className={cn(
                "h-4 w-4",
                isDark ? "text-[#F6F6F4]" : "text-[#111111]",
              )}
              strokeWidth={1.85}
              aria-hidden="true"
            />
          </m.span>
        )}
      </AnimatePresence>
    </m.button>
  );
}
