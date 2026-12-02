"use client";

import { useRouter } from "next/navigation";
import {
  type DragEvent,
  type FormEvent,
  useCallback,
  useRef,
  useState,
} from "react";

import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  ExternalLink,
  LogOut,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import { getOptimizedMediaUrl, uploadToCloudinary } from "@/lib/cloudinary";
import type { PortfolioItemRow, PortfolioSection } from "@/lib/portfolio-items";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const SECTIONS: {
  id: PortfolioSection;
  label: string;
  categories: string[];
}[] = [
  {
    id: "videos",
    label: "Videos",
    categories: ["MOTION GRAPHIC", "INSTA REEL", "GAMING", "DOCUMENTARY"],
  },
  {
    id: "websites",
    label: "Websites",
    categories: ["WEBSITE", "BRAND IDENTITY"],
  },
  {
    id: "about",
    label: "About Us",
    categories: ["ABOUT", "PORTRAIT"],
  },
];

interface StudioVaultClientProps {
  initialAuthenticated: boolean;
  initialEmail?: string | null;
  initialItems: PortfolioItemRow[];
}

export function StudioVaultClient({
  initialAuthenticated,
  initialEmail,
  initialItems,
}: StudioVaultClientProps) {
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [userEmail, setUserEmail] = useState(initialEmail ?? "");

  // Login state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Manager state
  const [activeTab, setActiveTab] = useState<PortfolioSection>("videos");
  const [items, setItems] = useState<PortfolioItemRow[]>(initialItems);
  const [loadingItems, setLoadingItems] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Upload / Create form state
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [category, setCategory] = useState(SECTIONS[0]!.categories[0]!);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [liveUrl, setLiveUrl] = useState("");
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editLiveUrl, setEditLiveUrl] = useState("");
  const [editOrder, setEditOrder] = useState(0);

  const currentSectionMeta =
    SECTIONS.find((s) => s.id === activeTab) ?? SECTIONS[0]!;

  const refreshItems = useCallback(async () => {
    setLoadingItems(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("portfolio_items")
        .select("*")
        .order("order_index", { ascending: true })
        .order("created_at", { ascending: false });

      if (error) throw error;
      setItems((data ?? []) as PortfolioItemRow[]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load items",
      );
    } finally {
      setLoadingItems(false);
    }
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setAuthError(error.message);
        return;
      }
      setUserEmail(data.user?.email ?? email.trim());
      setAuthenticated(true);
      await refreshItems();
      router.refresh();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setAuthenticated(false);
    setItems([]);
    router.refresh();
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) setFile(dropped);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (!file) {
      setErrorMessage("Select an image or video file to upload.");
      return;
    }
    if (!title.trim()) {
      setErrorMessage("Title is required.");
      return;
    }

    setSubmitting(true);
    setUploadProgress(0);

    try {
      const uploaded = await uploadToCloudinary(file, {
        folder: `dhruva-portfolio/${activeTab}`,
        onProgress: (pct) => setUploadProgress(pct),
      });

      const sectionItems = items.filter((i) => i.section === activeTab);
      const nextOrder =
        sectionItems.length > 0
          ? Math.max(...sectionItems.map((i) => i.order_index)) + 1
          : 0;

      const supabase = createClient();
      const { error } = await supabase.from("portfolio_items").insert({
        section: activeTab,
        category: category.trim().toUpperCase(),
        title: title.trim(),
        description: description.trim() || null,
        media_url: uploaded.secureUrl,
        media_type: uploaded.mediaType,
        public_id: uploaded.publicId || null,
        live_url: liveUrl.trim() || null,
        order_index: nextOrder,
      });

      if (error) throw error;

      setFile(null);
      setTitle("");
      setDescription("");
      setLiveUrl("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setStatusMessage("Saved to portfolio_items.");
      await refreshItems();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Upload or database save failed.",
      );
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
    }
  };

  const startEdit = (item: PortfolioItemRow) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditCategory(item.category);
    setEditDescription(item.description ?? "");
    setEditLiveUrl(item.live_url ?? "");
    setEditOrder(item.order_index);
  };

  const saveEdit = async (id: string) => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("portfolio_items")
        .update({
          title: editTitle.trim(),
          category: editCategory.trim().toUpperCase(),
          description: editDescription.trim() || null,
          live_url: editLiveUrl.trim() || null,
          order_index: Number.isFinite(editOrder) ? editOrder : 0,
        })
        .eq("id", id);

      if (error) throw error;
      setEditingId(null);
      setStatusMessage("Item updated.");
      await refreshItems();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Update failed.");
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("portfolio_items")
        .delete()
        .eq("id", id);
      if (error) throw error;
      setStatusMessage("Item removed.");
      await refreshItems();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const handleMoveOrder = async (item: PortfolioItemRow, delta: -1 | 1) => {
    const sectionItems = items
      .filter((i) => i.section === activeTab)
      .sort((a, b) => a.order_index - b.order_index);
    const idx = sectionItems.findIndex((i) => i.id === item.id);
    const target = sectionItems[idx + delta];
    if (!target) return;

    try {
      const supabase = createClient();
      await Promise.all([
        supabase
          .from("portfolio_items")
          .update({ order_index: target.order_index })
          .eq("id", item.id),
        supabase
          .from("portfolio_items")
          .update({ order_index: item.order_index })
          .eq("id", target.id),
      ]);
      await refreshItems();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Reorder failed.");
    }
  };

  if (!authenticated) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-[#0B0C0E] px-4 py-12 text-[#F6F6F4]">
        <div className="w-full max-w-[400px] border border-[#26272B] bg-[#111215] p-8">
          <p className="font-mono text-[10px] font-medium tracking-[0.22em] text-[#9A9B9F] uppercase">
            PRIVATE ACCESS
          </p>
          <h1 className="mt-2 font-condensed text-3xl tracking-[-0.01em] text-[#F6F6F4] uppercase">
            STUDIO VAULT
          </h1>
          <p className="mt-2 font-mono text-xs leading-relaxed text-[#9A9B9F]">
            Sign in with your Supabase admin credentials to manage portfolio
            media.
          </p>

          <form onSubmit={handleLogin} className="mt-6 flex flex-col gap-4">
            <div>
              <label
                htmlFor="vault-email"
                className="mb-1.5 block font-mono text-[11px] tracking-[0.08em] text-[#D0D1D4] uppercase"
              >
                Email
              </label>
              <input
                id="vault-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="h-11 w-full border border-[#2A2B30] bg-[#0B0C0E] px-3.5 font-mono text-sm text-[#F6F6F4] placeholder:text-[#55565B] focus:border-[#F6F6F4] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="vault-password"
                className="mb-1.5 block font-mono text-[11px] tracking-[0.08em] text-[#D0D1D4] uppercase"
              >
                Password
              </label>
              <input
                id="vault-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="h-11 w-full border border-[#2A2B30] bg-[#0B0C0E] px-3.5 font-mono text-sm text-[#F6F6F4] placeholder:text-[#55565B] focus:border-[#F6F6F4] focus:outline-none"
              />
            </div>

            {authError ? (
              <p
                role="alert"
                className="border border-[#F6F6F4]/25 bg-[#1C1214] px-3 py-2 font-mono text-xs text-[#F6F6F4]"
              >
                {authError}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={authLoading}
              className="mt-2 inline-flex h-11 w-full cursor-pointer items-center justify-center bg-[#F6F6F4] font-mono text-xs font-semibold tracking-[0.12em] text-[#0B0C0E] uppercase transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {authLoading ? "VERIFYING..." : "ENTER VAULT"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const filteredItems = items
    .filter((i) => i.section === activeTab)
    .sort((a, b) => a.order_index - b.order_index);

  return (
    <main className="min-h-[100dvh] bg-[#0B0C0E] px-4 py-8 text-[#F6F6F4] sm:px-8">
      <div className="mx-auto max-w-[1160px]">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#242529] pb-6">
          <div>
            <p className="font-mono text-[10px] tracking-[0.22em] text-[#8E9095] uppercase">
              MEDIA &amp; PROJECT MANAGER
            </p>
            <h1 className="mt-1 font-condensed text-4xl tracking-[-0.01em] text-[#F6F6F4] uppercase">
              STUDIO VAULT
            </h1>
          </div>

          <div className="flex items-center gap-4">
            {userEmail ? (
              <span className="hidden font-mono text-xs text-[#8E9095] sm:inline">
                {userEmail}
              </span>
            ) : null}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex h-10 cursor-pointer items-center gap-2 border border-[#2C2D32] bg-[#111215] px-4 font-mono text-xs font-medium tracking-[0.08em] text-[#F6F6F4] uppercase transition-colors hover:border-[#F6F6F4]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        {/* Section Tabs */}
        <nav
          aria-label="Portfolio sections"
          className="mt-6 flex flex-wrap gap-2 border-b border-[#242529] pb-4"
        >
          {SECTIONS.map((sec) => {
            const count = items.filter((i) => i.section === sec.id).length;
            const active = activeTab === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  setActiveTab(sec.id);
                  setCategory(sec.categories[0] ?? "");
                }}
                className={cn(
                  "inline-flex h-10 cursor-pointer items-center gap-2 border px-4 font-mono text-xs font-semibold tracking-[0.1em] uppercase transition-colors",
                  active
                    ? "border-[#F6F6F4] bg-[#F6F6F4] text-[#0B0C0E]"
                    : "border-[#26272B] bg-[#111215] text-[#A4A6AB] hover:border-[#55565B] hover:text-[#F6F6F4]",
                )}
              >
                <span>{sec.label}</span>
                <span className="tabular-nums opacity-70">({count})</span>
              </button>
            );
          })}
        </nav>

        {/* Feedback */}
        {statusMessage ? (
          <div className="mt-4 border border-[#F6F6F4]/30 bg-[#141518] px-4 py-2.5 font-mono text-xs text-[#F6F6F4]">
            {statusMessage}
          </div>
        ) : null}
        {errorMessage ? (
          <div
            role="alert"
            className="mt-4 border border-[#F6F6F4]/50 bg-[#1F1517] px-4 py-2.5 font-mono text-xs text-[#F6F6F4]"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[400px_1fr]">
          {/* Left: Upload & Create Form */}
          <section className="border border-[#242529] bg-[#111215] p-6">
            <h2 className="font-mono text-xs font-semibold tracking-[0.14em] text-[#F6F6F4] uppercase">
              ADD TO {currentSectionMeta.label}
            </h2>

            <form onSubmit={handleCreate} className="mt-5 flex flex-col gap-4">
              {/* Drag & Drop Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={cn(
                  "flex min-h-[132px] cursor-pointer flex-col items-center justify-center border border-dashed p-4 text-center transition-colors",
                  isDragging
                    ? "border-[#F6F6F4] bg-[#1A1B1F]"
                    : "border-[#323338] bg-[#0B0C0E] hover:border-[#6A6B70]",
                )}
              >
                <Upload
                  className="mb-2 h-5 w-5 text-[#9A9B9F]"
                  aria-hidden="true"
                />
                {file ? (
                  <div className="font-mono text-xs text-[#F6F6F4]">
                    <p className="max-w-[280px] truncate font-semibold">
                      {file.name}
                    </p>
                    <p className="mt-1 text-[11px] text-[#8E9095]">
                      {(file.size / (1024 * 1024)).toFixed(2)} MB ·{" "}
                      {file.type.startsWith("video/")
                        ? "Direct Video Upload"
                        : "Client WebP Compression"}
                    </p>
                  </div>
                ) : (
                  <div className="font-mono text-xs text-[#8E9095]">
                    <p className="text-[#D0D1D4]">
                      Drop image or video here, or click to browse
                    </p>
                    <p className="mt-1 text-[10.5px]">
                      Images auto-compress to WebP · Videos stream via
                      f_auto,q_auto
                    </p>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </div>

              {/* Category */}
              <div>
                <label className="mb-1.5 block font-mono text-[11px] tracking-[0.08em] text-[#B8B9BE] uppercase">
                  Category
                </label>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {currentSectionMeta.categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={cn(
                        "cursor-pointer border px-2.5 py-1 font-mono text-[10px] tracking-[0.08em] uppercase transition-colors",
                        category === cat
                          ? "border-[#F6F6F4] bg-[#F6F6F4] text-[#0B0C0E]"
                          : "border-[#2A2B30] bg-[#0B0C0E] text-[#A4A6AB] hover:border-[#55565B]",
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Category"
                  className="h-10 w-full border border-[#2A2B30] bg-[#0B0C0E] px-3 font-mono text-xs text-[#F6F6F4] focus:border-[#F6F6F4] focus:outline-none"
                />
              </div>

              {/* Title */}
              <div>
                <label
                  htmlFor="item-title"
                  className="mb-1.5 block font-mono text-[11px] tracking-[0.08em] text-[#B8B9BE] uppercase"
                >
                  Title
                </label>
                <input
                  id="item-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Project or video title"
                  className="h-10 w-full border border-[#2A2B30] bg-[#0B0C0E] px-3 font-mono text-xs text-[#F6F6F4] focus:border-[#F6F6F4] focus:outline-none"
                />
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor="item-description"
                  className="mb-1.5 block font-mono text-[11px] tracking-[0.08em] text-[#B8B9BE] uppercase"
                >
                  Description / Meta
                </label>
                <textarea
                  id="item-description"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short description or credit line"
                  className="w-full border border-[#2A2B30] bg-[#0B0C0E] p-3 font-mono text-xs text-[#F6F6F4] focus:border-[#F6F6F4] focus:outline-none"
                />
              </div>

              {/* Optional Live URL */}
              <div>
                <label
                  htmlFor="item-live-url"
                  className="mb-1.5 block font-mono text-[11px] tracking-[0.08em] text-[#B8B9BE] uppercase"
                >
                  Live URL (Optional)
                </label>
                <input
                  id="item-live-url"
                  type="url"
                  value={liveUrl}
                  onChange={(e) => setLiveUrl(e.target.value)}
                  placeholder="https://..."
                  className="h-10 w-full border border-[#2A2B30] bg-[#0B0C0E] px-3 font-mono text-xs text-[#F6F6F4] focus:border-[#F6F6F4] focus:outline-none"
                />
              </div>

              {uploadProgress !== null ? (
                <div className="space-y-1.5">
                  <div className="flex justify-between font-mono text-[10.5px] text-[#B8B9BE]">
                    <span>OPTIMIZING &amp; UPLOADING</span>
                    <span className="tabular-nums">{uploadProgress}%</span>
                  </div>
                  <div className="h-1 w-full bg-[#242529]">
                    <div
                      className="h-full bg-[#F6F6F4] transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 inline-flex h-11 w-full cursor-pointer items-center justify-center bg-[#F6F6F4] font-mono text-xs font-semibold tracking-[0.12em] text-[#0B0C0E] uppercase transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {submitting ? "SAVING..." : "UPLOAD & SAVE"}
              </button>
            </form>
          </section>

          {/* Right: Existing Items */}
          <section className="border border-[#242529] bg-[#111215] p-6">
            <div className="flex items-center justify-between border-b border-[#242529] pb-4">
              <h2 className="font-mono text-xs font-semibold tracking-[0.14em] text-[#F6F6F4] uppercase">
                {currentSectionMeta.label} ITEMS ({filteredItems.length})
              </h2>
              {loadingItems ? (
                <span className="font-mono text-[11px] text-[#8E9095]">
                  SYNCING...
                </span>
              ) : null}
            </div>

            {filteredItems.length === 0 ? (
              <div className="py-16 text-center font-mono text-xs text-[#8E9095]">
                No items in {currentSectionMeta.label} yet. Public site uses
                built-in fallback items until you add one.
              </div>
            ) : (
              <div className="mt-4 flex flex-col gap-3">
                {filteredItems.map((item, idx) => {
                  const isEditing = editingId === item.id;
                  const previewUrl = getOptimizedMediaUrl(
                    item.media_url,
                    item.media_type,
                    480,
                  );

                  return (
                    <article
                      key={item.id}
                      className="border border-[#242529] bg-[#0B0C0E] p-4"
                    >
                      <div className="flex flex-col gap-4 sm:flex-row">
                        {/* Preview */}
                        <div className="relative h-24 w-full shrink-0 overflow-hidden border border-[#242529] bg-[#141518] sm:w-36">
                          {item.media_type === "video" ? (
                            <video
                              src={previewUrl}
                              muted
                              playsInline
                              preload="metadata"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={previewUrl}
                              alt={item.title}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>

                        {/* Metadata or Inline Edit */}
                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <div className="flex flex-col gap-2.5">
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                <input
                                  type="text"
                                  value={editTitle}
                                  onChange={(e) => setEditTitle(e.target.value)}
                                  placeholder="Title"
                                  className="h-9 border border-[#323338] bg-[#111215] px-2.5 font-mono text-xs text-[#F6F6F4]"
                                />
                                <input
                                  type="text"
                                  value={editCategory}
                                  onChange={(e) =>
                                    setEditCategory(e.target.value)
                                  }
                                  placeholder="Category"
                                  className="h-9 border border-[#323338] bg-[#111215] px-2.5 font-mono text-xs text-[#F6F6F4]"
                                />
                              </div>
                              <textarea
                                rows={2}
                                value={editDescription}
                                onChange={(e) =>
                                  setEditDescription(e.target.value)
                                }
                                placeholder="Description"
                                className="w-full border border-[#323338] bg-[#111215] p-2.5 font-mono text-xs text-[#F6F6F4]"
                              />
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_100px]">
                                <input
                                  type="url"
                                  value={editLiveUrl}
                                  onChange={(e) =>
                                    setEditLiveUrl(e.target.value)
                                  }
                                  placeholder="Live URL (optional)"
                                  className="h-9 border border-[#323338] bg-[#111215] px-2.5 font-mono text-xs text-[#F6F6F4]"
                                />
                                <input
                                  type="number"
                                  value={editOrder}
                                  onChange={(e) =>
                                    setEditOrder(Number(e.target.value))
                                  }
                                  aria-label="Order index"
                                  className="h-9 border border-[#323338] bg-[#111215] px-2.5 font-mono text-xs text-[#F6F6F4]"
                                />
                              </div>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => saveEdit(item.id)}
                                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 bg-[#F6F6F4] px-3 font-mono text-[11px] font-semibold text-[#0B0C0E] uppercase"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 border border-[#323338] px-3 font-mono text-[11px] text-[#D0D1D4] uppercase"
                                >
                                  <X className="h-3.5 w-3.5" />
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="border border-[#2A2B30] px-2 py-0.5 font-mono text-[10px] tracking-[0.08em] text-[#B8B9BE] uppercase">
                                  {item.category || "ITEM"} · #
                                  {item.order_index}
                                </span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => handleMoveOrder(item, -1)}
                                    aria-label="Move up"
                                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[#2A2B30] text-[#D0D1D4] hover:border-[#F6F6F4] disabled:opacity-30"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === filteredItems.length - 1}
                                    onClick={() => handleMoveOrder(item, 1)}
                                    aria-label="Move down"
                                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[#2A2B30] text-[#D0D1D4] hover:border-[#F6F6F4] disabled:opacity-30"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => startEdit(item)}
                                    aria-label="Edit item"
                                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[#2A2B30] text-[#D0D1D4] hover:border-[#F6F6F4]"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(item.id)}
                                    aria-label="Delete item"
                                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[#2A2B30] text-[#D0D1D4] hover:border-[#F6F6F4]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>

                              <h3 className="mt-2 font-condensed text-xl tracking-[0.01em] text-[#F6F6F4] uppercase">
                                {item.title}
                              </h3>
                              {item.description ? (
                                <p className="mt-1 line-clamp-2 font-mono text-xs text-[#9A9B9F]">
                                  {item.description}
                                </p>
                              ) : null}
                              {item.live_url ? (
                                <a
                                  href={item.live_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] text-[#D0D1D4] underline underline-offset-4 hover:text-[#F6F6F4]"
                                >
                                  <span>{item.live_url}</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              ) : null}
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
