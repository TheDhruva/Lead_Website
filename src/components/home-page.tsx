"use client";

import dynamic from "next/dynamic";

import {
  ForegroundRightCloud,
  ForegroundRightTree,
} from "@/components/layout/cinematic-parallax-background";
import { GlobalCanvas } from "@/components/layout/global-canvas";
import { Navbar } from "@/components/layout/navbar";
import { About } from "@/components/sections/about";
import { Contact } from "@/components/sections/contact";
import { Hero } from "@/components/sections/hero";
import { Services } from "@/components/sections/services";
import { TheatreIntro } from "@/components/sections/theatre-intro";
import { VideoShowcase } from "@/components/sections/video-showcase";
import { WebsitesShowcase } from "@/components/sections/websites-showcase";
import { useContainerKeyboardScroll } from "@/hooks/use-container-keyboard-scroll";
import { useGestureNavigation } from "@/hooks/use-gesture-navigation";
import { useHashScroll } from "@/hooks/use-hash-scroll";
import { useSectionSettle } from "@/hooks/use-section-settle";
import type { InitialPortfolioData } from "@/lib/portfolio-items-server";
import { SCROLL_CONTAINER_ID } from "@/lib/scroll/scroll-container";
import { useTheatreIntro } from "@/providers/theatre-intro-provider";

// P1 hydration: post-enter-only UI (no visual content) splits out of the
// initial client bundle. Renders null / gated button only.
const AudioGestureUnlock = dynamic(
  () =>
    import("@/components/audio-gesture-unlock").then(
      (mod) => mod.AudioGestureUnlock,
    ),
  { ssr: false },
);

function HashScrollSync() {
  useHashScroll();
  useContainerKeyboardScroll();
  useSectionSettle();
  useGestureNavigation();
  return null;
}

interface HomePageProps {
  initialPortfolio?: InitialPortfolioData;
}

export function HomePage({ initialPortfolio }: HomePageProps) {
  const { hasEntered } = useTheatreIntro();
  const serverLoaded = initialPortfolio?.loaded ?? false;

  return (
    <>
      {!hasEntered ? <TheatreIntro /> : null}
      <GlobalCanvas />
      <ForegroundRightCloud />
      <ForegroundRightTree />
      <HashScrollSync />
      <AudioGestureUnlock />
      <div data-page-shell className="relative h-[100dvh] overflow-x-clip">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-[110] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
        >
          Skip to content
        </a>
        <div
          id={SCROLL_CONTAINER_ID}
          className="scroll-panel relative h-[100dvh] w-full overflow-x-clip overflow-y-auto overscroll-y-contain"
        >
          <Navbar />
          <main id="main-content">
            <Hero />
            <Services />
            <VideoShowcase
              initialRows={initialPortfolio?.videos}
              serverLoaded={serverLoaded}
            />
            <WebsitesShowcase
              initialRows={initialPortfolio?.websites}
              serverLoaded={serverLoaded}
            />
            <About
              initialRows={initialPortfolio?.about}
              serverLoaded={serverLoaded}
            />
            <Contact />
          </main>
        </div>
      </div>
    </>
  );
}
