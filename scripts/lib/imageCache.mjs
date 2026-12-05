/**
 * Caché Incremental y Depuración Automática de Fotografías
 * ----------------------------------------------------------------------------
 * Descarga solo las imágenes nuevas o modificadas (comparando write_date) en
 * lotes de 25 y elimina del disco las fotos de equipos agotados.
 */

import fs from "node:fs";
import path from "node:path";
import { fetchProductImagesBatch } from "./odooClient.mjs";

const BATCH_SIZE = 25;

/** Detecta la extensión real leyendo la firma binaria (magic bytes) */
function detectImageExtension(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8) return ".jpg";
  if (buf[0] === 0x89 && buf[1] === 0x50) return ".png";
  if (buf.subarray(0, 4).toString("ascii") === "RIFF") return ".webp";
  return ".png";
}

export async function syncProductImages(cfg, uid, rawProducts) {
  fs.mkdirSync(cfg.imgDir, { recursive: true });

  let manifest = {};
  if (fs.existsSync(cfg.manifestFile)) {
    try {
      manifest = JSON.parse(fs.readFileSync(cfg.manifestFile, "utf8"));
    } catch {
      manifest = {};
    }
  }

  // Identificar qué productos cambiaron en Odoo o no tienen su archivo en disco
  const toFetchImg = [];
  for (const p of rawProducts) {
    const prev = manifest[p.id];
    const diskOk =
      prev?.img === null ||
      (prev?.img && fs.existsSync(path.join(cfg.outDir, prev.img.replace("/catalogo-data/", ""))));
    if (!prev || prev.write_date !== p.write_date || !diskOk) {
      toFetchImg.push(p.id);
    }
  }

  console.log(
    `3. Sincronizando imágenes (${toFetchImg.length} nuevas/actualizadas de ${rawProducts.length} productos)...`
  );

  for (let i = 0; i < toFetchImg.length; i += BATCH_SIZE) {
    const chunk = toFetchImg.slice(i, i + BATCH_SIZE);
    const imgRows = await fetchProductImagesBatch(cfg, uid, chunk);

    for (const row of imgRows) {
      for (const ext of [".jpg", ".png", ".webp"]) {
        const oldFile = path.join(cfg.imgDir, `${row.id}${ext}`);
        if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
      }

      let publicImgPath = null;
      if (row.image_512 && typeof row.image_512 === "string") {
        const buf = Buffer.from(row.image_512, "base64");
        const ext = detectImageExtension(buf);
        fs.writeFileSync(path.join(cfg.imgDir, `${row.id}${ext}`), buf);
        publicImgPath = `/catalogo-data/img/${row.id}${ext}`;
      }
      manifest[row.id] = { write_date: row.write_date, img: publicImgPath };
    }
  }

  // Borrar imágenes huérfanas de productos que quedaron en stock 0
  const activeIds = new Set(rawProducts.map((p) => String(p.id)));
  let deletedImgs = 0;
  for (const file of fs.readdirSync(cfg.imgDir)) {
    const fileId = path.parse(file).name;
    if (!activeIds.has(fileId)) {
      fs.unlinkSync(path.join(cfg.imgDir, file));
      deletedImgs++;
    }
  }

  const nextManifest = {};
  for (const id of activeIds) {
    if (manifest[id]) nextManifest[id] = manifest[id];
  }

  return { nextManifest, deletedImgs };
}
