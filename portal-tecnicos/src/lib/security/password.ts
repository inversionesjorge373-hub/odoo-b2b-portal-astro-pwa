/**
 * Cifrado Seguro de Contraseñas (scrypt + timingSafeEqual)
 * ----------------------------------------------------------------------------
 * Utiliza el motor criptográfico nativo de Node.js con sales aleatorias de
 * 16 bytes, evitando dependencias nativas C++ frágiles en Alpine Linux.
 */

import crypto from "node:crypto";

const KEY_LEN = 64;

/** Genera un hash seguro con formato 'scrypt$<saltHex>$<hashHex>' */
export async function hashPassword(plainPassword: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(plainPassword, salt, KEY_LEN, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt$${salt}$${derivedKey.toString("hex")}`;
}

/** Verifica una contraseña en tiempo constante para impedir ataques de temporización */
export async function verifyPassword(
  plainPassword: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;

  const [, salt, hashHex] = parts;
  const expectedBuf = Buffer.from(hashHex, "hex");
  if (expectedBuf.length !== KEY_LEN) return false;

  const derivedKey = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(plainPassword, salt, KEY_LEN, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });

  return crypto.timingSafeEqual(expectedBuf, derivedKey);
}
