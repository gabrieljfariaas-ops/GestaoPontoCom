-- ============================================================
-- Migration 009: Row Level Security (RLS) Policies
-- ============================================================

-- ── Helper: extrair perfil e especialista_id do JWT ────────
-- O Supabase Auth armazena metadata customizada em auth.users.raw_user_meta_data
-- Ao criar o usuário, setar: perfil, usuario_id, especialista_id

CREATE OR REPLACE FUNCTION auth_perfil()
RETURNS TEXT AS $$
  SELECT COALESCE(
    current_setting('request.jwt.claims', true)::jsonb -> 'user_metadata' ->> 'perfil',
    'especialista'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION auth_especialista_id()
RETURNS INT AS $$
  SELECT (
    current_setting('request.jwt.claims', true)::jsonb -> 'user_metadata' ->> 'especialista_id'
  )::int;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION auth_usuario_id()
RETURNS INT AS $$
  SELECT (
    current_setting('request.jwt.claims', true)::jsonb -> 'user_metadata' ->> 'usuario_id'
  )::int;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ══════════════════════════════════════════════════════════
-- Habilitar RLS em todas as tabelas
-- ══════════════════════════════════════════════════════════
ALTER TABLE especialistas           ENABLE ROW LEVEL SECURITY;
ALTER TABLE usuarios                ENABLE ROW LEVEL SECURITY;
ALTER TABLE tipos_produto           ENABLE ROW LEVEL SECURITY;
ALTER TABLE centros_custo           ENABLE ROW LEVEL SECURITY;
ALTER TABLE planos_conta            ENABLE ROW LEVEL SECURITY;
ALTER TABLE clientes                ENABLE ROW LEVEL SECURITY;
ALTER TABLE empresas                ENABLE ROW LEVEL SECURITY;
ALTER TABLE socios                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE contratos               ENABLE ROW LEVEL SECURITY;
ALTER TABLE contrato_especialistas  ENABLE ROW LEVEL SECURITY;
ALTER TABLE contrato_divisoes       ENABLE ROW LEVEL SECURITY;
ALTER TABLE parcelas                ENABLE ROW LEVEL SECURITY;
ALTER TABLE tarefas                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE tarefa_comentarios      ENABLE ROW LEVEL SECURITY;
ALTER TABLE tarefa_comentario_imagens ENABLE ROW LEVEL SECURITY;
ALTER TABLE tarefa_historico        ENABLE ROW LEVEL SECURITY;
ALTER TABLE access_log              ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log               ENABLE ROW LEVEL SECURITY;

-- ══════════════════════════════════════════════════════════
-- POLÍTICAS: Admin e Gestor têm acesso total, 
-- Especialista tem acesso restrito
-- ══════════════════════════════════════════════════════════

-- ── Especialistas ──────────────────────────────────────────
CREATE POLICY "especialistas_select" ON especialistas FOR SELECT
  USING (TRUE); -- todos podem ver especialistas

CREATE POLICY "especialistas_modify" ON especialistas FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

-- ── Usuários ───────────────────────────────────────────────
CREATE POLICY "usuarios_admin_all" ON usuarios FOR ALL
  USING (auth_perfil() = 'admin');

CREATE POLICY "usuarios_self_select" ON usuarios FOR SELECT
  USING (auth_id = auth.uid());

CREATE POLICY "usuarios_self_update" ON usuarios FOR UPDATE
  USING (auth_id = auth.uid())
  WITH CHECK (auth_id = auth.uid());

-- ── Tipos de Produto ───────────────────────────────────────
CREATE POLICY "tipos_produto_select" ON tipos_produto FOR SELECT
  USING (TRUE);

CREATE POLICY "tipos_produto_modify" ON tipos_produto FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

-- ── Centros de Custo ───────────────────────────────────────
CREATE POLICY "centros_custo_select" ON centros_custo FOR SELECT
  USING (TRUE);

CREATE POLICY "centros_custo_modify" ON centros_custo FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

-- ── Planos de Conta ────────────────────────────────────────
CREATE POLICY "planos_conta_select" ON planos_conta FOR SELECT
  USING (TRUE);

CREATE POLICY "planos_conta_modify" ON planos_conta FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

-- ── Clientes ───────────────────────────────────────────────
-- Admin/Gestor: todos. Especialista: apenas clientes de suas empresas
CREATE POLICY "clientes_admin_gestor" ON clientes FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

CREATE POLICY "clientes_especialista_select" ON clientes FOR SELECT
  USING (
    auth_perfil() = 'especialista'
    AND (
      esp_id1 = auth_especialista_id()
      OR esp_id2 = auth_especialista_id()
      OR id IN (
        SELECT cliente_id FROM empresas
        WHERE esp_id = auth_especialista_id() OR aux_id = auth_especialista_id()
      )
    )
  );

-- ── Empresas ───────────────────────────────────────────────
CREATE POLICY "empresas_admin_gestor" ON empresas FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

CREATE POLICY "empresas_especialista_select" ON empresas FOR SELECT
  USING (
    auth_perfil() = 'especialista'
    AND (esp_id = auth_especialista_id() OR aux_id = auth_especialista_id())
  );

-- ── Sócios ─────────────────────────────────────────────────
CREATE POLICY "socios_admin_gestor" ON socios FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

CREATE POLICY "socios_especialista_select" ON socios FOR SELECT
  USING (
    auth_perfil() = 'especialista'
    AND cliente_id IN (
      SELECT cliente_id FROM empresas
      WHERE esp_id = auth_especialista_id() OR aux_id = auth_especialista_id()
    )
  );

-- ── Contratos ──────────────────────────────────────────────
CREATE POLICY "contratos_admin_gestor" ON contratos FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

CREATE POLICY "contratos_especialista_select" ON contratos FOR SELECT
  USING (
    auth_perfil() = 'especialista'
    AND id IN (
      SELECT contrato_id FROM contrato_especialistas
      WHERE especialista_id = auth_especialista_id()
    )
  );

-- ── Contrato Especialistas ─────────────────────────────────
CREATE POLICY "ct_esp_admin_gestor" ON contrato_especialistas FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

CREATE POLICY "ct_esp_especialista_select" ON contrato_especialistas FOR SELECT
  USING (
    auth_perfil() = 'especialista'
    AND especialista_id = auth_especialista_id()
  );

-- ── Contrato Divisões ──────────────────────────────────────
CREATE POLICY "ct_div_admin_gestor" ON contrato_divisoes FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

CREATE POLICY "ct_div_especialista_select" ON contrato_divisoes FOR SELECT
  USING (
    auth_perfil() = 'especialista'
    AND contrato_especialista_id IN (
      SELECT id FROM contrato_especialistas
      WHERE especialista_id = auth_especialista_id()
    )
  );

-- ── Parcelas ───────────────────────────────────────────────
CREATE POLICY "parcelas_admin_gestor" ON parcelas FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

-- Especialista não tem acesso ao financeiro (conforme tabela de permissões)

-- ── Tarefas ────────────────────────────────────────────────
CREATE POLICY "tarefas_admin_gestor" ON tarefas FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

CREATE POLICY "tarefas_especialista" ON tarefas FOR ALL
  USING (
    auth_perfil() = 'especialista'
    AND responsavel_id = auth_especialista_id()
  );

-- ── Tarefa Comentários ─────────────────────────────────────
CREATE POLICY "tarefa_coment_admin_gestor" ON tarefa_comentarios FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

CREATE POLICY "tarefa_coment_especialista" ON tarefa_comentarios FOR ALL
  USING (
    auth_perfil() = 'especialista'
    AND tarefa_id IN (
      SELECT id FROM tarefas WHERE responsavel_id = auth_especialista_id()
    )
  );

-- ── Tarefa Comentário Imagens ──────────────────────────────
CREATE POLICY "tarefa_img_admin_gestor" ON tarefa_comentario_imagens FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

CREATE POLICY "tarefa_img_especialista" ON tarefa_comentario_imagens FOR SELECT
  USING (
    auth_perfil() = 'especialista'
    AND comentario_id IN (
      SELECT tc.id FROM tarefa_comentarios tc
      JOIN tarefas t ON t.id = tc.tarefa_id
      WHERE t.responsavel_id = auth_especialista_id()
    )
  );

-- ── Tarefa Histórico ───────────────────────────────────────
CREATE POLICY "tarefa_hist_admin_gestor" ON tarefa_historico FOR ALL
  USING (auth_perfil() IN ('admin', 'gestor'));

CREATE POLICY "tarefa_hist_especialista_select" ON tarefa_historico FOR SELECT
  USING (
    auth_perfil() = 'especialista'
    AND tarefa_id IN (
      SELECT id FROM tarefas WHERE responsavel_id = auth_especialista_id()
    )
  );

-- ── Access Log ─────────────────────────────────────────────
CREATE POLICY "access_log_admin" ON access_log FOR SELECT
  USING (auth_perfil() = 'admin');

CREATE POLICY "access_log_insert" ON access_log FOR INSERT
  WITH CHECK (TRUE); -- qualquer autenticado pode registrar seu login

-- ── Audit Log ──────────────────────────────────────────────
CREATE POLICY "audit_log_admin" ON audit_log FOR SELECT
  USING (auth_perfil() = 'admin');

-- Triggers inserem com SECURITY DEFINER, não precisa de policy de insert para usuários
