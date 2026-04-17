-- ============================================================
-- Migration 008: Índices
-- ============================================================

-- ── Parcelas (tabela com mais volume) ──────────────────────
CREATE INDEX idx_parcelas_vencimento    ON parcelas (vencimento);
CREATE INDEX idx_parcelas_tipo_status   ON parcelas (tipo_movimento, status);
CREATE INDEX idx_parcelas_cliente       ON parcelas (cliente_id);
CREATE INDEX idx_parcelas_contrato      ON parcelas (contrato_id);
CREATE INDEX idx_parcelas_grupo         ON parcelas (grupo_id) WHERE grupo_id IS NOT NULL;
CREATE INDEX idx_parcelas_parcial       ON parcelas (parcial_origem_id) WHERE parcial_origem_id IS NOT NULL;

-- ── Tarefas ────────────────────────────────────────────────
CREATE INDEX idx_tarefas_responsavel    ON tarefas (responsavel_id);
CREATE INDEX idx_tarefas_cliente        ON tarefas (cliente_id);
CREATE INDEX idx_tarefas_status         ON tarefas (status);
CREATE INDEX idx_tarefas_previsao       ON tarefas (previsao_conclusao) WHERE previsao_conclusao IS NOT NULL;

-- ── Contratos ──────────────────────────────────────────────
CREATE INDEX idx_contratos_cliente      ON contratos (cliente_id);
CREATE INDEX idx_contratos_datas        ON contratos (inicio, fim);

-- ── Empresas ───────────────────────────────────────────────
CREATE INDEX idx_empresas_cliente       ON empresas (cliente_id);
CREATE INDEX idx_empresas_esp           ON empresas (esp_id);

-- ── Contrato especialistas ─────────────────────────────────
CREATE INDEX idx_ct_esp_contrato        ON contrato_especialistas (contrato_id);
CREATE INDEX idx_ct_esp_especialista    ON contrato_especialistas (especialista_id);

-- ── Comentários de tarefas ─────────────────────────────────
CREATE INDEX idx_tarefa_coment_tarefa   ON tarefa_comentarios (tarefa_id);

-- ── Histórico de tarefas ───────────────────────────────────
CREATE INDEX idx_tarefa_hist_tarefa     ON tarefa_historico (tarefa_id);

-- ── Logs ───────────────────────────────────────────────────
CREATE INDEX idx_access_log_user        ON access_log (user_id);
CREATE INDEX idx_access_log_data        ON access_log (acessado_em);
CREATE INDEX idx_audit_log_tabela       ON audit_log (tabela, registro_id);
CREATE INDEX idx_audit_log_usuario      ON audit_log (usuario_id);
CREATE INDEX idx_audit_log_data         ON audit_log (criado_em);

-- ── Usuários ───────────────────────────────────────────────
CREATE INDEX idx_usuarios_auth_id       ON usuarios (auth_id);
CREATE INDEX idx_usuarios_perfil        ON usuarios (perfil);
