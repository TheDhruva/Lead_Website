import type { SiteConfig, SocialLink } from "@/types";

const PRODUCTION_SITE_URL = "https://thedhruva.vercel.app";

const configuredUrl =
  typeof process !== "undefined"
    ? process.env.NEXT_PUBLIC_SITE_URL?.trim()
    : undefined;
const vercelUrl =
  typeof process !== "undefined" ? process.env.VERCEL_URL?.trim() : undefined;

function resolveSiteUrl(): string {
  if (configuredUrl) {
    let url: URL;
    try {
      url = new URL(configuredUrl);
    } catch {
      throw new Error("NEXT_PUBLIC_SITE_URL must be an absolute HTTP(S) URL.");
    }

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error("NEXT_PUBLIC_SITE_URL must use HTTP or HTTPS.");
    }

    return url.toString().replace(/\/$/, "");
  }

  if (
    typeof process !== "undefined" &&
    (process.env.VERCEL_ENV === "production" ||
      process.env.NODE_ENV === "production")
  ) {
    return PRODUCTION_SITE_URL;
  }

  return vercelUrl ? `https://${vercelUrl}` : "http://localhost:3000";
}

const siteUrl = resolveSiteUrl();

export const siteConfig: SiteConfig = {
  name: "The Dhruva",
  description:
    "Beautiful websites, powerful visuals, and videos that make your brand impossible to ignore. A cinematic approach to digital presence.",
  url: siteUrl,
  ogImage: "/images/og-cover.jpg",
  links: {
    instagram: process.env.NEXT_PUBLIC_INSTAGRAM_URL ?? "#",
    youtube: process.env.NEXT_PUBLIC_YOUTUBE_URL ?? "#",
    linkedin: process.env.NEXT_PUBLIC_LINKEDIN_URL ?? "#",
    github: process.env.NEXT_PUBLIC_GITHUB_URL ?? "#",
    email: process.env.NEXT_PUBLIC_EMAIL_URL ?? "mailto:hello@dhruva.dev",
    twitter: process.env.NEXT_PUBLIC_TWITTER_URL,
  },
};

function isUsableUrl(value: string | undefined | null): value is string {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 && trimmed !== "#";
}

export const socialLinks: SocialLink[] = [
  {
    id: "instagram",
    label: "Instagram",
    href: siteConfig.links.instagram,
  },
  {
    id: "youtube",
    label: "YouTube",
    href: siteConfig.links.youtube,
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    href: siteConfig.links.linkedin,
  },
  {
    id: "github",
    label: "GitHub",
    href: siteConfig.links.github ?? "",
  },
  {
    id: "email",
    label: "Email",
    href: siteConfig.links.email,
  },
].filter((link) => isUsableUrl(link.href));

/** Opens the PDF in a new tab — file lives in /public */
export const resumeLink = {
  id: "resume",
  label: "Résumé",
  href: "/Resume.pdf",
} as const;
