/**
 * Service Worker Oficial de C&W Técnicos (Modo Red Estricta — Cero Caché de Precios)
 * ----------------------------------------------------------------------------
 * Cumple los requisitos de instalabilidad PWA en Android (Chrome) sin almacenar
 * jamás precios del catálogo ni sesiones privadas en caché local, respetando
 * siempre el corte diario de las 00:00 VET.
 */

const OFFLINE_CACHE = "cw-tecnicos-offline-v1";
const OFFLINE_ASSETS = ["/offline.html", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.addAll(OFFLINE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== OFFLINE_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Solo interceptamos navegaciones HTML para mostrar aviso limpio si se pierde la señal móvil
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedOffline = await caches.match("/offline.html");
        return cachedOffline || Response.error();
      })
    );
    return;
  }

  // Si offline.html pide el ícono corporativo sin señal, servirlo de la reserva mínima
  const url = new URL(request.url);
  if (url.pathname === "/icons/icon-192.png") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedIcon = await caches.match("/icons/icon-192.png");
        return cachedIcon || Response.error();
      })
    );
  }
});
