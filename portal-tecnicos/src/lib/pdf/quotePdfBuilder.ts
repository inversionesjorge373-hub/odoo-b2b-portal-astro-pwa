/**
 * Generador de Cotización en PDF Estilo Odoo (quotePdfBuilder) — Fase 8B-1
 * ----------------------------------------------------------------------------
 * Diseño comercial acordado:
 *  - Encabezado con isotipo oficial de Cable & Wireless, nombre legal, RIF
 *    (J-00000000-0) y dirección física (Av. Santo Michelena, Maracay, Edo. Aragua).
 *  - Datos del cliente 100% opcionales: si la cotización tiene cliente, imprime
 *    su bloque a la izquierda; si fue emitida como cotización rápida sin cliente,
 *    omite el bloque sin dejar etiquetas vacías ni descuadrar la ficha derecha.
 *  - Tabla multipágina de equipos [SKU] + renglones libres de mano de obra,
 *    total en USD ($), importe total en letras y pie con datos del técnico.
 */

import PDFDocument from "pdfkit";
import type { AuditedQuoteDetail } from "../../types/quotes";
import { getCwLogoBuffer } from "./logoAsset";
import { amountToSpanishWordsUSD } from "./amountInWords";

const PAGE_W = 595.28; // A4 ancho en puntos
const MARGIN_X = 42;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 511.28 pt
const MAX_BODY_Y = 742; // Límite vertical antes del pie de página

// Coordenadas exactas de las 4 columnas de la tabla
const COL_DESC_X = 42;
const COL_DESC_W = 275;
const COL_QTY_X = 321;
const COL_QTY_W = 74;
const COL_UNIT_X = 399;
const COL_UNIT_W = 74;
const COL_TOTAL_X = 477;
const COL_TOTAL_W = 76;

/** Normaliza caracteres fuera de WinAnsi para evitar glifos extraños en Helvetica */
function cleanPdfText(input: unknown): string {
  return String(input ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "-")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, "");
}

function fmtMoney(val: number): string {
  return (
    "$ " +
    Number(val || 0).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function fmtQty(val: number): string {
  return Number(val || 0).toLocaleString("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtCaracasDate(d: Date): string {
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

/** Dibuja el membrete institucional de Cable & Wireless en la parte superior */
function drawCompanyHeader(
  doc: PDFKit.PDFDocument,
  logoBuf: Buffer,
  quoteCode: string,
  isContinuationPage: boolean
): number {
  const topY = 36;

  try {
    doc.image(logoBuf, MARGIN_X, topY, { width: 52 });
  } catch {
    // Si fallara la decodificación de imagen, continúa con el membrete tipográfico
  }

  const textX = MARGIN_X + 62;
  doc
    .font("Helvetica-Bold")
    .fontSize(11)
    .fillColor("#0f172a")
    .text("CABLE & WIRELESS, C.A.", textX, topY + 2, { lineBreak: false });

  doc
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .fillColor("#334155")
    .text("J-00000000-0", textX, topY + 15, { lineBreak: false });

  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor("#64748b")
    .text("Av. Santo Michelena, Maracay, Edo. Aragua", textX, topY + 26, {
      lineBreak: false,
    });

  if (isContinuationPage) {
    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor("#475569")
      .text(cleanPdfText(quoteCode), MARGIN_X, topY + 10, {
        width: CONTENT_W,
        align: "right",
        lineBreak: false,
      });
  }

  const lineY = topY + 44;
  doc
    .moveTo(MARGIN_X, lineY)
    .lineTo(PAGE_W - MARGIN_X, lineY)
    .lineWidth(0.8)
    .strokeColor("#cbd5e1")
    .stroke();

  return lineY + 14;
}

/** Dibuja la fila de encabezados de la tabla de productos y servicios */
function drawTableHeader(doc: PDFKit.PDFDocument, y: number): number {
  doc.rect(MARGIN_X, y, CONTENT_W, 20).fill("#f1f5f9");

  doc.font("Helvetica-Bold").fontSize(7.8).fillColor("#1e293b");

  doc.text("DESCRIPCIÓN", COL_DESC_X + 6, y + 6, {
    width: COL_DESC_W - 6,
    lineBreak: false,
  });
  doc.text("CANTIDAD", COL_QTY_X, y + 6, {
    width: COL_QTY_W,
    align: "right",
    lineBreak: false,
  });
  doc.text("PRECIO UNIT.", COL_UNIT_X, y + 6, {
    width: COL_UNIT_W,
    align: "right",
    lineBreak: false,
  });
  doc.text("IMPORTE", COL_TOTAL_X, y + 6, {
    width: COL_TOTAL_W - 4,
    align: "right",
    lineBreak: false,
  });

  doc
    .moveTo(MARGIN_X, y + 20)
    .lineTo(PAGE_W - MARGIN_X, y + 20)
    .lineWidth(0.8)
    .strokeColor("#94a3b8")
    .stroke();

  return y + 24;
}

/** Genera en memoria el Buffer completo del archivo PDF listo para descargar */
export async function generateQuotePdfBuffer(
  quote: AuditedQuoteDetail
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 36, bottom: 36, left: MARGIN_X, right: MARGIN_X },
      bufferPages: true,
      info: {
        Title: `Cotización ${quote.code} - Cable & Wireless`,
        Author: quote.ownerName,
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", (err) => reject(err));

    const logoBuf = getCwLogoBuffer();

    // 1. Membrete en Página 1
    let cursorY = drawCompanyHeader(doc, logoBuf, quote.code, false);

    // 2. Bloque de Datos del Cliente (solo si existen datos) y Ficha de Cotización (derecha)
    const blockStartY = cursorY + 2;
    const leftColW = 270;
    const rightColX = MARGIN_X + 285;
    const rightColW = CONTENT_W - 285;

    const cleanClientName = cleanPdfText(quote.clientNameSnapshot || "").trim();
    const cleanTaxId = cleanPdfText(quote.clientTaxIdSnapshot || "").trim();
    const locationParts = [quote.clientAddressSnapshot, quote.clientCitySnapshot]
      .map((s) => cleanPdfText(s).trim())
      .filter(Boolean);
    const cleanPhone = cleanPdfText(quote.clientPhoneSnapshot || "").trim();

    const hasAnyClientData = Boolean(
      cleanClientName || cleanTaxId || locationParts.length > 0 || cleanPhone
    );

    let clientY = blockStartY;
    if (hasAnyClientData) {
      doc
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .fillColor("#64748b")
        .text("CLIENTE", MARGIN_X, blockStartY);

      clientY = blockStartY + 11;

      if (cleanClientName) {
        doc
          .font("Helvetica-Bold")
          .fontSize(10.5)
          .fillColor("#0f172a")
          .text(cleanClientName, MARGIN_X, clientY, {
            width: leftColW,
          });
        clientY = doc.y + 2;
      }

      doc.font("Helvetica").fontSize(8.5).fillColor("#334155");
      if (cleanTaxId) {
        doc.text(`RIF / Cédula: ${cleanTaxId}`, MARGIN_X, clientY, {
          width: leftColW,
        });
        clientY = doc.y + 1.5;
      }

      if (locationParts.length > 0) {
        doc.text(locationParts.join(" · "), MARGIN_X, clientY, { width: leftColW });
        clientY = doc.y + 1.5;
      }

      if (cleanPhone) {
        doc.text(`Tel.: ${cleanPhone}`, MARGIN_X, clientY, {
          width: leftColW,
        });
        clientY = doc.y + 1.5;
      }
    }

    // Columna derecha: Número y Fecha de Cotización + Asesor Técnico
    doc
      .font("Helvetica-Bold")
      .fontSize(15)
      .fillColor("#0284c7")
      .text(`Cotización # ${cleanPdfText(quote.code)}`, rightColX, blockStartY, {
        width: rightColW,
        align: "right",
      });

    let metaY = blockStartY + 22;
    const metaRows: Array<[string, string]> = [
      ["Fecha de la cotización:", fmtCaracasDate(quote.createdAt)],
      ["Asesor Técnico:", cleanPdfText(quote.ownerName)],
      ["Teléfono Asesor:", cleanPdfText(quote.ownerPhone)],
    ];

    for (const [label, val] of metaRows) {
      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor("#64748b")
        .text(label, rightColX, metaY, { width: 105, align: "left", lineBreak: false });
      doc
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .fillColor("#0f172a")
        .text(val, rightColX + 105, metaY, {
          width: rightColW - 105,
          align: "right",
          lineBreak: false,
        });
      metaY += 13;
    }

    cursorY = Math.max(clientY, metaY) + 14;

    // 3. Encabezado de Tabla de Renglones
    cursorY = drawTableHeader(doc, cursorY);

    // 4. Renglones (Equipos con [SKU] + Mano de Obra sin SKU)
    for (let i = 0; i < quote.items.length; i++) {
      const it = quote.items[i];
      const fullDesc =
        it.itemType === "product" && it.skuSnapshot
          ? `[${cleanPdfText(it.skuSnapshot)}] ${cleanPdfText(it.description)}`
          : cleanPdfText(it.description);

      const qtyText = `${fmtQty(it.qty)} ${cleanPdfText(it.unit)}`;
      const unitText = fmtMoney(it.unitPrice);
      const totalText = fmtMoney(it.lineTotal);

      doc.font("Helvetica").fontSize(8.5);
      const descHeight = doc.heightOfString(fullDesc, { width: COL_DESC_W - 8 });
      const qtyHeight = doc.heightOfString(qtyText, { width: COL_QTY_W });
      const rowHeight = Math.max(descHeight, qtyHeight, 14) + 9;

      if (cursorY + rowHeight > MAX_BODY_Y) {
        doc.addPage();
        cursorY = drawCompanyHeader(doc, logoBuf, quote.code, true);
        cursorY = drawTableHeader(doc, cursorY);
      }

      if (i % 2 === 1) {
        doc.rect(MARGIN_X, cursorY - 3, CONTENT_W, rowHeight).fill("#f8fafc");
      }

      doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor("#0f172a")
        .text(fullDesc, COL_DESC_X + 4, cursorY + 1, { width: COL_DESC_W - 8 });

      doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor("#334155")
        .text(qtyText, COL_QTY_X, cursorY + 1, { width: COL_QTY_W, align: "right" });

      doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor("#334155")
        .text(unitText, COL_UNIT_X, cursorY + 1, { width: COL_UNIT_W, align: "right" });

      doc
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .fillColor("#0f172a")
        .text(totalText, COL_TOTAL_X, cursorY + 1, {
          width: COL_TOTAL_W - 4,
          align: "right",
        });

      cursorY += rowHeight - 3;
      doc
        .moveTo(MARGIN_X, cursorY)
        .lineTo(PAGE_W - MARGIN_X, cursorY)
        .lineWidth(0.4)
        .strokeColor("#e2e8f0")
        .stroke();

      cursorY += 4;
    }

    // 5. Bloque Final: Total en USD + Importe Total con Letra + Notas opcionales
    const wordsText = amountToSpanishWordsUSD(quote.totalUsd);
    const notesClean = cleanPdfText(quote.notes || "").trim();
    const extraNotesHeight = notesClean
      ? doc.font("Helvetica").fontSize(8).heightOfString(notesClean, { width: 280 }) + 24
      : 0;

    const summaryNeededHeight = Math.max(76, extraNotesHeight + 55);
    if (cursorY + summaryNeededHeight > MAX_BODY_Y) {
      doc.addPage();
      cursorY = drawCompanyHeader(doc, logoBuf, quote.code, true);
    }

    cursorY += 8;

    const totalsTopY = cursorY;
    if (notesClean) {
      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor("#475569")
        .text("Observaciones:", MARGIN_X, totalsTopY);
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#334155")
        .text(notesClean, MARGIN_X, totalsTopY + 11, { width: 275 });
    }

    const totalBoxX = PAGE_W - MARGIN_X - 205;
    const totalBoxW = 205;

    doc
      .moveTo(totalBoxX, totalsTopY)
      .lineTo(PAGE_W - MARGIN_X, totalsTopY)
      .lineWidth(1.2)
      .strokeColor("#0f172a")
      .stroke();

    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor("#0f172a")
      .text("Total", totalBoxX + 4, totalsTopY + 8, {
        width: 75,
        align: "left",
        lineBreak: false,
      });

    doc
      .font("Helvetica-Bold")
      .fontSize(13)
      .fillColor("#0f172a")
      .text(fmtMoney(quote.totalUsd), totalBoxX + 80, totalsTopY + 7, {
        width: totalBoxW - 84,
        align: "right",
        lineBreak: false,
      });

    doc
      .font("Helvetica")
      .fontSize(7.8)
      .fillColor("#64748b")
      .text("Importe total con letra:", totalBoxX, totalsTopY + 30, {
        width: totalBoxW,
        align: "right",
      });

    doc
      .font("Helvetica-Bold")
      .fontSize(8.2)
      .fillColor("#1e293b")
      .text(cleanPdfText(wordsText), PAGE_W - MARGIN_X - 280, totalsTopY + 41, {
        width: 280,
        align: "right",
      });

    // 6. Pie limpio en todas las páginas (solo Asesor Técnico + Paginación X/Y)
    const range = doc.bufferedPageRange();
    const totalPages = range.count;

    for (let p = 0; p < totalPages; p++) {
      doc.switchToPage(range.start + p);

      const footerLineY = 786;
      doc
        .moveTo(MARGIN_X, footerLineY)
        .lineTo(PAGE_W - MARGIN_X, footerLineY)
        .lineWidth(0.5)
        .strokeColor("#cbd5e1")
        .stroke();

      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor("#334155")
        .text(
          cleanPdfText(
            `Asesor Técnico: ${quote.ownerName}   ·   Contacto: ${quote.ownerPhone}`
          ),
          MARGIN_X,
          footerLineY + 8,
          { width: CONTENT_W - 90, align: "left", lineBreak: false }
        );

      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#64748b")
        .text(`Página ${p + 1} / ${totalPages}`, MARGIN_X, footerLineY + 8, {
          width: CONTENT_W,
          align: "right",
          lineBreak: false,
        });
    }

    doc.end();
  });
}
