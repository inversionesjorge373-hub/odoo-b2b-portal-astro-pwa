/**
 * Limitador de Intentos Anti-Fuerza Bruta en Memoria
 * ----------------------------------------------------------------------------
 * Bloquea temporalmente ráfagas de contraseñas o códigos 2FA incorrectos
 * (máximo 5 fallos cada 10 minutos por combinación de IP/cuenta).
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 10 * 60 * 1000; // 10 minutos

export function isRateLimited(key: string): { blocked: boolean; retryAfterMinutes: number } {
  const now = Date.now();
  const entry = buckets.get(key);

  if (!entry || now >= entry.resetAt) {
    buckets.delete(key);
    return { blocked: false, retryAfterMinutes: 0 };
  }

  if (entry.count >= MAX_ATTEMPTS) {
    const mins = Math.max(1, Math.ceil((entry.resetAt - now) / 60_000));
    return { blocked: true, retryAfterMinutes: mins };
  }

  return { blocked: false, retryAfterMinutes: 0 };
}

export function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = buckets.get(key);

  if (!entry || now >= entry.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearFailedAttempts(key: string): void {
  buckets.delete(key);
}
