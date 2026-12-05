/**
 * Generador Atómico del Correlativo Anual de Cotizaciones (COT-YYYY-XXXX)
 * ----------------------------------------------------------------------------
 * Usa la zona horaria de Venezuela (America/Caracas) para determinar el año en
 * curso y garantiza mediante UPSERT atómico en PostgreSQL que dos técnicos
 * cotizando al mismo milisegundo jamás reciban el mismo número.
 */

import type pg from "pg";
import { getDbPool } from "./pool";

/** Obtiene el año actual en hora oficial de Venezuela (VET, UTC-4) */
export function getCurrentCaracasYear(date: Date = new Date()): number {
  const yearStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Caracas",
    year: "numeric",
  }).format(date);
  return Number(yearStr);
}

/** Formatea año y número secuencial como COT-YYYY-XXXX (mínimo 4 dígitos) */
export function formatQuoteCode(year: number, seqNumber: number): string {
  const padded = String(seqNumber).padStart(4, "0");
  return `COT-${year}-${padded}`;
}

/**
 * Reserva de forma atómica el siguiente correlativo dentro de una transacción
 * abierta de PostgreSQL (se usará al guardar cada cotización nueva).
 */
export async function allocateNextQuoteCode(
  dbClient: pg.PoolClient,
  year: number = getCurrentCaracasYear()
): Promise<{ year: number; seqNumber: number; code: string }> {
  const res = await dbClient.query(
    `INSERT INTO quote_counters (year, last_seq, updated_at)
     VALUES ($1, 1, NOW())
     ON CONFLICT (year)
     DO UPDATE SET last_seq = quote_counters.last_seq + 1, updated_at = NOW()
     RETURNING last_seq`,
    [year]
  );

  const seqNumber = Number(res.rows[0].last_seq);
  return {
    year,
    seqNumber,
    code: formatQuoteCode(year, seqNumber),
  };
}

/**
 * Consulta sin incrementar cuál será el próximo código disponible (ej. COT-2026-0001)
 * para mostrarlo en vivo en el portal y en la vista previa del constructor.
 */
export async function peekNextQuoteCode(
  year: number = getCurrentCaracasYear()
): Promise<{ year: number; nextSeq: number; nextCode: string }> {
  const pool = getDbPool();
  const res = await pool.query(
    "SELECT last_seq FROM quote_counters WHERE year = $1 LIMIT 1",
    [year]
  );
  const currentSeq = res.rows[0] ? Number(res.rows[0].last_seq) : 0;
  const nextSeq = currentSeq + 1;
  return {
    year,
    nextSeq,
    nextCode: formatQuoteCode(year, nextSeq),
  };
}
