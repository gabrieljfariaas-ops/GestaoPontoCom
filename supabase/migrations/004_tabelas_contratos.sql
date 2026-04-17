-- ============================================================
-- Migration 004: Tabelas de contratos
-- contratos, contrato_especialistas, contrato_divisoes
-- ============================================================

-- ── Contratos ──────────────────────────────────────────────
CREATE TABLE contratos (
  id                    SERIAL PRIMARY KEY,
  cliente_id            INT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  categoria             VARCHAR(100),
  descricao             TEXT,
  valor                 DECIMAL(12,2) NOT NULL CHECK (valor >= 0),
  entrada               DECIMAL(12,2) DEFAULT 0 CHECK (entrada >= 0),
  parcelas_qtd          SMALLINT NOT NULL CHECK (parcelas_qtd > 0),
  inicio                DATE NOT NULL,
  fim                   DATE NOT NULL,
  duracao_meses         SMALLINT,
  link_contrato         TEXT,
  pdf_nome              VARCHAR(255),
  pdf_tipo              VARCHAR(100),
  pdf_tamanho           INT,
  entrada_data_pagamento DATE,
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT chk_contrato_datas CHECK (fim >= inicio)
);

-- ── Especialistas por contrato ─────────────────────────────
CREATE TABLE contrato_especialistas (
  id               SERIAL PRIMARY KEY,
  contrato_id      INT NOT NULL REFERENCES contratos(id) ON DELETE CASCADE,
  especialista_id  INT NOT NULL REFERENCES especialistas(id) ON DELETE CASCADE,
  valor            DECIMAL(12,2) DEFAULT 0 CHECK (valor >= 0),
  CONSTRAINT uq_contrato_esp UNIQUE (contrato_id, especialista_id)
);

-- ── Divisões por empresa dentro do contrato ────────────────
CREATE TABLE contrato_divisoes (
  id                       SERIAL PRIMARY KEY,
  contrato_especialista_id INT NOT NULL REFERENCES contrato_especialistas(id) ON DELETE CASCADE,
  empresa_nome             VARCHAR(255) NOT NULL,
  tipo_id                  INT REFERENCES tipos_produto(id) ON DELETE SET NULL,
  papel                    papel_especialista DEFAULT 'Especialista',
  valor                    DECIMAL(12,2) DEFAULT 0 CHECK (valor >= 0)
);
