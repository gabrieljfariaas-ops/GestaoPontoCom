-- ============================================================
-- Migration 003: Tabelas de clientes
-- clientes, empresas, socios
-- ============================================================

-- ── Clientes ───────────────────────────────────────────────
CREATE TABLE clientes (
  id          SERIAL PRIMARY KEY,
  nome        VARCHAR(255) NOT NULL,
  telefone    VARCHAR(20),
  email       VARCHAR(255),
  cpf_cnpj    VARCHAR(20),
  profissao   VARCHAR(100),
  aniversario DATE,
  endereco    TEXT,
  observacoes TEXT,
  status      status_cliente DEFAULT 'ativo',
  fase        SMALLINT DEFAULT 0 CHECK (fase BETWEEN 0 AND 5),
  esp_id1     INT REFERENCES especialistas(id) ON DELETE SET NULL,
  esp_id2     INT REFERENCES especialistas(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ── Empresas (normalização de cliente.empresas[]) ──────────
CREATE TABLE empresas (
  id         SERIAL PRIMARY KEY,
  cliente_id INT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  nome       VARCHAR(255) NOT NULL,
  esp_id     INT REFERENCES especialistas(id) ON DELETE SET NULL,
  aux_id     INT REFERENCES especialistas(id) ON DELETE SET NULL,
  tipo_id    INT REFERENCES tipos_produto(id) ON DELETE SET NULL,
  ordem      SMALLINT DEFAULT 0
);

-- ── Sócios (normalização de cliente.socios[]) ──────────────
CREATE TABLE socios (
  id            SERIAL PRIMARY KEY,
  cliente_id    INT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  nome          VARCHAR(255) NOT NULL,
  cpf           VARCHAR(20),
  participacao  DECIMAL(5,2),
  aniversario   DATE
);
