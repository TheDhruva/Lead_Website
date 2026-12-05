import type { Metadata, Viewport } from "next";
import Script from "next/script";
import type { ReactNode } from "react";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { JsonLd } from "@/components/seo/json-ld";
import { projectRows, services, siteConfig, videoItems } from "@/data";
import { anton, bowlbyOneSc, instrumentSerif, manrope } from "@/lib/fonts";
import { cn } from "@/lib/utils";
import {
  AnimationProvider,
  AudioProvider,
  PointerEngineProvider,
  SmoothScrollProvider,
  TheatreIntroProvider,
  ThemeProvider,
} from "@/providers";

import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf7f0" },
    { media: "(prefers-color-scheme: dark)", color: "#171211" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: "The Dhruva",
    template: "%s | The Dhruva",
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  authors: [{ name: siteConfig.name }],
  creator: siteConfig.name,
  publisher: siteConfig.name,
  keywords: [
    "DHRUVA",
    "video editing",
    "cinematic portfolio",
    "website development",
    "graphic design",
    "brand identity",
    "motion design",
    "video production",
  ],
  alternates: {
    canonical: "/",
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: "The Dhruva",
    description: siteConfig.description,
    url: "/",
    siteName: siteConfig.name,
    locale: "en_US",
    type: "website",
    images: [
      {
        url: siteConfig.ogImage,
        width: 1200,
        height: 630,
        type: "image/jpeg",
        alt: "The Dhruva",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "The Dhruva",
    description: siteConfig.description,
    images: [siteConfig.ogImage],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    // Single bright-mode logo — no media-selected variants.
    icon: [{ url: "/favicon-light.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-touch-icon.png" }],
  },
  verification: {
    google: "wn066Bmnwr4lhe1YSlcdKq2bCglkJxCHpmdrFyxB7LE",
  },
};

interface RootLayoutProps {
  children: ReactNode;
}

const sameAsLinks = [
  siteConfig.links.instagram,
  siteConfig.links.youtube,
  siteConfig.links.linkedin,
  siteConfig.links.github,
  siteConfig.links.twitter,
].filter(
  (href): href is string =>
    typeof href === "string" && href.startsWith("http"),
);

const portfolioProjects = projectRows.flatMap((row) => [
  row.website,
  ...row.brands,
]);

const structuredData: Record<string, unknown> = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": `${siteConfig.url}/#person`,
      name: "Dhruva",
      alternateName: siteConfig.name,
      url: siteConfig.url,
      description: siteConfig.description,
      image: `${siteConfig.url}/images/about-portrait.webp`,
      jobTitle: "Video Editor, Web Developer & Graphic Designer",
      knowsAbout: [
        "Video Editing",
        "Website Development",
        "Graphic Design",
        "Brand Identity",
        "Motion Design",
      ],
      sameAs: sameAsLinks,
    },
    {
      "@type": "Organization",
      "@id": `${siteConfig.url}/#organization`,
      name: siteConfig.name,
      url: siteConfig.url,
      description: siteConfig.description,
      logo: `${siteConfig.url}/favicon.png`,
      founder: { "@id": `${siteConfig.url}/#person` },
      sameAs: sameAsLinks,
    },
    {
      "@type": "WebSite",
      "@id": `${siteConfig.url}/#website`,
      url: siteConfig.url,
      name: siteConfig.name,
      description: siteConfig.description,
      publisher: { "@id": `${siteConfig.url}/#organization` },
      inLanguage: "en",
    },
    ...services.map((service) => ({
      "@type": "Service",
      "@id": `${siteConfig.url}/#service-${service.id}`,
      name: service.title,
      description: service.description,
      serviceType: service.title,
      provider: { "@id": `${siteConfig.url}/#person` },
      url: `${siteConfig.url}/#services`,
    })),
    {
      "@type": "ItemList",
      "@id": `${siteConfig.url}/#projects`,
      name: "Selected Portfolio Projects",
      itemListElement: portfolioProjects.map((project, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "CreativeWork",
          "@id": `${siteConfig.url}/#project-${project.id}`,
          name: project.title,
          description: project.description,
          genre: project.category,
          keywords: project.tags.join(", "),
          image: project.image.startsWith("http")
            ? project.image
            : `${siteConfig.url}${project.image}`,
          url: project.href?.startsWith("http")
            ? project.href
            : `${siteConfig.url}/#projects`,
          creator: { "@id": `${siteConfig.url}/#person` },
        },
      })),
    },
  ],
};

export default function RootLayout({ children }: RootLayoutProps) {
  // P1: first video poster only (never video files) — warms the video
  // section's cold entry without competing with LCP.
  const firstVideoPoster = videoItems[0]?.poster;

  return (
    <html
      lang="en"
      className={cn(
        manrope.variable,
        instrumentSerif.variable,
        anton.variable,
        bowlbyOneSc.variable,
      )}
      suppressHydrationWarning
    >
      <head>
        <link
          rel="preload"
          href="/series-reel/space.webp"
          as="image"
          type="image/webp"
          imageSrcSet="/series-reel/space-mobile.webp 960w, /series-reel/space.webp 1920w"
          imageSizes="100vw"
          fetchPriority="high"
        />
        {firstVideoPoster ? (
          <link
            rel="preload"
            href={firstVideoPoster}
            as="image"
            type="image/webp"
            fetchPriority="low"
          />
        ) : null}
        {/* Basic layout must never depend on JavaScript. */}
        <noscript>
          <style>{`.st{opacity:1!important;transform:none!important;filter:none!important;clip-path:none!important}`}</style>
        </noscript>
      </head>
      <body className="antialiased">
        <div
          id="theatre-boot"
          className="theatre-boot theatre-curtain"
          aria-hidden="true"
          suppressHydrationWarning
        />
        <Script
          id="theatre-intro-boot"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var r=document.documentElement;if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){r.classList.add('theatre-skip','theatre-done');return;}var t=localStorage.getItem('dhruva-theme');if(t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches)){r.classList.add('dark');}r.classList.add('theatre-active','theatre-locked');}catch(e){}})();`,
          }}
        />
        <ThemeProvider>
          <AnimationProvider>
            <TheatreIntroProvider>
              <AudioProvider>
                <SmoothScrollProvider>
                  <PointerEngineProvider>{children}</PointerEngineProvider>
                </SmoothScrollProvider>
              </AudioProvider>
            </TheatreIntroProvider>
          </AnimationProvider>
        </ThemeProvider>
        <JsonLd data={structuredData} />
        {process.env.NODE_ENV === "production" ? (
          <>
            <Analytics />
            <SpeedInsights sampleRate={0.1} />
          </>
        ) : null}
      </body>
    </html>
  );
}
