-- ============================================================
-- Migration 002: Tabelas base (sem dependências complexas)
-- especialistas, tipos_produto, centros_custo, planos_conta
-- ============================================================

-- ── Especialistas ──────────────────────────────────────────
CREATE TABLE especialistas (
  id         SERIAL PRIMARY KEY,
  nome       VARCHAR(255) NOT NULL,
  cargo      VARCHAR(100),
  email      VARCHAR(255),
  telefone   VARCHAR(20),
  cor        VARCHAR(7) DEFAULT '#999',
  ativo      BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── Usuários (vinculados ao Supabase Auth) ─────────────────
-- auth_id referencia auth.users(id) do Supabase Auth
CREATE TABLE usuarios (
  id               SERIAL PRIMARY KEY,
  auth_id          UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  nome             VARCHAR(255) NOT NULL,
  email            VARCHAR(255) UNIQUE NOT NULL,
  perfil           perfil_usuario NOT NULL DEFAULT 'especialista',
  especialista_id  INT REFERENCES especialistas(id) ON DELETE SET NULL,
  cor              VARCHAR(7) DEFAULT '#0d72b9',
  foto_url         TEXT,
  first_login      BOOLEAN DEFAULT TRUE,
  ativo            BOOLEAN DEFAULT TRUE,
  perms            JSONB DEFAULT '[]'::jsonb,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT uq_usuario_especialista UNIQUE (especialista_id)
);

-- ── Tipos de Produto / Serviço ─────────────────────────────
CREATE TABLE tipos_produto (
  id         SERIAL PRIMARY KEY,
  nome       VARCHAR(255) NOT NULL UNIQUE,
  descricao  TEXT,
  ativo      BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── Centros de Custo ───────────────────────────────────────
CREATE TABLE centros_custo (
  id         SERIAL PRIMARY KEY,
  nome       VARCHAR(255) NOT NULL UNIQUE,
  descricao  TEXT,
  ativo      BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── Planos de Conta ────────────────────────────────────────
CREATE TABLE planos_conta (
  id              SERIAL PRIMARY KEY,
  centro_custo_id INT NOT NULL REFERENCES centros_custo(id) ON DELETE RESTRICT,
  nome            VARCHAR(255) NOT NULL,
  descricao       TEXT,
  ativo           BOOLEAN DEFAULT TRUE,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT uq_plano_por_centro UNIQUE (centro_custo_id, nome)
);
