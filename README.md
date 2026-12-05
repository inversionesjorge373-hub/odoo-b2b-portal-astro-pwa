# 🏗️ B2B/B2C Web Ecosystem & 2FA Technician PWA — Odoo ERP Integration

![TypeScript](https://img.shields.io/badge/TypeScript-54%25-3178C6?logo=typescript&logoColor=white)
![Astro](https://img.shields.io/badge/Astro_4-SSR_%26_Static-FF5D01?logo=astro&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_16-Transactional-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-4_Containers-2496ED?logo=docker&logoColor=white)
![Cloudflare](https://img.shields.io/badge/Cloudflare-Zero_Trust_Tunnel-F38020?logo=cloudflare&logoColor=white)
![Odoo](https://img.shields.io/badge/Odoo_17-JSON--RPC-714B67)

🌐 **[English](#-english-architecture-overview)** | **[Español](#-arquitectura-en-español)** | 🚀 **Live Public Catalog:** [cableywireless.com/catalogo](https://www.cableywireless.com/catalogo) | 📂 **Main Portfolio (AI/RAG & Odoo ORM):** [portafolio-odoo-ia-n8n](https://github.com/inversionesjorge373-hub/portafolio-odoo-ia-n8n)

> **Security & Confidentiality Notice:** This repository contains **sanitized production modules** authored by **Jorge Luis Ponte Torrealba** for **Cable & Wireless, C.A.** Proprietary pricing multipliers, internal endpoints, and credentials have been replaced with generic placeholders (`1.25` / `1.35`, `example.com`).

---

## 🌎 English Architecture Overview

### System Topology (4-Container Isolation + Zero Trust)

```mermaid
flowchart LR
    CF[Cloudflare Zero Trust Tunnel<br/>HTTPS / No Open VPS Ports]
    ODOO[(Odoo 17 ERP<br/>JSON-RPC API)]
    N8N[n8n Webhook<br/>Off-site Backups]

    subgraph Docker Compose Network
        WEB[1. web: Nginx 1.27 + Astro Static<br/>Public Catalog & Quick Quoter]
        SYNC[2. sync: Node 22 Cron 00:00 VET<br/>Atomic Sync & Image Cache]
        APP[4. portal-tecnicos: Astro SSR<br/>2FA PWA, CRM & PDFKit Engine]
        DB[(3. tecnicos-db: PostgreSQL 16<br/>Users, Sessions, Quotes, Audit)]
        VOL_PUB[[Volume: catalogo_data :ro]]
        VOL_MAY[[Volume: catalogo_mayor_data :ro]]
    end

    CF -->|cableywireless.com| WEB
    CF -->|Private Subdomain| APP
    ODOO -->|Read-Only stock > 0| SYNC
    SYNC -->|Retail Tier JSON + Images| VOL_PUB
    SYNC -->|Multi-Tier 4-Decimal JSON| VOL_MAY
    VOL_PUB -.->|Read-Only| WEB
    VOL_PUB -.->|Product Thumbnails :ro| APP
    VOL_MAY -.->|Wholesale/Retail Tiers :ro| APP
    APP <-->|portal_db_net| DB
    DB -->|Daily pg_dump .sql.gz| N8N
```

### Key Engineering Highlights
* **Physical Pricelist Isolation:** The `sync` daemon queries Odoo (`product.template` with `qty_available > 0`), validates image formats via binary magic bytes (JPG/PNG/WebP) in batches of 25, purges out-of-stock assets, and writes separate JSON payloads atomically (`tmp` + `renameSync`). Public Nginx only mounts `catalogo_data:ro`, making wholesale tiers physically unreachable from the public container and never exposing `standard_price` or raw stock counts.
* **Zero-Dependency Native Cryptography (`node:crypto`):** Built without fragile C++ add-ons on Alpine Linux (`USER node`):
  * Password hashing with `scrypt` (16-byte random salts) and `timingSafeEqual`.
  * Custom **RFC 6238 / RFC 4648 TOTP 2FA** compatible with Google/Microsoft Authenticator, enforcing PostgreSQL `last_totp_step` anti-replay protection.
  * **AES-256-GCM** authenticated encryption at rest (`iv.tag.ciphertext`) for 2FA seeds.
  * Proxy-aware CSRF origin validation (`x-forwarded-host` / Cloudflare headers) and brute-force rate limiting.
* **Race-Condition-Free Quoting, PDFKit & Strict PWA:**
  * Atomic annual sequence generator (`COT-YYYY-XXXX`) via PostgreSQL `INSERT ... ON CONFLICT DO UPDATE RETURNING` aligned to `America/Caracas` timezone.
  * In-memory multipage A4 `PDFKit` generator (`quotePdfBuilder.ts`) combining synced `[SKU]` items with custom labor lines and Spanish amount-in-words conversion.
  * Android installable **PWA** (`sw.js`) operating in strict network-first mode with zero local caching of prices or private sessions.
  * Automated daily `pg_dump` script (`backup-portal-db.sh`) with `gzip -t` integrity verification, 14-day rotation, and Base64 webhook dispatch to **n8n**.

---

## 📸 Production & Sanitized PWA Gallery

| Public Landing (`Nginx + Astro`) | Live Public Catalog (`470+ Synced SKUs`) |
| :---: | :---: |
| ![Public Home](docs/screenshots/01-public-home.jpg) | ![Public Catalog](docs/screenshots/02-public-catalog.jpg) |

| Private Portal Login (Step 1) | RFC 6238 TOTP 2FA Verification (Step 2) |
| :---: | :---: |
| ![Login Step 1](docs/screenshots/03-login-step1.jpg) | ![Login 2FA](docs/screenshots/04-login-2fa.jpg) |

| Technician Dashboard (Dark Mode) | Audited Quotes & Dynamic Tier Selector |
| :---: | :---: |
| ![Dashboard](docs/screenshots/05-dashboard-dark.png) | ![Quotes](docs/screenshots/06-quotes-list.png) |

| Per-Technician Client CRM | Reusable Kits (Synced SKUs + Custom Labor) |
| :---: | :---: |
| ![Clients CRM](docs/screenshots/07-clients-crm.png) | ![Templates](docs/screenshots/08-templates-kits.png) |

| Android Installable PWA — Login | Android Installable PWA — Mobile Shell |
| :---: | :---: |
| <img src="docs/screenshots/09-pwa-mobile-login.jpg" width="280" /> | <img src="docs/screenshots/10-pwa-mobile-dashboard.jpg" width="280" /> |

---

## 🇪🇸 Arquitectura en Español

### Resumen Técnico de Ingeniería
* **Aislamiento en 4 Contenedores tras Cloudflare Zero Trust:** Despliegue en Linux VPS sin puertos entrantes abiertos, separando el catálogo público estático (`Nginx 1.27` con cabeceras CSP/`nosniff` y `no-store` en el JSON diario), el trabajador `sync` programado a las `00:00 America/Caracas`, **PostgreSQL 16** en red interna con *healthchecks* y el portal privado **Astro SSR + TypeScript**.
* **Sincronizador JSON-RPC con Odoo 17:** Lectura de bienes disponibles, protección contra respuestas vacías, caché incremental de miniaturas por lotes de 25 leyendo firmas binarias (*magic bytes*), limpieza de fotos agotadas y cálculo a 4 decimales compatible con `price_round` de Odoo sin exponer jamás costos ni cantidades de almacén.
* **Criptografía Nativa en Node.js:** Contraseñas con `scrypt` + `timingSafeEqual`, segundo factor **TOTP (RFC 6238)** con bloqueo *anti-replay* en base de datos, cifrado autenticado **AES-256-GCM** para semillas 2FA en reposo, control CSRF compatible con Cloudflare Tunnel y limitador anti-fuerza bruta.
* **Operación Comercial y Continuidad:** Correlativos atómicos anuales (`COT-YYYY-XXXX`), constructor `PDFKit` multipágina en memoria con montos en letras, conmutador de lista de facturación hacia WhatsApp, Service Worker PWA sin caché de precios y respaldos diarios verificados enviados por Webhook local hacia **n8n**.

---

## 📂 Included Sanitized Modules

* `docker-compose.example.yml` & `nginx.conf` — 4-service topology, read-only volume isolation, and hardened HTTP headers.
* `scripts/` — Odoo JSON-RPC client (`odooClient.mjs`), atomic multi-tier builder (`catalogBuilder.mjs`), incremental binary image cache (`imageCache.mjs`), and PostgreSQL + n8n backup pipeline (`backup-portal-db.sh`).
* `portal-tecnicos/src/lib/security/` — Native `totp.ts`, `cryptoBox.ts` (`AES-256-GCM`), `password.ts` (`scrypt`), `csrf.ts`, and `rateLimit.ts`.
* `portal-tecnicos/src/lib/db/` — Auto-migrating 9-table PostgreSQL schema (`schema.ts`) and atomic sequence allocator (`quoteSequenceRepo.ts`).
* `portal-tecnicos/src/lib/pdf/` & `whatsapp/` — In-memory A4 `PDFKit` engine (`quotePdfBuilder.ts`) and dynamic order dispatcher (`quoteWhatsappBuilder.ts`).