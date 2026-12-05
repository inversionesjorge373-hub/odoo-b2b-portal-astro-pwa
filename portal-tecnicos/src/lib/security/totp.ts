/**
 * Segundo Factor de Autenticación TOTP (RFC 6238 / RFC 4648) + Código QR
 * ----------------------------------------------------------------------------
 * Totalmente compatible con Google Authenticator, Authy y Microsoft Authenticator.
 * Genera el código QR localmente en el servidor sin enviar llaves a terceros.
 */

import crypto from "node:crypto";
import QRCode from "qrcode";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;
const DIGITS = 6;

/** Codifica bytes aleatorios a Base32 estándar RFC 4648 */
export function encodeBase32(data: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of data) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

/** Decodifica una semilla Base32 a Buffer binario */
export function decodeBase32(encoded: string): Buffer {
  const cleaned = encoded.toUpperCase().replace(/=+$/g, "").replace(/\s+/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error("Carácter Base32 inválido");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** Genera una nueva semilla aleatoria de 160 bits (20 bytes) en Base32 */
export function generateTotpSecret(): string {
  return encodeBase32(crypto.randomBytes(20));
}

/** Calcula el código HOTP de 6 dígitos para un contador de 64 bits dado */
function computeHotp(secretBytes: Buffer, counter: number): string {
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter), 0);

  const hmac = crypto.createHmac("sha1", secretBytes).update(counterBuf).digest();
  const offset = hmac[19] & 0x0f;
  const binaryCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(binaryCode % 10 ** DIGITS).padStart(DIGITS, "0");
}

/**
 * Verifica un código de 6 dígitos admitiendo una ventana de ±1 paso (30s)
 * para tolerar ligeros desfases de reloj en el teléfono del técnico, e impide
 * reutilizar el mismo código (replay protection).
 */
export function verifyTotpCode(
  base32Secret: string,
  inputCode: string,
  lastUsedStep: number | null
): { valid: boolean; matchedStep: number } {
  const cleanCode = String(inputCode || "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleanCode)) {
    return { valid: false, matchedStep: 0 };
  }

  const secretBytes = decodeBase32(base32Secret);
  const currentStep = Math.floor(Date.now() / 1000 / STEP_SECONDS);

  for (const offset of [0, -1, 1]) {
    const candidateStep = currentStep + offset;
    if (lastUsedStep !== null && candidateStep <= lastUsedStep) {
      continue;
    }
    const expected = computeHotp(secretBytes, candidateStep);
    const a = Buffer.from(cleanCode, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { valid: true, matchedStep: candidateStep };
    }
  }

  return { valid: false, matchedStep: 0 };
}

/** Construye la URI otpauth:// y su imagen QR en Data URL (PNG base64) */
export async function buildTotpQrDataUrl(email: string, base32Secret: string): Promise<{
  otpauthUrl: string;
  qrDataUrl: string;
}> {
  const issuer = "Cable & Wireless";
  const label = encodeURIComponent(`${issuer}:${email}`);
  const otpauthUrl = `otpauth://totp/${label}?secret=${base32Secret}&issuer=${encodeURIComponent(
    issuer
  )}&algorithm=SHA1&digits=6&period=30`;

  const qrDataUrl = await QRCode.toDataURL(otpauthUrl, {
    width: 240,
    margin: 2,
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });

  return { otpauthUrl, qrDataUrl };
}
