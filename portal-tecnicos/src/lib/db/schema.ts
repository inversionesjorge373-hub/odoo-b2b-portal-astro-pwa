/**
 * Esquema Base de PostgreSQL y Migraciones Incrementales
 * ----------------------------------------------------------------------------
 *  - Paso 1 : users, user_sessions, audit_logs
 *  - Paso 3A: clients
 *  - Paso 3B: templates, template_items
 *  - Paso 4A: quote_counters, quotes, quote_items (correlativo COT-YYYY-XXXX)
 *  - Fase 7A: columna price_list ('mayor' | 'final') en quotes
 */

import { getDbPool } from "./pool";
import { getPortalConfig } from "../config";
import { hashPassword } from "../security/password";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(140) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  phone VARCHAR(50) NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'tecnico' CHECK (role IN ('admin', 'tecnico')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  totp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  totp_secret_enc TEXT,
  totp_pending_secret_enc TEXT,
  last_totp_step BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  two_factor_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ip_address VARCHAR(80),
  user_agent VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions(expires_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  event_type VARCHAR(60) NOT NULL,
  ip_address VARCHAR(80),
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Paso 3A: Cartera de Clientes por Técnico
CREATE TABLE IF NOT EXISTS clients (
  id SERIAL PRIMARY KEY,
  owner_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(180) NOT NULL,
  tax_id VARCHAR(50),
  phone VARCHAR(60),
  email VARCHAR(160),
  city VARCHAR(100),
  address TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clients_owner_user_id ON clients(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_clients_name ON clients(name);

-- Paso 3B: Plantillas / Kits Reutilizables (Personales + Oficiales C&W)
CREATE TABLE IF NOT EXISTS templates (
  id SERIAL PRIMARY KEY,
  owner_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  description TEXT,
  is_official BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_templates_owner_user_id ON templates(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_templates_is_official ON templates(is_official);

CREATE TABLE IF NOT EXISTS template_items (
  id SERIAL PRIMARY KEY,
  template_id INTEGER NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
  item_type VARCHAR(20) NOT NULL CHECK (item_type IN ('product', 'custom')),
  product_id INTEGER,
  sku_snapshot VARCHAR(90),
  description VARCHAR(320) NOT NULL,
  unit VARCHAR(50) NOT NULL DEFAULT 'Unidades',
  qty NUMERIC(12, 2) NOT NULL DEFAULT 1,
  custom_unit_price NUMERIC(12, 2),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_template_items_template_id ON template_items(template_id);

-- Paso 4A: Contador Atómico Anual y Tablas Base de Cotizaciones (COT-YYYY-XXXX)
CREATE TABLE IF NOT EXISTS quote_counters (
  year INTEGER PRIMARY KEY,
  last_seq INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quotes (
  id SERIAL PRIMARY KEY,
  code VARCHAR(24) NOT NULL UNIQUE,
  year INTEGER NOT NULL,
  seq_number INTEGER NOT NULL,
  owner_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  client_name_snapshot VARCHAR(180) NOT NULL DEFAULT '',
  client_tax_id_snapshot VARCHAR(50),
  client_phone_snapshot VARCHAR(60),
  client_city_snapshot VARCHAR(100),
  client_address_snapshot TEXT,
  price_list VARCHAR(16) NOT NULL DEFAULT 'mayor'
    CHECK (price_list IN ('mayor', 'final')),
  status VARCHAR(20) NOT NULL DEFAULT 'borrador'
    CHECK (status IN ('borrador', 'enviada', 'aprobada', 'anulada')),
  notes TEXT,
  total_usd NUMERIC(14, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (year, seq_number)
);

-- Fase 7A / 8B-1: Migración incremental segura para bases de datos ya creadas
ALTER TABLE quotes
  ADD COLUMN IF NOT EXISTS price_list VARCHAR(16) NOT NULL DEFAULT 'mayor';

ALTER TABLE quotes
  ALTER COLUMN client_name_snapshot SET DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_quotes_owner_user_id ON quotes(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_quotes_status ON quotes(status);
CREATE INDEX IF NOT EXISTS idx_quotes_created_at ON quotes(created_at DESC);

CREATE TABLE IF NOT EXISTS quote_items (
  id SERIAL PRIMARY KEY,
  quote_id INTEGER NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  item_type VARCHAR(20) NOT NULL CHECK (item_type IN ('product', 'custom')),
  product_id INTEGER,
  sku_snapshot VARCHAR(90),
  description VARCHAR(320) NOT NULL,
  unit VARCHAR(50) NOT NULL DEFAULT 'Unidades',
  qty NUMERIC(12, 2) NOT NULL DEFAULT 1,
  unit_price NUMERIC(14, 4) NOT NULL DEFAULT 0,
  line_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_quote_items_quote_id ON quote_items(quote_id);
`;

let readyPromise: Promise<void> | null = null;

async function runMigrationsAndSeed(): Promise<void> {
  const pool = getDbPool();
  const cfg = getPortalConfig();

  await pool.query(SCHEMA_SQL);

  // Limpiar sesiones vencidas al arrancar
  await pool.query("DELETE FROM user_sessions WHERE expires_at <= NOW()");

  // Crear el primer administrador automáticamente si no hay ninguno registrado
  const adminCountRes = await pool.query(
    "SELECT COUNT(*)::int AS total FROM users WHERE role = 'admin'"
  );
  const adminTotal = adminCountRes.rows[0]?.total ?? 0;

  if (adminTotal === 0 && cfg.initialAdmin.email && cfg.initialAdmin.password) {
    const passwordHash = await hashPassword(cfg.initialAdmin.password);
    await pool.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4, 'admin', TRUE)
       ON CONFLICT (email) DO NOTHING`,
      [
        cfg.initialAdmin.fullName,
        cfg.initialAdmin.email,
        cfg.initialAdmin.phone,
        passwordHash,
      ]
    );
    console.log(`[portal-tecnicos] Administrador inicial creado: ${cfg.initialAdmin.email}`);
  }
}

/** Garantiza que las tablas existan antes de procesar cualquier petición */
export async function ensureDatabaseReady(): Promise<void> {
  if (!readyPromise) {
    readyPromise = runMigrationsAndSeed().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}
