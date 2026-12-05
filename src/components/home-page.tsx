"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";

import {
  ForegroundRightCloud,
  ForegroundRightTree,
} from "@/components/layout/cinematic-parallax-background";
import { GlobalCanvas } from "@/components/layout/global-canvas";
import { Navbar } from "@/components/layout/navbar";
import { Hero } from "@/components/sections/hero";
import { Services } from "@/components/sections/services";
import { TheatreIntro } from "@/components/sections/theatre-intro";
import { LazySection } from "@/components/ui/lazy-section";
import { SectionSkeleton } from "@/components/ui/section-skeleton";
import { SECTION_IDS } from "@/constants";
import { projectRows, resumeLink, socialLinks, videoItems } from "@/data";
import { useContainerKeyboardScroll } from "@/hooks/use-container-keyboard-scroll";
import { useGestureNavigation } from "@/hooks/use-gesture-navigation";
import { useHashScroll } from "@/hooks/use-hash-scroll";
import { useSectionSettle } from "@/hooks/use-section-settle";
import {
  SCROLL_CONTAINER_ID,
  getScrollContainer,
} from "@/lib/scroll/scroll-container";
import { useTheatreIntro } from "@/providers/theatre-intro-provider";

const VideoShowcase = dynamic(
  () =>
    import("@/components/sections/video-showcase").then(
      (mod) => mod.VideoShowcase,
    ),
  {
    ssr: false,
    loading: () => <SectionSkeleton tone="videos" id={SECTION_IDS.video} />,
  },
);

const WebsitesShowcase = dynamic(
  () =>
    import("@/components/sections/websites-showcase").then(
      (mod) => mod.WebsitesShowcase,
    ),
  {
    ssr: false,
    loading: () => (
      <SectionSkeleton tone="projects" id={SECTION_IDS.projects} />
    ),
  },
);

const About = dynamic(
  () => import("@/components/sections/about").then((mod) => mod.About),
  {
    ssr: false,
    loading: () => <SectionSkeleton tone="services" id={SECTION_IDS.about} />,
  },
);

const Contact = dynamic(
  () => import("@/components/sections/contact").then((mod) => mod.Contact),
  { ssr: false },
);

// P1 hydration: post-enter-only UI (no visual content) splits out of the
// initial client bundle. Both render null / gated button only.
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

/**
 * P1 cold-entry staging: warm the next dynamic chunk well before
 * its LazySection mounts. Stage 1 of the heavy-section pipeline:
 *   Stage 1 (this observer, ~2 viewports out): prefetch JS chunk
 *     → download + evaluation happen off the entry frame.
 *   Stage 2 (LazySection mount margin): mount section + DOM.
 *   Stage 3 (section code): prepare important media (eager first
 *     image/poster, video metadata arm).
 *   Stage 4 (visibility): animations + autoplay begin.
 * Never force-mounts — LazySection still owns mounting.
 */
function SectionChunkPrefetch() {
  useEffect(() => {
    if (typeof window === "undefined" || !("IntersectionObserver" in window))
      return;
    const jobs: { id: string; load: () => Promise<unknown> }[] = [
      {
        id: SECTION_IDS.video,
        load: () => import("@/components/sections/video-showcase"),
      },
      {
        id: SECTION_IDS.projects,
        load: () => import("@/components/sections/websites-showcase"),
      },
      {
        id: SECTION_IDS.contact,
        load: () => import("@/components/sections/contact"),
      },
    ];
    const prefetched = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = entry.target.id;
          const job = jobs.find((j) => j.id === id);
          if (!job || prefetched.has(id)) continue;
          prefetched.add(id);
          void job.load().catch(() => {});
          observer.unobserve(entry.target);
        }
      },
      // ~2 viewports + margin ahead of the 900/2000px mount margins.
      {
        root: getScrollContainer(),
        rootMargin: "0px 0px 2200px 0px",
        threshold: 0,
      },
    );
    // Observe lazily: targets may not exist until first paint.
    const raf = requestAnimationFrame(() => {
      for (const job of jobs) {
        const el = document.getElementById(job.id);
        if (el) observer.observe(el);
      }
    });
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);
  return null;
}

export function HomePage() {
  const { hasEntered } = useTheatreIntro();

  return (
    <>
      {!hasEntered ? <TheatreIntro /> : null}
      <GlobalCanvas />
      <ForegroundRightCloud />
      <ForegroundRightTree />
      <HashScrollSync />
      <SectionChunkPrefetch />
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
          className="scroll-panel relative h-[100dvh] w-full overflow-x-clip overflow-y-auto"
        >
          <Navbar />
          <main id="main-content">
            <Hero />
            <Services />
            <LazySection
              id={SECTION_IDS.video}
              className="section-tone-videos section-placeholder"
              minHeight="100svh"
              // Heavier section (player + media): mount well before entry
              // so chunk evaluation, render, and the first video's byte
              // fetch clear the scroll path before active scrolling
              // arrives instead of bursting mid-gesture.
              rootMargin="0px 0px 2000px 0px"
              srContent={
                <>
                  <h2 className="sr-only">Video Showcase</h2>
                  <dl className="sr-only">
                    {videoItems.map((video) => (
                      <div key={video.id}>
                        <dt>{video.title}</dt>
                        <dd>
                          {video.category} — {video.meta}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </>
              }
            >
              <VideoShowcase />
            </LazySection>
            <LazySection
              id={SECTION_IDS.projects}
              className="section-tone-projects section-placeholder"
              minHeight="100svh"
              // Design Work carries the image showcase — mount early so
              // chunk + image fetches clear the scroll path before entry.
              rootMargin="0px 0px 2000px 0px"
              srContent={
                <>
                  <h2 className="sr-only">Projects</h2>
                  <ul className="sr-only">
                    {projectRows
                      .flatMap((row) => [row.website, ...row.brands])
                      .map((project) => (
                        <li key={project.id}>
                          {project.title} — {project.description}
                        </li>
                      ))}
                  </ul>
                </>
              }
            >
              <WebsitesShowcase />
            </LazySection>
            <LazySection
              id={SECTION_IDS.about}
              className="section-placeholder"
              minHeight="100dvh"
              srContent={
                <>
                  <h2 className="sr-only">
                    About Dhruva — Just a guy, figuring things out.
                  </h2>
                  <p className="sr-only">
                    We&apos;re just a curious bunch of ideas, experiments, and
                    late nights trying to make something meaningful. We learn by
                    building, make mistakes along the way, and keep getting
                    better at what we do. This little corner of the internet is
                    where we put some of that work.
                  </p>
                </>
              }
            >
              <About />
            </LazySection>
            <LazySection
              id={SECTION_IDS.contact}
              className="section-tone-contact section-placeholder"
              minHeight="100svh"
              srContent={
                <>
                  <h2 className="sr-only">
                    Contact — Your brand deserves more than another template.
                  </h2>
                  <p className="sr-only">
                    Tell us about your project — video editing, website
                    development, or brand design.
                  </p>
                  <ul className="sr-only">
                    <li>
                      <a href={resumeLink.href}>View {resumeLink.label}</a>
                    </li>
                    {socialLinks.map((link) => (
                      <li key={link.id}>
                        <a href={link.href}>{link.label}</a>
                      </li>
                    ))}
                  </ul>
                </>
              }
            >
              <Contact />
            </LazySection>
          </main>
        </div>
      </div>
    </>
  );
}
