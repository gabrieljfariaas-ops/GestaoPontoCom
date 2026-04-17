-- ============================================================
-- Migration 013: Empresas vinculadas a tarefas
-- normaliza tarefa.empresa_nomes[]
-- ============================================================

CREATE TABLE IF NOT EXISTS tarefa_empresas (
  id           SERIAL PRIMARY KEY,
  tarefa_id     INT NOT NULL REFERENCES tarefas(id) ON DELETE CASCADE,
  empresa_nome  VARCHAR(255) NOT NULL,
  ordem         SMALLINT DEFAULT 0,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tarefa_empresas_tarefa ON tarefa_empresas (tarefa_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tarefa_empresas_unq ON tarefa_empresas (tarefa_id, empresa_nome);

ALTER TABLE tarefa_empresas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tarefa_empresas_admin_gestor" ON tarefa_empresas;
CREATE POLICY "tarefa_empresas_admin_gestor" ON tarefa_empresas FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

DROP POLICY IF EXISTS "tarefa_empresas_especialista" ON tarefa_empresas;
CREATE POLICY "tarefa_empresas_especialista" ON tarefa_empresas FOR ALL
  USING (
    auth_perfil() = 'especialista'
    AND tarefa_id IN (
      SELECT id FROM tarefas WHERE responsavel_id = auth_especialista_id()
    )
  );

DROP TRIGGER IF EXISTS audit_tarefa_empresas ON tarefa_empresas;
CREATE TRIGGER audit_tarefa_empresas
  AFTER INSERT OR UPDATE OR DELETE ON tarefa_empresas
  FOR EACH ROW EXECUTE FUNCTION trg_audit_log();