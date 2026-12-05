# 👨‍💻 Jorge Luis Ponte Torrealba
**Systems Engineer | Odoo ERP Developer (Python ORM), Full-Stack (Astro / TypeScript) & AI Automation (n8n / RAG)**

🌐 **[Read in English](#-featured-engineering-projects-en)** | **[Leer en Español](#-proyectos-destacados-es)** | 🚀 **Live Web Production:** [cableywireless.com](https://www.cableywireless.com)

---

## 🚀 Featured Engineering Projects (EN)

### 1. B2B/B2C Web Ecosystem & 2FA Technician PWA Integrated with Odoo ERP
🔗 **Dedicated Architecture & Code Repository:** [`odoo-b2b-portal-astro-pwa`](https://github.com/inversionesjorge373-hub/odoo-b2b-portal-astro-pwa) | 🌐 **Public Catalog:** [cableywireless.com/catalogo](https://www.cableywireless.com/catalogo)

* **The Challenge:** Expose real-time warehouse availability for 470+ items to public buyers while providing authorized field installers with an installable mobile/desktop CRM & quoting PWA using isolated multi-tier pricelists without exposing raw ERP costs or opening inbound VPS ports.
* **Technical Architecture:**
  * **4-Container Docker Isolation & Zero Trust:** Static public catalog served by hardened **Nginx** (`web`), automated daily **Odoo JSON-RPC** sync worker (`sync`), dedicated **PostgreSQL 16** database (`tecnicos-db`), and **Astro SSR + Node.js 22** private portal (`portal-tecnicos`) published via **Cloudflare Zero Trust Tunnel**.
  * **Zero-Dependency Native Cryptography (`node:crypto`):** Custom password hashing (`scrypt` + `timingSafeEqual`), **RFC 6238 TOTP 2FA** with PostgreSQL anti-replay step tracking, **AES-256-GCM** encryption at rest for 2FA seeds, proxy-aware CSRF validation, and brute-force rate limiting.
  * **Transactional Quoting, PDFKit & n8n Disaster Recovery:** Race-condition-free annual quote sequences (`COT-YYYY-XXXX` via atomic PostgreSQL `UPSERT`), in-memory multipage A4 PDF engine (`PDFKit`), strict-network Android **PWA** (`Service Worker` with zero price caching), WhatsApp order builder, and daily verified `pg_dump` backups dispatched via **n8n** Webhooks.

*(See also below: 2. Omnichannel RAG AI Sales Agent · 3. Real-Time Multi-Currency Sales Copilot · 4. E-Commerce to Odoo JSON-RPC Pipeline · 5. Automated QWeb Stock Alerts & 15 Python ORM Business Rules).*

---

## 🚀 Proyectos Destacados (ES)

### 1. Ecosistema Web B2B/B2C y Portal PWA de Técnicos (2FA) Integrado con Odoo ERP
🔗 **Repositorio Dedicado con Código Sanitizado:** [`odoo-b2b-portal-astro-pwa`](https://github.com/inversionesjorge373-hub/odoo-b2b-portal-astro-pwa) | 🌐 **Catálogo en Vivo:** [cableywireless.com/catalogo](https://www.cableywireless.com/catalogo)

* **El Reto:** Publicar el catálogo comercial actualizado (+470 equipos) para clientes finales y ofrecer en paralelo una App privada instalable (PWA) para técnicos con listas de precios diferenciadas, CRM de clientes, plantillas de mano de obra y emisión de PDFs sin exponer costos del ERP ni abrir puertos en el VPS.
* **La Solución Técnica:**
  * **Arquitectura de 4 Contenedores y Cloudflare Zero Trust:** Separación física en Docker entre la web estática con **Nginx** endurecido, sincronizador diario **JSON-RPC** contra Odoo (caché incremental de fotos por *magic bytes* y escritura atómica en volúmenes `:ro` separados), **PostgreSQL 16** y portal **Astro SSR (TypeScript)**.
  * **Criptografía Nativa sin Dependencias Externas:** Hash de contraseñas con `scrypt` y comparación en tiempo constante, segundo factor **TOTP (RFC 6238)** con bloqueo *anti-replay*, semillas 2FA cifradas en reposo con **AES-256-GCM**, validación CSRF tras proxy y *rate-limiting*.
  * **Correlativos Atómicos, PDFKit y Respaldos con n8n:** Numeración anual sin colisiones (`COT-YYYY-XXXX`), generación en memoria de presupuestos A4 multipágina (`PDFKit`) con montos en letras, modo **PWA** de red estricta (cero caché de precios) y respaldos diarios `pg_dump` verificados y enviados por Webhook local hacia **n8n**.



  ## 📸 Production & Sanitized PWA Gallery

| Public Landing (`Nginx + Astro`) | Live Catalog (`470+ Synced SKUs`) |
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
