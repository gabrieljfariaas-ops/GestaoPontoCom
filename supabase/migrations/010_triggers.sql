-- ============================================================
-- Migration 010: Triggers
-- updated_at, audit_log, data_conclusao, derivar especialistas
-- ============================================================

-- ══════════════════════════════════════════════════════════
-- Trigger genérico: atualizar updated_at
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION trg_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Aplicar em todas as tabelas com updated_at
CREATE TRIGGER set_updated_at BEFORE UPDATE ON especialistas   FOR EACH ROW EXECUTE FUNCTION trg_set_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON usuarios        FOR EACH ROW EXECUTE FUNCTION trg_set_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON clientes        FOR EACH ROW EXECUTE FUNCTION trg_set_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON contratos       FOR EACH ROW EXECUTE FUNCTION trg_set_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON parcelas        FOR EACH ROW EXECUTE FUNCTION trg_set_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON tarefas         FOR EACH ROW EXECUTE FUNCTION trg_set_updated_at();

-- ══════════════════════════════════════════════════════════
-- Trigger: audit_log automático
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION trg_audit_log()
RETURNS TRIGGER AS $$
DECLARE
  v_usuario_id INT;
  v_acao acao_audit;
  v_old JSONB;
  v_new JSONB;
  v_reg_id INT;
BEGIN
  -- Tentar obter usuario_id do JWT
  BEGIN
    v_usuario_id := (
      current_setting('request.jwt.claims', true)::jsonb
      -> 'user_metadata' ->> 'usuario_id'
    )::int;
  EXCEPTION WHEN OTHERS THEN
    v_usuario_id := NULL;
  END;

  IF TG_OP = 'INSERT' THEN
    v_acao := 'insert';
    v_old  := NULL;
    v_new  := to_jsonb(NEW);
    v_reg_id := NEW.id;
  ELSIF TG_OP = 'UPDATE' THEN
    v_acao := 'update';
    v_old  := to_jsonb(OLD);
    v_new  := to_jsonb(NEW);
    v_reg_id := NEW.id;
  ELSIF TG_OP = 'DELETE' THEN
    v_acao := 'delete';
    v_old  := to_jsonb(OLD);
    v_new  := NULL;
    v_reg_id := OLD.id;
  END IF;

  INSERT INTO audit_log (usuario_id, acao, tabela, registro_id, dados_anteriores, dados_novos)
  VALUES (v_usuario_id, v_acao, TG_TABLE_NAME, v_reg_id, v_old, v_new);

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Aplicar audit em tabelas de negócio (não em logs)
CREATE TRIGGER audit_especialistas   AFTER INSERT OR UPDATE OR DELETE ON especialistas   FOR EACH ROW EXECUTE FUNCTION trg_audit_log();
CREATE TRIGGER audit_usuarios        AFTER INSERT OR UPDATE OR DELETE ON usuarios        FOR EACH ROW EXECUTE FUNCTION trg_audit_log();
CREATE TRIGGER audit_clientes        AFTER INSERT OR UPDATE OR DELETE ON clientes        FOR EACH ROW EXECUTE FUNCTION trg_audit_log();
CREATE TRIGGER audit_empresas        AFTER INSERT OR UPDATE OR DELETE ON empresas        FOR EACH ROW EXECUTE FUNCTION trg_audit_log();
CREATE TRIGGER audit_socios          AFTER INSERT OR UPDATE OR DELETE ON socios          FOR EACH ROW EXECUTE FUNCTION trg_audit_log();
CREATE TRIGGER audit_contratos       AFTER INSERT OR UPDATE OR DELETE ON contratos       FOR EACH ROW EXECUTE FUNCTION trg_audit_log();
CREATE TRIGGER audit_ct_esp          AFTER INSERT OR UPDATE OR DELETE ON contrato_especialistas FOR EACH ROW EXECUTE FUNCTION trg_audit_log();
CREATE TRIGGER audit_ct_div          AFTER INSERT OR UPDATE OR DELETE ON contrato_divisoes      FOR EACH ROW EXECUTE FUNCTION trg_audit_log();
CREATE TRIGGER audit_parcelas        AFTER INSERT OR UPDATE OR DELETE ON parcelas        FOR EACH ROW EXECUTE FUNCTION trg_audit_log();
CREATE TRIGGER audit_tarefas         AFTER INSERT OR UPDATE OR DELETE ON tarefas         FOR EACH ROW EXECUTE FUNCTION trg_audit_log();
CREATE TRIGGER audit_tarefa_coment   AFTER INSERT OR UPDATE OR DELETE ON tarefa_comentarios     FOR EACH ROW EXECUTE FUNCTION trg_audit_log();
CREATE TRIGGER audit_tipos_produto   AFTER INSERT OR UPDATE OR DELETE ON tipos_produto   FOR EACH ROW EXECUTE FUNCTION trg_audit_log();
CREATE TRIGGER audit_centros_custo   AFTER INSERT OR UPDATE OR DELETE ON centros_custo   FOR EACH ROW EXECUTE FUNCTION trg_audit_log();
CREATE TRIGGER audit_planos_conta    AFTER INSERT OR UPDATE OR DELETE ON planos_conta    FOR EACH ROW EXECUTE FUNCTION trg_audit_log();

-- ══════════════════════════════════════════════════════════
-- Trigger: setar data_conclusao ao concluir tarefa
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION trg_tarefa_data_conclusao()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'concluida' AND (OLD.status IS NULL OR OLD.status != 'concluida') THEN
    NEW.data_conclusao = CURRENT_DATE;
  ELSIF NEW.status != 'concluida' AND OLD.status = 'concluida' THEN
    NEW.data_conclusao = NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tarefa_conclusao BEFORE UPDATE ON tarefas
  FOR EACH ROW EXECUTE FUNCTION trg_tarefa_data_conclusao();

-- ══════════════════════════════════════════════════════════
-- Trigger: derivar esp_id1/esp_id2 do cliente a partir das empresas
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION trg_derivar_especialistas_cliente()
RETURNS TRIGGER AS $$
DECLARE
  v_cliente_id INT;
  v_esp_id1 INT;
  v_esp_id2 INT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_cliente_id := OLD.cliente_id;
  ELSE
    v_cliente_id := NEW.cliente_id;
  END IF;

  -- Pega esp_id e aux_id da primeira empresa (menor ordem)
  SELECT esp_id, aux_id INTO v_esp_id1, v_esp_id2
  FROM empresas
  WHERE cliente_id = v_cliente_id
  ORDER BY ordem, id
  LIMIT 1;

  UPDATE clientes
  SET esp_id1 = v_esp_id1,
      esp_id2 = v_esp_id2
  WHERE id = v_cliente_id;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER derivar_esp_after_insert AFTER INSERT ON empresas
  FOR EACH ROW EXECUTE FUNCTION trg_derivar_especialistas_cliente();

CREATE TRIGGER derivar_esp_after_update AFTER UPDATE ON empresas
  FOR EACH ROW EXECUTE FUNCTION trg_derivar_especialistas_cliente();

CREATE TRIGGER derivar_esp_after_delete AFTER DELETE ON empresas
  FOR EACH ROW EXECUTE FUNCTION trg_derivar_especialistas_cliente();
