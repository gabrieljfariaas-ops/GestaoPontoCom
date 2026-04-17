-- ============================================================
-- Migration 006: Tabelas de tarefas
-- tarefas, tarefa_comentarios, tarefa_comentario_imagens,
-- tarefa_historico
-- ============================================================

-- ── Tarefas ────────────────────────────────────────────────
CREATE TABLE tarefas (
  id                  SERIAL PRIMARY KEY,
  titulo              VARCHAR(255) NOT NULL,
  descricao           TEXT,
  cliente_id          INT REFERENCES clientes(id) ON DELETE SET NULL,
  responsavel_id      INT REFERENCES especialistas(id) ON DELETE SET NULL,
  prioridade          prioridade_tarefa DEFAULT 'media',
  status              status_tarefa DEFAULT 'pendente',
  previsao_conclusao  DATE,
  data_conclusao      DATE,
  criado_em           TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ── Comentários de tarefas ─────────────────────────────────
CREATE TABLE tarefa_comentarios (
  id         SERIAL PRIMARY KEY,
  tarefa_id  INT NOT NULL REFERENCES tarefas(id) ON DELETE CASCADE,
  autor_nome VARCHAR(255) NOT NULL,
  autor_cor  VARCHAR(7) DEFAULT '#999',
  texto      TEXT NOT NULL,
  criado_em  TIMESTAMPTZ DEFAULT NOW()
);

-- ── Imagens de comentários ─────────────────────────────────
CREATE TABLE tarefa_comentario_imagens (
  id             SERIAL PRIMARY KEY,
  comentario_id  INT NOT NULL REFERENCES tarefa_comentarios(id) ON DELETE CASCADE,
  url            TEXT NOT NULL,
  ordem          SMALLINT DEFAULT 0
);

-- ── Histórico de alterações de tarefas ─────────────────────
CREATE TABLE tarefa_historico (
  id              SERIAL PRIMARY KEY,
  tarefa_id       INT NOT NULL REFERENCES tarefas(id) ON DELETE CASCADE,
  campo           VARCHAR(50) NOT NULL,
  valor_anterior  TEXT,
  valor_novo      TEXT,
  autor_nome      VARCHAR(255),
  criado_em       TIMESTAMPTZ DEFAULT NOW()
);
