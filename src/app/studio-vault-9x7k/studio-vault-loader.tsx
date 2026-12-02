"use client";

import dynamic from "next/dynamic";

import type { PortfolioItemRow } from "@/lib/portfolio-items";

const StudioVaultClient = dynamic(
  () => import("./studio-vault-client").then((mod) => mod.StudioVaultClient),
  { ssr: false },
);

export function StudioVaultLoader({
  initialAuthenticated,
  initialEmail,
  initialItems,
}: {
  initialAuthenticated: boolean;
  initialEmail: string | null;
  initialItems: PortfolioItemRow[];
}) {
  return (
    <StudioVaultClient
      initialAuthenticated={initialAuthenticated}
      initialEmail={initialEmail}
      initialItems={initialItems}
    />
  );
}
