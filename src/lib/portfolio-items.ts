import {
  getCloudinaryVideoPoster,
  getOptimizedMediaUrl,
} from "@/lib/cloudinary";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { BuiltProduct, Project, VideoItem } from "@/types";

export type PortfolioSection = "videos" | "websites" | "about";
export type PortfolioMediaType = "image" | "video";

export interface PortfolioItemRow {
  id: string;
  section: PortfolioSection;
  category: string;
  title: string;
  description: string | null;
  media_url: string;
  media_type: PortfolioMediaType;
  public_id: string | null;
  live_url: string | null;
  order_index: number;
  created_at: string;
}

/**
 * Fetches portfolio items for a section ordered by `order_index` ascending
 * and `created_at` descending. Returns an empty array if Supabase is not
 * configured or the query fails so callers can gracefully use fallbacks.
 */
export async function fetchPortfolioItems(
  section: PortfolioSection,
): Promise<PortfolioItemRow[]> {
  if (!isSupabaseConfigured()) return [];

  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("portfolio_items")
      .select("*")
      .eq("section", section)
      .order("order_index", { ascending: true })
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return data as PortfolioItemRow[];
  } catch {
    return [];
  }
}

export function mapRowToVideoItem(row: PortfolioItemRow): VideoItem {
  const catUpper = row.category.toUpperCase();
  const isPortrait = catUpper.includes("REEL") || catUpper.includes("PORTRAIT");
  const desktopSrc = getOptimizedMediaUrl(row.media_url, "video", 1440);
  const mobileSrc = getOptimizedMediaUrl(row.media_url, "video", 720);
  const poster =
    row.media_type === "image"
      ? getOptimizedMediaUrl(row.media_url, "image", 960)
      : getCloudinaryVideoPoster(row.media_url, 960);

  return {
    id: row.id,
    title: row.title,
    category: row.category || "Video",
    meta: row.description?.trim() || row.category || "Video",
    duration: "",
    poster,
    src: desktopSrc,
    mobileSrc,
    aspect: isPortrait ? "portrait" : "landscape",
  };
}

export function mapRowToProject(row: PortfolioItemRow): Project {
  const isBrand = row.category.toUpperCase().includes("BRAND");
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    category: row.category || (isBrand ? "Brand Identity" : "Website"),
    tags: row.category ? [row.category] : [],
    image: getOptimizedMediaUrl(row.media_url, "image", 1400),
    imageAlt: `${row.title} preview`,
    variant: isBrand ? "brand" : "website",
    href: row.live_url?.trim() || "#contact",
  };
}

export function mapRowsToAboutData(rows: PortfolioItemRow[]): {
  portrait: { src: string; alt: string } | null;
  products: BuiltProduct[];
} {
  let portrait: { src: string; alt: string } | null = null;
  const products: BuiltProduct[] = [];

  for (const row of rows) {
    if (
      !portrait &&
      row.media_type === "image" &&
      row.category.trim().toUpperCase() === "PORTRAIT"
    ) {
      portrait = {
        src: getOptimizedMediaUrl(row.media_url, "image", 800),
        alt: row.title || "Portrait",
      };
      continue;
    }

    products.push({
      id: row.id,
      name: row.title,
      description: row.description ?? "",
      category: row.category || "ABOUT",
      tags: row.category ? [row.category] : [],
      image: row.media_url
        ? getOptimizedMediaUrl(row.media_url, "image", 800)
        : null,
      imageAlt: `${row.title} preview`,
      href: row.live_url?.trim() || undefined,
    });
  }

  return { portrait, products };
}
