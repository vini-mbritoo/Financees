import { NextResponse, type NextRequest } from "next/server";

const PRIVATE_PAGE_PREFIXES = [
  "/dashboard",
  "/chat",
  "/accounts",
  "/cards",
  "/transactions",
  "/investments",
  "/planning",
  "/connections",
  "/settings",
];

const PUBLIC_API_PREFIXES = ["/api/v1/auth/", "/api/v1/webhooks/"];

function hasPossibleSession(req: NextRequest): boolean {
  if (req.cookies.get("financees_session")?.value) return true;
  // Cookies do Supabase SSR costumam seguir o padrão sb-<project>-auth-token
  return req.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token") && c.value.length > 0);
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isPrivatePage = PRIVATE_PAGE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  const isProtectedApi =
    pathname.startsWith("/api/v1/") &&
    !PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  // Proteção preliminar de borda (verificação criptográfica real ocorre em cada handler/server component)
  if ((isPrivatePage || isProtectedApi) && !hasPossibleSession(request)) {
    if (isProtectedApi) {
      return NextResponse.json(
        {
          data: null,
          error: { code: "UNAUTHORIZED", message: "Faça login para continuar." },
        },
        {
          status: 401,
          headers: { "Cache-Control": "private, no-store" },
        },
      );
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const response = NextResponse.next();
  if (isPrivatePage || pathname.startsWith("/api/")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  if (pathname.startsWith("/api/v1/")) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/chat/:path*",
    "/accounts/:path*",
    "/cards/:path*",
    "/transactions/:path*",
    "/investments/:path*",
    "/planning/:path*",
    "/connections/:path*",
    "/settings/:path*",
    "/api/v1/:path*",
  ],
};
