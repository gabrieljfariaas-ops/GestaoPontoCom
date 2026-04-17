-- ============================================================
-- Migration 005: Tabelas financeiras
-- parcelas
-- ============================================================

CREATE TABLE parcelas (
  id                SERIAL PRIMARY KEY,
  contrato_id       INT REFERENCES contratos(id) ON DELETE SET NULL,
  cliente_id        INT REFERENCES clientes(id) ON DELETE SET NULL,
  referencia_nome   VARCHAR(255),
  tipo_movimento    tipo_movimento NOT NULL,
  empresa           VARCHAR(255),
  empresa_nomes     JSONB,
  centro_custo_id   INT REFERENCES centros_custo(id) ON DELETE SET NULL,
  plano_conta_id    INT REFERENCES planos_conta(id) ON DELETE SET NULL,
  categoria         VARCHAR(100),
  num               SMALLINT DEFAULT 1,
  total             SMALLINT DEFAULT 1,
  vencimento        DATE NOT NULL,
  valor             DECIMAL(12,2) NOT NULL CHECK (valor > 0),
  valor_pago        DECIMAL(12,2) CHECK (valor_pago >= 0),
  data_pagamento    DATE,
  status            status_parcela DEFAULT 'pendente',
  forma_pgto        forma_pagamento,
  observacoes       TEXT,
  is_entrada        BOOLEAN DEFAULT FALSE,
  grupo_id          BIGINT,
  parcial_origem_id INT REFERENCES parcelas(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);
