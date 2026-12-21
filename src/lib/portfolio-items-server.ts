import { createClient } from "@supabase/supabase-js";

import type { PortfolioItemRow } from "@/lib/portfolio-items";

export interface InitialPortfolioData {
  videos: PortfolioItemRow[];
  websites: PortfolioItemRow[];
  about: PortfolioItemRow[];
  loaded: boolean;
}

/**
 * Cookie-less server-side fetch for public portfolio items.
 * Safe for static/ISR rendering without opting routes into dynamic mode.
 */
export async function fetchInitialPortfolioData(): Promise<InitialPortfolioData> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    return { videos: [], websites: [], about: [], loaded: false };
  }

  try {
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await supabase
      .from("portfolio_items")
      .select("*")
      .order("order_index", { ascending: true })
      .order("created_at", { ascending: false });

    if (error || !data) {
      return { videos: [], websites: [], about: [], loaded: false };
    }

    const rows = data as PortfolioItemRow[];
    const videos: PortfolioItemRow[] = [];
    const websites: PortfolioItemRow[] = [];
    const about: PortfolioItemRow[] = [];

    for (const row of rows) {
      if (row.section === "videos") videos.push(row);
      else if (row.section === "websites") websites.push(row);
      else if (row.section === "about") about.push(row);
    }

    return { videos, websites, about, loaded: true };
  } catch {
    return { videos: [], websites: [], about: [], loaded: false };
  }
}
