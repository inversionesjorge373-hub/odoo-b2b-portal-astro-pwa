/**
 * Constructor del Pedido Completo hacia Mesa Técnica C&W (+58 412-0000000)
 * ----------------------------------------------------------------------------
 * Permite elegir con qué lista oficial de Odoo se desea facturar el pedido:
 *  - 'mayor' -> TIER_WHOLESALE (Costo * 1.25)
 *  - 'final' -> TIER_RETAIL (Costo * 1.35)
 * Conserva siempre los renglones de [MANO DE OBRA] tal como fueron cotizados
 * y omite limpiamente la línea de cliente si la cotización se creó sin cliente.
 */

import {
  QUOTE_PRICE_LIST_NAMES,
  type AuditedQuoteDetail,
  type QuotePriceList,
} from "../../types/quotes";

function redondear2(num: number): number {
  return Math.round((Number(num || 0) + Number.EPSILON) * 100) / 100;
}

function fmtUSD(val: number): string {
  return (
    "$ " +
    Number(val || 0).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function buildQuoteOrderWhatsAppUrl(
  quote: AuditedQuoteDetail,
  waPhoneDigits: string,
  targetList?: QuotePriceList
): string {
  const cleanPhone = (waPhoneDigits || "584120000000").replace(/\D/g, "");
  const effectiveList: QuotePriceList = targetList || quote.priceList || "mayor";
  const listLabel = QUOTE_PRICE_LIST_NAMES[effectiveList];

  const cleanName = (quote.clientNameSnapshot || "").trim();
  const cleanTax = (quote.clientTaxIdSnapshot || "").trim();
  const clientHeader =
    cleanName && cleanTax
      ? `${cleanName} (${cleanTax})`
      : cleanName || cleanTax || "";
  const clientLine = clientHeader ? `👤 *Cliente:* ${clientHeader}\n` : "";

  let orderTotalUsd = 0;

  const lines = quote.items.map((it) => {
    if (it.itemType === "product" && it.skuSnapshot) {
      const lineAmt =
        effectiveList === "final"
          ? it.liveFinalLineTotal ?? it.lineTotal
          : it.liveMayorLineTotal ?? it.lineTotal;
      orderTotalUsd = redondear2(orderTotalUsd + lineAmt);
      return `• ${it.qty} ${it.unit} × [${it.skuSnapshot}] ${it.description} = *${fmtUSD(
        lineAmt
      )}*`;
    }

    orderTotalUsd = redondear2(orderTotalUsd + it.lineTotal);
    return `• ${it.qty} ${it.unit} × [MANO DE OBRA] ${it.description} (${fmtUSD(
      it.unitPrice
    )} c/u) = *${fmtUSD(it.lineTotal)}*`;
  });

  const message =
    `Hola Mesa Técnica C&W, soy *${quote.ownerName}* (${quote.ownerPhone}).\n` +
    `Envío orden lista para facturar en Odoo según lista *${listLabel}*:\n\n` +
    `📄 *Cotización:* ${quote.code}\n` +
    clientLine +
    `\n*DETALLE COMPLETO:*\n` +
    `${lines.join("\n")}\n\n` +
    `💰 *TOTAL ORDEN: ${fmtUSD(orderTotalUsd)}*`;

  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}
