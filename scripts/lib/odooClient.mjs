/**
 * Cliente JSON-RPC de Solo Lectura para Odoo Online
 * ----------------------------------------------------------------------------
 * Encapsula las llamadas remotas hacia /jsonrpc para autenticación, consulta
 * de productos disponibles y lectura por lotes de miniaturas image_512.
 */

export async function odooRpc(odooUrl, service, method, args) {
  const res = await fetch(`${odooUrl}/jsonrpc`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "call",
      params: { service, method, args },
      id: Date.now(),
    }),
  });

  if (!res.ok) throw new Error(`HTTP ${res.status} al conectar con Odoo`);
  const json = await res.json();
  if (json.error) {
    throw new Error(json.error.data?.message || json.error.message || JSON.stringify(json.error));
  }
  return json.result;
}

/** Verifica credenciales y retorna el UID del usuario en Odoo */
export async function authenticateOdoo(cfg) {
  const uid = await odooRpc(cfg.odooUrl, "common", "authenticate", [
    cfg.odooDb,
    cfg.odooUser,
    cfg.odooApiKey,
    {},
  ]);
  if (!uid) {
    throw new Error("Autenticación rechazada. Verifica ODOO_USER y ODOO_API_KEY en .env");
  }
  return uid;
}

/** Consulta únicamente bienes físicos vendibles con existencia disponible > 0 */
export async function fetchAvailableProducts(cfg, uid) {
  const domain = [
    ["sale_ok", "=", true],
    ["type", "=", "consu"],
    ["qty_available", ">", 0],
  ];
  const fields = [
    "id",
    "name",
    "default_code",
    "standard_price",
    "uom_id",
    "categ_id",
    "description",
    "write_date",
  ];

  return odooRpc(cfg.odooUrl, "object", "execute_kw", [
    cfg.odooDb,
    uid,
    cfg.odooApiKey,
    "product.template",
    "search_read",
    [domain],
    { fields, order: "name asc" },
  ]);
}

/** Descarga un lote de imágenes image_512 para los IDs indicados */
export async function fetchProductImagesBatch(cfg, uid, productIds) {
  return odooRpc(cfg.odooUrl, "object", "execute_kw", [
    cfg.odooDb,
    uid,
    cfg.odooApiKey,
    "product.template",
    "read",
    [productIds],
    { fields: ["id", "image_512", "write_date"] },
  ]);
}
