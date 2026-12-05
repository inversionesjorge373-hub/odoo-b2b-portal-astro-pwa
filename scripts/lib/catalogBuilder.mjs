/**
 * Construcción y Escritura Atómica de Catálogos (Público y Mayorista Privado)
 * ----------------------------------------------------------------------------
 * - Catálogo Público: aplica PRICE_MULTIPLIER (1.35) redondeado a 2 decimales.
 * - Catálogo Privado Técnicos: calcula tanto TIER_WHOLESALE (Costo * 1.25)
 *   como TIER_RETAIL (Costo * 1.35) a 4 decimales exactos igual que
 *   Odoo (price_round: 0), sin exponer jamás el costo puro ni cantidades de stock.
 */

import fs from "node:fs";
import path from "node:path";

/** Limpia etiquetas HTML de las descripciones internas provenientes de Odoo */
function cleanHtml(raw) {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .replace(/<br\s*\/?>|<\/div>|<\/p>|<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;|\u00a0/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join(" ");
}

/** Normaliza categoría padre y subcategoría desde categ_id de Odoo */
function parseCategoryPair(rawCategId) {
  const rawCat = Array.isArray(rawCategId) ? rawCategId[1] : "GENERAL";
  const parts = rawCat.split(" / ").map((s) => s.trim());
  const categoria =
    parts[0] === "All" || parts[0] === "Todos" ? parts[1] || "GENERAL" : parts[0];
  const subcategoria = parts.length > 1 ? parts.slice(1).join(" / ") : "";
  return { categoria, subcategoria };
}

export function buildPublicCatalog(rawProducts, manifest, multiplier) {
  const categoriasCount = {};
  let conFoto = 0;
  const nowIso = new Date().toISOString();

  const productos = rawProducts.map((p) => {
    const { categoria, subcategoria } = parseCategoryPair(p.categ_id);
    categoriasCount[categoria] = (categoriasCount[categoria] || 0) + 1;

    const costo = Number(p.standard_price || 0);
    const precio =
      costo > 0 ? Math.round((costo * multiplier + Number.EPSILON) * 100) / 100 : 0;
    const imagen = manifest[p.id]?.img || null;
    if (imagen) conFoto++;

    return {
      id: p.id,
      sku: p.default_code ? String(p.default_code).trim() : `ID-${p.id}`,
      nombre: String(p.name || "").trim(),
      categoria,
      subcategoria,
      unidad: Array.isArray(p.uom_id) ? p.uom_id[1] : "Unidades",
      precio,
      descripcion: cleanHtml(p.description),
      imagen,
    };
  });

  const payload = {
    actualizado: nowIso,
    total: productos.length,
    productos,
  };

  return { payload, categoriasCount, conFoto };
}

/**
 * Construye el catálogo privado exclusivo para técnicos autenticados con 2FA.
 * Nunca expone standard_price (costo) ni qty_available (cantidad en almacén).
 */
export function buildMayorCatalog(
  rawProducts,
  manifest,
  mayorMultiplier = 1.25,
  finalMultiplier = 1.35
) {
  const nowIso = new Date().toISOString();

  const productos = rawProducts.map((p) => {
    const { categoria, subcategoria } = parseCategoryPair(p.categ_id);
    const costo = Number(p.standard_price || 0);

    // Precisión exacta a 4 decimales para replicar el cálculo por línea de Odoo (price_round: 0)
    const precioMayor =
      costo > 0
        ? Math.round((costo * mayorMultiplier + Number.EPSILON) * 10000) / 10000
        : 0;

    const precioFinal =
      costo > 0
        ? Math.round((costo * finalMultiplier + Number.EPSILON) * 10000) / 10000
        : 0;

    const publicImg = manifest[p.id]?.img || null;
    const imgFilename = publicImg ? path.basename(publicImg) : null;

    return {
      id: p.id,
      sku: p.default_code ? String(p.default_code).trim() : `ID-${p.id}`,
      nombre: String(p.name || "").trim(),
      categoria,
      subcategoria,
      unidad: Array.isArray(p.uom_id) ? p.uom_id[1] : "Unidades",
      precioMayor,
      precioFinal,
      descripcion: cleanHtml(p.description),
      imagen: imgFilename ? `/api/catalog/img/${imgFilename}` : null,
    };
  });

  return {
    actualizado: nowIso,
    listaPrecio: "TIER_WHOLESALE",
    total: productos.length,
    productos,
  };
}

/** Escribe ambos catálogos de forma atómica en sus respectivos volúmenes aislados */
export function writeCatalogsAtomically(cfg, publicPayload, mayorPayload, nextManifest) {
  fs.mkdirSync(cfg.outDir, { recursive: true });
  const tmpPublic = path.join(cfg.outDir, "catalogo.tmp.json");
  const finalPublic = path.join(cfg.outDir, "catalogo.json");
  fs.writeFileSync(tmpPublic, JSON.stringify(publicPayload));
  fs.renameSync(tmpPublic, finalPublic);
  fs.writeFileSync(cfg.manifestFile, JSON.stringify(nextManifest));

  fs.mkdirSync(cfg.mayorOutDir, { recursive: true });
  const tmpMayor = path.join(cfg.mayorOutDir, "catalogo-mayor.tmp.json");
  const finalMayor = path.join(cfg.mayorOutDir, "catalogo-mayor.json");
  fs.writeFileSync(tmpMayor, JSON.stringify(mayorPayload));
  fs.renameSync(tmpMayor, finalMayor);
}
