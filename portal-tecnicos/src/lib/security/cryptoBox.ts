/**
 * Cifrado Autenticado AES-256-GCM para Secretos en Base de Datos
 * ----------------------------------------------------------------------------
 * Las semillas 2FA (TOTP) nunca se guardan en texto plano en PostgreSQL: se
 * cifran con AES-256-GCM usando una llave derivada de PORTAL_SECRET.
 */

import crypto from "node:crypto";
import { getPortalConfig } from "../config";

function getDerivedAesKey(): Buffer {
  const { portalSecret } = getPortalConfig();
  return crypto.createHash("sha256").update(portalSecret).digest();
}

/** Cifra un texto sensible devolviendo iv.tag.ciphertext en hexadecimal */
export function encryptSecret(plainText: string): string {
  const key = getDerivedAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString("hex")}.${authTag.toString("hex")}.${encrypted.toString("hex")}`;
}

/** Descifra un valor previamente protegido con encryptSecret */
export function decryptSecret(payload: string): string {
  const parts = payload.split(".");
  if (parts.length !== 3) throw new Error("Formato de secreto cifrado inválido");

  const [ivHex, tagHex, dataHex] = parts;
  const key = getDerivedAesKey();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
