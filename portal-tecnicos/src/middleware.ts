/**
 * Middleware Central de Seguridad y Control de Acceso
 * ----------------------------------------------------------------------------
 * Intercepta todas las rutas del portal exigiendo sesión activa y segundo
 * factor 2FA verificado, permitiendo únicamente los activos estáticos del
 * manifiesto e íconos PWA necesarios para instalar la App en Android.
 */

import { defineMiddleware } from "astro:middleware";
import { SESSION_COOKIE_NAME } from "./lib/config";
import { ensureDatabaseReady } from "./lib/db/schema";
import { findActiveSessionByToken } from "./lib/db/sessionsRepo";
import { verifySameOrigin } from "./lib/security/csrf";

const STATIC_PWA_PATHS = new Set([
  "/favicon.ico",
  "/favicon.png",
  "/manifest.webmanifest",
  "/sw.js",
  "/offline.html",
]);

const PUBLIC_PATHS = new Set(["/login", "/api/auth/login", "/api/health"]);
const PRE_2FA_PATHS = new Set([
  "/setup-2fa",
  "/verify-2fa",
  "/api/auth/setup-2fa",
  "/api/auth/verify-2fa",
  "/api/auth/logout",
]);

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;

  // Permitir recursos estáticos compilados e íconos/manifiesto PWA públicos
  if (
    pathname.startsWith("/_astro/") ||
    pathname.startsWith("/icons/") ||
    STATIC_PWA_PATHS.has(pathname)
  ) {
    const res = await next();
    if (pathname === "/sw.js") {
      const headers = new Headers(res.headers);
      headers.set("Cache-Control", "no-cache, no-store, must-revalidate");
      headers.set("Service-Worker-Allowed", "/");
      return new Response(res.body, { status: res.status, headers });
    }
    return res;
  }

  // Verificar mismo origen contra ataques CSRF en envíos de formularios
  if (!verifySameOrigin(context.request)) {
    return new Response("Solicitud rechazada por validación de origen (CSRF).", {
      status: 403,
    });
  }

  await ensureDatabaseReady();

  context.locals.user = null;
  context.locals.session = null;

  const rawToken = context.cookies.get(SESSION_COOKIE_NAME)?.value || "";
  if (rawToken) {
    const active = await findActiveSessionByToken(rawToken);
    if (active) {
      context.locals.user = active.user;
      context.locals.session = active.session;
    } else {
      context.cookies.delete(SESSION_COOKIE_NAME, { path: "/" });
    }
  }

  const user = context.locals.user;
  const session = context.locals.session;

  // 1. Rutas públicas (/login y /api/health)
  if (PUBLIC_PATHS.has(pathname)) {
    if (pathname === "/login" && user && session) {
      if (session.twoFactorVerified) {
        return context.redirect("/");
      }
      return context.redirect(user.totpEnabled ? "/verify-2fa" : "/setup-2fa");
    }
    return attachSecurityHeaders(await next(), pathname);
  }

  // 2. Sin sesión válida -> enviar a /login o responder 401 en API
  if (!user || !session) {
    if (pathname.startsWith("/api/")) {
      return new Response(JSON.stringify({ error: "Sesión expirada o no iniciada." }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
    return context.redirect("/login");
  }

  // 3. Usuario autenticado con clave pero pendiente por completar 2FA
  if (!session.twoFactorVerified) {
    if (!PRE_2FA_PATHS.has(pathname)) {
      return context.redirect(user.totpEnabled ? "/verify-2fa" : "/setup-2fa");
    }
    return attachSecurityHeaders(await next(), pathname);
  }

  // 4. Si ya completó 2FA e intenta volver a /setup-2fa o /verify-2fa -> llevar al panel
  if (pathname === "/setup-2fa" || pathname === "/verify-2fa") {
    return context.redirect("/");
  }

  // 5. Rutas exclusivas del Administrador
  if (
    (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) &&
    user.role !== "admin"
  ) {
    if (pathname.startsWith("/api/")) {
      return new Response(JSON.stringify({ error: "Acceso restringido a administradores." }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }
    return context.redirect("/");
  }

  return attachSecurityHeaders(await next(), pathname);
});

function attachSecurityHeaders(response: Response, pathname: string): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");

  // Permitir caché privado de navegador únicamente para miniaturas de productos
  if (!pathname.startsWith("/api/catalog/img/")) {
    headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate, max-age=0");
  }

  headers.set(
    "Content-Security-Policy",
    "frame-ancestors 'none'; base-uri 'self'; object-src 'none';"
  );

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
