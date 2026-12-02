import type { Metadata } from "next";

import type { PortfolioItemRow } from "@/lib/portfolio-items";
import { createClient } from "@/lib/supabase/server";

import { StudioVaultLoader } from "./studio-vault-loader";

export const metadata: Metadata = {
  title: "Studio Vault",
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = "force-dynamic";

export default async function StudioVaultPage() {
  const adminUserId = process.env.ADMIN_USER_ID?.trim();
  let isAdmin = false;
  let userEmail: string | null = null;
  let initialItems: PortfolioItemRow[] = [];

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    isAdmin = Boolean(user?.id && adminUserId && user.id === adminUserId);
    userEmail = user?.email ?? null;

    if (isAdmin) {
      const { data } = await supabase
        .from("portfolio_items")
        .select("*")
        .order("order_index", { ascending: true })
        .order("created_at", { ascending: false });

      initialItems = (data ?? []) as PortfolioItemRow[];
    }
  } catch {
    isAdmin = false;
  }

  return (
    <StudioVaultLoader
      initialAuthenticated={isAdmin}
      initialEmail={userEmail}
      initialItems={initialItems}
    />
  );
}
