"use client";

import { useEffect, useRef, useState } from "react";

import { m } from "framer-motion";
import { FileText } from "lucide-react";

import { AnimatedText } from "@/components/motion/animated-text";
import { Parallax3D } from "@/components/motion/parallax-3d";
import { ContactForm } from "@/components/sections/contact-form";
import { SocialIcon } from "@/components/ui/social-icon";
import { resumeLink, socialLinks } from "@/data";
import { useCanPointerReact } from "@/hooks/use-can-pointer-react";
import { useCinematicSection } from "@/hooks/use-cinematic-section";
import { usePerformanceTier } from "@/hooks/use-performance-tier";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useSectionEnterSound } from "@/hooks/use-section-enter-sound";
import { getScrollContainer } from "@/lib/scroll/scroll-container";
import { cn } from "@/lib/utils";
import { useAudio } from "@/providers/audio-provider";

const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

export function Contact() {
  const sectionRef = useRef<HTMLElement>(null);
  const [revealed, setRevealed] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const tier = usePerformanceTier();

  useCinematicSection(sectionRef, "contact");
  useSectionEnterSound(sectionRef, "intro-swell");
  const { play } = useAudio();
  const canHoverTick = useCanPointerReact();
  const hoverTick = canHoverTick ? () => play("ui-hover") : undefined;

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
      {
        root: getScrollContainer(),
        rootMargin: "0px 0px 240px 0px",
        threshold: 0.02,
      },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      id="contact"
      className="section-tone-contact relative z-10 flex min-h-[100vh] min-h-[100dvh] w-full items-center justify-center pt-[max(clamp(84px,11vh,120px),env(safe-area-inset-top))] pb-[max(3rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] lg:py-8 lg:pt-[clamp(84px,11vh,120px)]"
      aria-labelledby="contact-heading"
    >
      <Parallax3D depth={11} tilt={1.8} className="w-full">
        <div className="mx-auto grid w-full max-w-[min(92vw,1160px)] grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-7">
          {/* Left Column — Unified Frosted Clay Card */}
          <m.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
            animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.85,
              ease: APPLE_EASE,
            }}
            className={cn(
              "flex h-full min-w-0 flex-col justify-between rounded-[24px] p-5 sm:p-6 min-[900px]:rounded-[28px] min-[900px]:p-[clamp(24px,3vw,36px)]",
              tier === "low" ? "clay-glass--lite" : "clay-glass",
            )}
          >
            <h2
              id="contact-heading"
              className="font-sans text-[clamp(1.45rem,3.2vw,2.75rem)] leading-[1.04] font-extrabold tracking-[-0.025em] text-[#12151A] uppercase"
            >
              <AnimatedText
                segments="YOUR BRAND DESERVES MORE THAN ANOTHER TEMPLATE."
                level="word"
              />
            </h2>

            <nav
              aria-label="Contact and social links"
              className="mt-4 flex flex-col gap-1 min-[900px]:mt-8 min-[900px]:gap-1.5"
            >
              <a
                href={resumeLink.href}
                target="_blank"
                rel="noopener noreferrer"
                onMouseEnter={hoverTick}
                onClick={() => play("ui-click")}
                className="group inline-flex min-h-[40px] w-fit items-center gap-2.5 text-[rgba(17,17,17,0.8)] transition-[transform,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-1 hover:text-[#111111] focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]/60 lg:min-h-9"
              >
                <FileText
                  className="h-[18px] w-[18px] shrink-0 transition-transform duration-200 ease-out group-hover:scale-105"
                  aria-hidden="true"
                  strokeWidth={1.75}
                />
                <span className="font-sans text-[13.5px] font-medium tracking-[0.01em]">
                  View {resumeLink.label}
                </span>
              </a>

              {socialLinks.map((link) => (
                <SocialIcon key={link.id} link={link} />
              ))}
            </nav>
          </m.div>

          {/* Right Column — Dark Obsidian Glass Form Card */}
          <m.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
            animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.85,
              delay: prefersReducedMotion ? 0 : 0.08,
              ease: APPLE_EASE,
            }}
            className={cn(
              "flex h-full min-w-0 w-full flex-col justify-between rounded-[24px] p-5 sm:p-6 min-[900px]:rounded-[28px] min-[900px]:p-[clamp(22px,2.8vw,32px)]",
              tier === "low" ? "clay-glass--lite" : "clay-glass",
            )}
          >
            <ContactForm />
          </m.div>
        </div>
      </Parallax3D>
    </section>
  );
}
