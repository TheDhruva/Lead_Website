import { type NextRequest, NextResponse } from "next/server";

import { createServerClient } from "@supabase/ssr";

const GATE_COOKIE_NAME = "studio_vault_gate";
const GATE_COOKIE_MAX_AGE_SEC = 60 * 30; // 30 minutes

export async function middleware(req: NextRequest) {
  const adminUserId = process.env.ADMIN_USER_ID?.trim();
  const adminGateKey = process.env.ADMIN_GATE_KEY?.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  // Fail closed: if core gate/auth config is missing, pretend the route does not exist.
  if (!adminUserId || !adminGateKey || !supabaseUrl || !supabaseKey) {
    return NextResponse.rewrite(new URL("/404", req.url));
  }

  // 1. Secret query unlock: set short-lived HTTP-only gate cookie & strip query param
  const unlockKey = req.nextUrl.searchParams.get("unlock");
  if (unlockKey && unlockKey === adminGateKey) {
    const cleanUrl = req.nextUrl.clone();
    cleanUrl.searchParams.delete("unlock");
    const redirectRes = NextResponse.redirect(cleanUrl);
    redirectRes.cookies.set(GATE_COOKIE_NAME, adminGateKey, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/studio-vault-9x7k",
      maxAge: GATE_COOKIE_MAX_AGE_SEC,
    });
    return redirectRes;
  }

  // 2. Validate authenticated user server-side with supabase.auth.getUser()
  let response = NextResponse.next({ request: req });
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return req.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          req.cookies.set(name, value);
        });
        response = NextResponse.next({ request: req });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAdminSession = Boolean(user?.id && user.id === adminUserId);
  const hasValidGateCookie =
    req.cookies.get(GATE_COOKIE_NAME)?.value === adminGateKey;

  if (isAdminSession || hasValidGateCookie) {
    return response;
  }

  // 3. Unauthorized: rewrite to /404 so the route is completely invisible
  return NextResponse.rewrite(new URL("/404", req.url));
}

export const config = {
  matcher: ["/studio-vault-9x7k", "/studio-vault-9x7k/:path*"],
};
