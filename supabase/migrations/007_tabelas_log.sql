-- ============================================================
-- Migration 007: Tabelas de log
-- access_log, audit_log
-- ============================================================

-- ── Log de acessos ─────────────────────────────────────────
CREATE TABLE access_log (
  id              SERIAL PRIMARY KEY,
  user_id         INT REFERENCES usuarios(id) ON DELETE SET NULL,
  especialista_id INT,
  nome_usuario    VARCHAR(255),
  perfil          VARCHAR(50),
  acessado_em     TIMESTAMPTZ DEFAULT NOW(),
  ip_address      INET,
  user_agent      TEXT
);

-- ── Log de auditoria ───────────────────────────────────────
CREATE TABLE audit_log (
  id               BIGSERIAL PRIMARY KEY,
  usuario_id       INT REFERENCES usuarios(id) ON DELETE SET NULL,
  acao             acao_audit NOT NULL,
  tabela           VARCHAR(100) NOT NULL,
  registro_id      INT NOT NULL,
  dados_anteriores JSONB,
  dados_novos      JSONB,
  criado_em        TIMESTAMPTZ DEFAULT NOW()
);
