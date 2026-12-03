"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

import { LayoutGroup, m } from "framer-motion";
import { Menu, X } from "lucide-react";
import { createPortal } from "react-dom";

import { MuteButton } from "@/components/ui/mute-button";
import { NAV_ITEMS, SECTION_IDS, SECTION_ORDER } from "@/constants";
import { useActiveSection } from "@/hooks/use-active-section";
import { useNavMetrics } from "@/hooks/use-nav-metrics";
import { usePerformanceTier } from "@/hooks/use-performance-tier";
import { useSfxHandlers } from "@/hooks/use-sfx-handlers";
import { lockScrollPanel, unlockScrollPanel } from "@/lib/scroll/scroll-lock";
import { cn } from "@/lib/utils";

/** Active-section observation resolves against the canonical order. */
const SECTION_LIST = SECTION_ORDER;

/**
 * Minimal editorial top navigation — a transparent bar attached edge to
 * edge at the very top (macOS menu-bar style), no background, no border,
 * no shadow. Mobile: sticky so it stays attached while scrolling.
 * Desktop: absolute, scrolling away with the page unchanged.
 * Section links live in the menu sheet below lg; desktop uses CTAs.
 */
export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [portalMounted, setPortalMounted] = useState(false);
  const [clickedId, setClickedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const menuId = useId();
  const navRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const { displayId, scrollToSection } = useActiveSection(SECTION_LIST);
  const { play, onClick } = useSfxHandlers();
  const tier = usePerformanceTier();
  const navBlur =
    tier === "high"
      ? "blur(20px) saturate(160%)"
      : tier === "balanced"
        ? "blur(8px)"
        : undefined;
  const activeNavId =
    clickedId && clickedId !== displayId ? clickedId : displayId;

  useEffect(() => {
    if (!clickedId) return;
    const t = window.setTimeout(() => setClickedId(null), 1100);
    return () => window.clearTimeout(t);
  }, [clickedId]);

  useNavMetrics(navRef);

  // Portal target exists only on the client — the menu overlay renders
  // at document level so the navbar's backdrop-filter can never become
  // its containing block (fixed inset-0 then means the real viewport).
  // Deferred to a post-paint frame (not synchronous in the effect body):
  // the menu can only open on user input, long after first paint, so
  // this never delays anything visible.
  useEffect(() => {
    const raf = requestAnimationFrame(() => setPortalMounted(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  useEffect(() => {
    if (!menuOpen) return;

    lockScrollPanel();

    const menu = document.getElementById(menuId);
    const focusable = menu
      ? Array.from(
          menu.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
          ),
        )
      : [];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    first?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
        return;
      }

      if (event.key !== "Tab" || focusable.length === 0) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);

    const trigger = menuButtonRef.current;

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      unlockScrollPanel();
      trigger?.focus();
    };
  }, [menuOpen, closeMenu, menuId]);

  const go = (href: string) => {
    // One quiet tick per user-activated navigation — never on scroll.
    play("nav-click");
    // Release the menu lock BEFORE starting travel so the unlock effect
    // never restores the stale pre-menu scroll position over the tween
    // (unlock also guards via the navigating flag — belt and suspenders).
    closeMenu();
    scrollToSection(href);
  };

  const framerNavPills = [
    {
      id: SECTION_IDS.services,
      label: "SERVICES",
      href: `#${SECTION_IDS.services}`,
    },
    { id: SECTION_IDS.video, label: "VIDEOS", href: `#${SECTION_IDS.video}` },
    {
      id: SECTION_IDS.projects,
      label: "WEBSITES",
      href: `#${SECTION_IDS.projects}`,
    },
    { id: SECTION_IDS.about, label: "ABOUT US", href: `#${SECTION_IDS.about}` },
  ];

  const filledId = hoveredId ?? activeNavId ?? SECTION_IDS.contact;
  const isDarkSection =
    displayId === SECTION_IDS.video ||
    displayId === SECTION_IDS.projects ||
    displayId === SECTION_IDS.about ||
    displayId === SECTION_IDS.contact;
  const pillFillClass = isDarkSection
    ? "pointer-events-none absolute inset-0 z-0 rounded-full border border-[rgba(246,246,244,0.22)] bg-[rgba(246,246,244,0.16)] shadow-[inset_0_1px_2px_rgba(255,255,255,0.22),0_4px_12px_rgba(0,0,0,0.25)]"
    : "pointer-events-none absolute inset-0 z-0 rounded-full bg-gradient-to-b from-[#2C2C32] to-[#0D0D10] shadow-[inset_0_2px_3px_rgba(255,255,255,0.32),inset_0_-3px_6px_rgba(0,0,0,0.7),0_4px_12px_rgba(17,17,17,0.32)]";
  const fillTransition = {
    type: "spring" as const,
    stiffness: 360,
    damping: 22,
    mass: 0.75,
  };

  return (
    <>
      <nav
        ref={navRef}
        aria-label="Primary"
        className="navbar fixed top-[max(12px,env(safe-area-inset-top))] right-0 left-0 z-50 flex justify-center pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] sm:top-[20px]"
      >
        <LayoutGroup id="navbar-pill-fill">
          <div
            onMouseLeave={() => setHoveredId(null)}
            style={
              navBlur
                ? { WebkitBackdropFilter: navBlur, backdropFilter: navBlur }
                : undefined
            }
            className={cn(
              "navbar__inner relative z-10 flex h-[52px] w-[min(92%,1160px)] items-center justify-between gap-2 rounded-full p-[6px_6px_6px_10px] transition-[background-color,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:gap-3",
              isDarkSection
                ? "border border-[rgba(246,246,244,0.22)] shadow-[inset_0_2px_4px_rgba(255,255,255,0.16),inset_0_-3px_8px_rgba(0,0,0,0.45),0_14px_34px_rgba(0,0,0,0.28),0_3px_8px_rgba(0,0,0,0.14)]"
                : "border border-[rgba(255,255,255,0.68)] shadow-[inset_0_2px_4px_rgba(255,255,255,0.88),inset_0_-3px_8px_rgba(17,17,17,0.09),0_14px_34px_rgba(17,17,17,0.10),0_3px_8px_rgba(17,17,17,0.06)]",
              tier === "low"
                ? isDarkSection
                  ? "bg-[rgba(14,14,18,0.92)]"
                  : "bg-[rgba(245,244,240,0.92)]"
                : isDarkSection
                  ? "bg-[rgba(14,14,18,0.58)]"
                  : "bg-[rgba(255,255,255,0.38)]",
            )}
          >
            {/* LEFT — wordmark (scrolls to top) */}
            <a
              href={`#${SECTION_IDS.work}`}
              onMouseEnter={() => setHoveredId(SECTION_IDS.work)}
              onClick={(event) => {
                event.preventDefault();
                setClickedId(SECTION_IDS.work);
                go(`#${SECTION_IDS.work}`);
              }}
              className={cn(
                "navbar__wordmark relative inline-flex h-[40px] shrink-0 items-center rounded-full px-3.5 font-sans text-[13px] font-bold tracking-[0.06em] uppercase transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 sm:px-4",
                isDarkSection
                  ? "focus-visible:ring-[#F6F6F4]/70"
                  : "focus-visible:ring-[#111111]",
                filledId === SECTION_IDS.work || isDarkSection
                  ? "text-[#F6F6F4]"
                  : "text-[#111111]",
              )}
              aria-label="THE DHRUVA — back to top"
            >
              {filledId === SECTION_IDS.work ? (
                <m.span
                  layoutId="navbar-pill-fill"
                  transition={fillTransition}
                  aria-hidden="true"
                  className={pillFillClass}
                />
              ) : null}
              <span className="relative z-10">THE&nbsp;DHRUVA</span>
            </a>

            {/* CENTER — minimalist links with shared bouncy fill */}
            <div className="hidden items-center gap-2 lg:flex">
              {framerNavPills.map((item) => {
                const isFilled = filledId === item.id;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    onMouseEnter={() => setHoveredId(item.id)}
                    onClick={(event) => {
                      event.preventDefault();
                      setClickedId(item.id);
                      go(item.href);
                    }}
                    className={cn(
                      "relative inline-flex h-[38px] items-center rounded-full px-4 font-sans text-[11.5px] font-medium tracking-[0.08em] uppercase transition-colors duration-200",
                      isFilled
                        ? "text-[#F6F6F4]"
                        : isDarkSection
                          ? "text-[rgba(246,246,244,0.72)] hover:text-[#F6F6F4]"
                          : "text-[rgba(17,17,17,0.72)] hover:text-[#111111]",
                    )}
                  >
                    {isFilled ? (
                      <m.span
                        layoutId="navbar-pill-fill"
                        transition={fillTransition}
                        aria-hidden="true"
                        className={pillFillClass}
                      />
                    ) : null}
                    <span className="relative z-10">{item.label}</span>
                  </a>
                );
              })}
            </div>

            {/* RIGHT — Music toggle + Concentric CTA + mobile menu */}
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <MuteButton tone={isDarkSection ? "dark" : "light"} />
              <button
                type="button"
                onMouseEnter={() => setHoveredId(SECTION_IDS.contact)}
                onClick={() => {
                  setClickedId(SECTION_IDS.contact);
                  go(`#${SECTION_IDS.contact}`);
                }}
                className={cn(
                  "relative inline-flex h-[40px] shrink-0 cursor-pointer items-center justify-center rounded-full px-3.5 font-sans text-[11px] font-semibold tracking-[0.08em] uppercase transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 max-[380px]:px-2.5 max-[380px]:text-[10.5px] sm:px-5 sm:text-[11.5px]",
                  isDarkSection
                    ? "focus-visible:ring-[#F6F6F4]/70"
                    : "focus-visible:ring-[#111111]",
                  filledId === SECTION_IDS.contact || isDarkSection
                    ? "text-[#F6F6F4]"
                    : "text-[#111111]",
                )}
                aria-label="Contact Us — go to contact"
              >
                {filledId === SECTION_IDS.contact ? (
                  <m.span
                    layoutId="navbar-pill-fill"
                    transition={fillTransition}
                    aria-hidden="true"
                    className={pillFillClass}
                  />
                ) : null}
                <span className="relative z-10">CONTACT US</span>
              </button>
              <button
                ref={menuButtonRef}
                type="button"
                className={cn(
                  "inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,border-color,box-shadow,color,transform] duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 lg:hidden",
                  isDarkSection
                    ? "border border-[rgba(246,246,244,0.24)] bg-[rgba(246,246,244,0.12)] text-[#F6F6F4] shadow-[inset_0_1px_2px_rgba(255,255,255,0.22),0_4px_12px_rgba(0,0,0,0.25)] hover:bg-[rgba(246,246,244,0.20)] focus-visible:ring-[#F6F6F4]/70"
                    : "border border-[rgba(255,255,255,0.65)] bg-[rgba(255,255,255,0.42)] text-[#111111] shadow-[inset_0_2px_4px_rgba(255,255,255,0.88),inset_0_-3px_6px_rgba(17,17,17,0.10),0_4px_12px_rgba(17,17,17,0.08)] hover:bg-[rgba(255,255,255,0.58)] focus-visible:ring-[#111111]",
                )}
                aria-expanded={menuOpen}
                aria-controls={menuId}
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                onClick={() => {
                  onClick();
                  setMenuOpen((open) => !open);
                }}
              >
                {menuOpen ? (
                  <X className="h-5 w-5" aria-hidden="true" strokeWidth={2} />
                ) : (
                  <Menu
                    className="h-5 w-5"
                    aria-hidden="true"
                    strokeWidth={2}
                  />
                )}
              </button>
            </div>
          </div>
        </LayoutGroup>

        {/* Mobile menu sheet lives here in the tree only as null — the
            real overlay is portalled to document.body below, outside the
            navbar's backdrop-filter containing context. */}
      </nav>
      {/* Fullscreen menu overlay at root level: genuinely 100vw × 100vh,
          immune to navbar filter/transform containment, and correct
          across chrome expand/retract, scroll, rotation, and height
          changes (fixed anchors track the visual viewport). */}
      {portalMounted && menuOpen
        ? createPortal(
            <div className="fixed inset-0 z-[70] flex items-start justify-center px-3 pt-[max(12px,env(safe-area-inset-top))] lg:hidden">
              <button
                type="button"
                aria-label="Close menu"
                onClick={closeMenu}
                className="absolute inset-0 cursor-default bg-black/25 backdrop-blur-sm"
              />
              <div
                id={menuId}
                role="dialog"
                aria-modal="true"
                aria-label="Menu"
                style={
                  navBlur
                    ? { WebkitBackdropFilter: navBlur, backdropFilter: navBlur }
                    : undefined
                }
                className={cn(
                  "nav-menu-panel relative z-10 w-full max-w-[460px] rounded-[28px] border-[1.5px] border-[rgba(255,255,255,0.72)] p-5 shadow-[inset_0_2px_4px_rgba(255,255,255,0.9),inset_0_-4px_10px_rgba(17,17,17,0.08),0_24px_60px_rgba(17,17,17,0.2)]",
                  tier === "low"
                    ? "bg-[rgba(246,246,244,0.96)]"
                    : "bg-[rgba(255,255,255,0.74)]",
                )}
              >
                <div className="flex h-10 items-center justify-between px-1">
                  <span className="font-sans text-[13px] font-bold tracking-[0.2em] text-[#111111] uppercase">
                    The&nbsp;Dhruva
                  </span>
                  <button
                    type="button"
                    onClick={closeMenu}
                    aria-label="Close menu"
                    className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[rgba(255,255,255,0.7)] bg-[rgba(255,255,255,0.55)] text-[#111111] shadow-[inset_0_2px_3px_rgba(255,255,255,0.9),inset_0_-2px_5px_rgba(17,17,17,0.10),0_4px_10px_rgba(17,17,17,0.08)] transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]"
                  >
                    <X
                      className="h-4.5 w-4.5"
                      aria-hidden="true"
                      strokeWidth={2}
                    />
                  </button>
                </div>
                <ul className="mt-3 flex flex-col gap-1.5">
                  {NAV_ITEMS.map((item, index) => {
                    const id = item.href.replace("#", "");
                    const isActive = displayId === id;

                    return (
                      <li
                        key={item.href}
                        className="nav-menu-item"
                        style={{
                          ["--nav-item-delay" as string]: `${index * 45}ms`,
                        }}
                      >
                        <a
                          href={item.href}
                          onClick={(event) => {
                            event.preventDefault();
                            go(item.href);
                          }}
                          aria-current={isActive ? "true" : undefined}
                          className={cn(
                            "flex min-h-[48px] items-center justify-between rounded-2xl px-4 py-2.5 font-sans text-[13px] font-semibold tracking-[0.12em] uppercase transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]",
                            isActive
                              ? "bg-gradient-to-b from-[#2C2C32] to-[#0D0D10] text-[#F6F6F4] shadow-[inset_0_2px_3px_rgba(255,255,255,0.28),inset_0_-3px_6px_rgba(0,0,0,0.65),0_6px_14px_rgba(17,17,17,0.22)]"
                              : "border border-transparent text-[#111111]/85 hover:border-[rgba(255,255,255,0.6)] hover:bg-[rgba(255,255,255,0.5)] hover:text-[#111111]",
                          )}
                        >
                          <span>{item.label}</span>
                          <span
                            aria-hidden="true"
                            className={cn(
                              "text-xs transition-[opacity,transform] duration-200",
                              isActive
                                ? "translate-x-0 text-[#F6F6F4] opacity-100"
                                : "-translate-x-1 text-[#111111]/50 opacity-0",
                            )}
                          >
                            →
                          </span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
