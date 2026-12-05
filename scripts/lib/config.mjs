/**
 * Carga y Validación de Configuración del Sincronizador Odoo
 * ----------------------------------------------------------------------------
 * Resuelve tanto la ruta del catálogo público (1.35) como la ruta aislada del
 * catálogo privado para técnicos TIER_WHOLESALE (Costo x 1.25).
 * En local escribe fuera de public/ para que nunca se exponga por accidente.
 */

import fs from "node:fs";
import path from "node:path";

export function loadSyncConfig() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const idx = trimmed.indexOf("=");
      if (idx > 0) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, "");
        if (!process.env[key]) process.env[key] = val;
      }
    }
  }

  const odooUrl = (process.env.ODOO_URL || "").replace(/\/+$/, "");
  const odooDb = process.env.ODOO_DB || "";
  const odooUser = process.env.ODOO_USER || "";
  const odooApiKey = process.env.ODOO_API_KEY || "";

  const priceMultiplier = Number(process.env.PRICE_MULTIPLIER || "1.35");
  const mayorPriceMultiplier = Number(process.env.MAYOR_PRICE_MULTIPLIER || "1.25");

  const outDir = path.resolve(
    process.cwd(),
    process.env.CATALOG_OUT_DIR || "public/catalogo-data"
  );
  const mayorOutDir = path.resolve(
    process.cwd(),
    process.env.CATALOG_MAYOR_OUT_DIR || "portal-tecnicos/.catalogo-mayor-local"
  );

  if (!odooUrl || !odooDb || !odooUser || !odooApiKey) {
    console.error("Faltan variables en .env (ODOO_URL, ODOO_DB, ODOO_USER, ODOO_API_KEY)");
    process.exit(1);
  }

  return {
    odooUrl,
    odooDb,
    odooUser,
    odooApiKey,
    priceMultiplier,
    mayorPriceMultiplier,
    outDir,
    mayorOutDir,
    imgDir: path.join(outDir, "img"),
    manifestFile: path.join(outDir, ".sync-manifest.json"),
  };
}
