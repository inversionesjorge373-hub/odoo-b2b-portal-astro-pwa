/**
 * Punto de Entrada del Sincronizador Odoo -> Web Pública y Portal de Técnicos
 * ----------------------------------------------------------------------------
 * Genera simultáneamente:
 *  1. /catalogo-data/catalogo.json (Público, multiplicador 1.35 redondeado a 2 dec.)
 *  2. /catalogo-mayor/catalogo-mayor.json (Privado Técnicos: Costo * 1.25 y Costo * 1.35 a 4 dec.)
 */

import { loadSyncConfig } from "./lib/config.mjs";
import { authenticateOdoo, fetchAvailableProducts } from "./lib/odooClient.mjs";
import { syncProductImages } from "./lib/imageCache.mjs";
import {
  buildMayorCatalog,
  buildPublicCatalog,
  writeCatalogsAtomically,
} from "./lib/catalogBuilder.mjs";

async function main() {
  const cfg = loadSyncConfig();

  console.log("1. Autenticando en Odoo...");
  const uid = await authenticateOdoo(cfg);

  console.log("2. Consultando bienes disponibles con stock > 0...");
  const rawProducts = await fetchAvailableProducts(cfg, uid);

  if (!Array.isArray(rawProducts) || rawProducts.length === 0) {
    throw new Error("Odoo devolvió 0 productos. Se cancela el reemplazo por seguridad.");
  }

  const { nextManifest, deletedImgs } = await syncProductImages(cfg, uid, rawProducts);

  const { payload: publicPayload, categoriasCount, conFoto } = buildPublicCatalog(
    rawProducts,
    nextManifest,
    cfg.priceMultiplier
  );

  const mayorPayload = buildMayorCatalog(
    rawProducts,
    nextManifest,
    cfg.mayorPriceMultiplier,
    cfg.priceMultiplier
  );

  writeCatalogsAtomically(cfg, publicPayload, mayorPayload, nextManifest);

  console.log("\n=== SINCRONIZACIÓN COMPLETADA ===");
  console.log(`Catálogo público (x${cfg.priceMultiplier}) : ${publicPayload.total} productos`);
  console.log(
    `Catálogo técnicos (x${cfg.mayorPriceMultiplier} / x${cfg.priceMultiplier}): ${mayorPayload.total} productos`
  );
  console.log(`Productos con foto          : ${conFoto}`);
  console.log(`Fotos obsoletas borradas    : ${deletedImgs}`);
  console.log("Categorías en Odoo          :", categoriasCount);
}

main().catch((err) => {
  console.error("ERROR EN SINCRONIZACIÓN:", err.message);
  process.exit(1);
});
