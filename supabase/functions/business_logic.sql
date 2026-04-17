-- ============================================================
-- Database Functions (RPCs) — Lógica de negócio
-- ============================================================

-- ══════════════════════════════════════════════════════════
-- fn_split_amount_evenly: distribui valor com centavos
-- Replica a lógica splitAmountEvenly() do front-end
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_split_amount_evenly(
  p_total DECIMAL(12,2),
  p_parts INT
)
RETURNS DECIMAL(12,2)[] AS $$
DECLARE
  v_base   DECIMAL(12,2);
  v_resto  INT;
  v_result DECIMAL(12,2)[];
  i        INT;
BEGIN
  IF p_parts <= 0 THEN
    RAISE EXCEPTION 'Número de partes deve ser maior que zero';
  END IF;

  v_base  := TRUNC(p_total / p_parts, 2);
  v_resto := (p_total * 100)::int - (v_base * 100)::int * p_parts;

  FOR i IN 1..p_parts LOOP
    IF i <= v_resto THEN
      v_result := array_append(v_result, v_base + 0.01);
    ELSE
      v_result := array_append(v_result, v_base);
    END IF;
  END LOOP;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql IMMUTABLE;


-- ══════════════════════════════════════════════════════════
-- fn_baixa_parcela: baixa total ou parcial
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_baixa_parcela(
  p_parcela_id   INT,
  p_valor_pago   DECIMAL(12,2),
  p_forma_pgto   TEXT,
  p_data_pgto    DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB AS $$
DECLARE
  v_parcela   parcelas%ROWTYPE;
  v_saldo     DECIMAL(12,2);
  v_nova_id   INT;
BEGIN
  -- Lock da parcela para evitar concorrência
  SELECT * INTO v_parcela FROM parcelas WHERE id = p_parcela_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parcela % não encontrada', p_parcela_id;
  END IF;

  IF v_parcela.status IN ('pago', 'pago_parcial') THEN
    RAISE EXCEPTION 'Parcela já possui pagamento registrado';
  END IF;

  IF p_valor_pago <= 0 THEN
    RAISE EXCEPTION 'Valor pago deve ser maior que zero';
  END IF;

  IF p_valor_pago > v_parcela.valor THEN
    RAISE EXCEPTION 'Valor pago (%) não pode ser maior que o valor da parcela (%)', p_valor_pago, v_parcela.valor;
  END IF;

  v_saldo := v_parcela.valor - p_valor_pago;

  IF v_saldo <= 0.01 THEN
    -- Baixa total
    UPDATE parcelas SET
      status         = 'pago',
      valor_pago     = p_valor_pago,
      forma_pgto     = p_forma_pgto::forma_pagamento,
      data_pagamento = p_data_pgto
    WHERE id = p_parcela_id;

    v_nova_id := NULL;
  ELSE
    -- Baixa parcial: atualiza original + cria parcela-resto
    UPDATE parcelas SET
      status         = 'pago_parcial',
      valor_pago     = p_valor_pago,
      forma_pgto     = p_forma_pgto::forma_pagamento,
      data_pagamento = p_data_pgto
    WHERE id = p_parcela_id;

    INSERT INTO parcelas (
      contrato_id, cliente_id, referencia_nome, tipo_movimento,
      empresa, empresa_nomes, centro_custo_id, plano_conta_id,
      categoria, num, total, vencimento, valor, status,
      parcial_origem_id, grupo_id
    )
    SELECT
      contrato_id, cliente_id, referencia_nome, tipo_movimento,
      empresa, empresa_nomes, centro_custo_id, plano_conta_id,
      categoria, num, total, vencimento, v_saldo, 'pendente',
      p_parcela_id, grupo_id
    FROM parcelas WHERE id = p_parcela_id
    RETURNING id INTO v_nova_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'parcela_id', p_parcela_id,
    'parcela_resto_id', v_nova_id,
    'saldo', v_saldo
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ══════════════════════════════════════════════════════════
-- fn_estorno_parcela: desfaz baixa e remove parcelas-resto
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_estorno_parcela(
  p_parcela_id INT
)
RETURNS JSONB AS $$
DECLARE
  v_parcela    parcelas%ROWTYPE;
  v_removidas  INT := 0;
BEGIN
  SELECT * INTO v_parcela FROM parcelas WHERE id = p_parcela_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parcela % não encontrada', p_parcela_id;
  END IF;

  IF v_parcela.status NOT IN ('pago', 'pago_parcial') THEN
    RAISE EXCEPTION 'Parcela não está paga — nada a estornar';
  END IF;

  -- Remover parcelas-resto recursivamente
  WITH RECURSIVE resto AS (
    SELECT id FROM parcelas WHERE parcial_origem_id = p_parcela_id
    UNION ALL
    SELECT p.id FROM parcelas p JOIN resto r ON p.parcial_origem_id = r.id
  )
  DELETE FROM parcelas WHERE id IN (SELECT id FROM resto);

  GET DIAGNOSTICS v_removidas = ROW_COUNT;

  -- Resetar parcela original
  UPDATE parcelas SET
    status         = 'pendente',
    valor_pago     = NULL,
    forma_pgto     = NULL,
    data_pagamento = NULL
  WHERE id = p_parcela_id;

  RETURN jsonb_build_object(
    'ok', true,
    'parcela_id', p_parcela_id,
    'parcelas_removidas', v_removidas
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ══════════════════════════════════════════════════════════
-- fn_atualizar_parcela_manual: edição manual com saldo remanescente
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_atualizar_parcela_manual(
  p_parcela_id   INT,
  p_valor        DECIMAL(12,2),
  p_vencimento   DATE,
  p_status       TEXT,
  p_valor_pago   DECIMAL(12,2) DEFAULT NULL,
  p_forma_pgto   TEXT DEFAULT NULL,
  p_data_pgto    DATE DEFAULT NULL,
  p_observacoes  TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_parcela      parcelas%ROWTYPE;
  v_status       status_parcela;
  v_forma        forma_pagamento;
  v_resto_id     INT;
  v_removidas    INT := 0;
  v_saldo        DECIMAL(12,2);
BEGIN
  SELECT * INTO v_parcela FROM parcelas WHERE id = p_parcela_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parcela % não encontrada', p_parcela_id;
  END IF;

  IF p_valor IS NULL OR p_valor <= 0 THEN
    RAISE EXCEPTION 'Valor da parcela deve ser maior que zero';
  END IF;

  IF p_vencimento IS NULL THEN
    RAISE EXCEPTION 'Vencimento é obrigatório';
  END IF;

  v_status := p_status::status_parcela;
  v_forma := NULLIF(BTRIM(COALESCE(p_forma_pgto, '')), '')::forma_pagamento;

  WITH RECURSIVE resto AS (
    SELECT id FROM parcelas WHERE parcial_origem_id = p_parcela_id
    UNION ALL
    SELECT p.id FROM parcelas p JOIN resto r ON p.parcial_origem_id = r.id
  )
  DELETE FROM parcelas WHERE id IN (SELECT id FROM resto);

  GET DIAGNOSTICS v_removidas = ROW_COUNT;

  IF v_status IN ('pago', 'pago_parcial') THEN
    IF p_valor_pago IS NULL OR p_valor_pago <= 0 OR p_valor_pago > p_valor THEN
      RAISE EXCEPTION 'Valor pago deve ser maior que zero e menor ou igual ao valor da parcela';
    END IF;

    v_saldo := ROUND((p_valor - p_valor_pago)::numeric, 2);

    IF v_status = 'pago' AND v_saldo > 0.01 THEN
      RAISE EXCEPTION 'Para status pago, o valor pago deve quitar a parcela integralmente';
    END IF;

    IF v_status = 'pago_parcial' AND v_saldo <= 0.01 THEN
      RAISE EXCEPTION 'Para status pago_parcial, informe um valor pago menor que o valor da parcela';
    END IF;

    UPDATE parcelas SET
      valor          = p_valor,
      vencimento     = p_vencimento,
      status         = v_status,
      valor_pago     = p_valor_pago,
      forma_pgto     = v_forma,
      data_pagamento = COALESCE(p_data_pgto, CURRENT_DATE),
      observacoes    = p_observacoes,
      updated_at     = NOW()
    WHERE id = p_parcela_id;

    IF v_status = 'pago_parcial' THEN
      INSERT INTO parcelas (
        contrato_id, cliente_id, referencia_nome, tipo_movimento,
        empresa, empresa_nomes, centro_custo_id, plano_conta_id,
        categoria, num, total, vencimento, valor, status,
        observacoes, is_entrada, grupo_id, parcial_origem_id
      )
      SELECT
        contrato_id, cliente_id, referencia_nome, tipo_movimento,
        empresa, empresa_nomes, centro_custo_id, plano_conta_id,
        categoria, num, total, p_vencimento, v_saldo, 'pendente',
        CONCAT('Saldo restante gerado por edição manual da parcela ', COALESCE(num::text, '—'), '/', COALESCE(total::text, '—'), '.'),
        is_entrada, grupo_id, id
      FROM parcelas
      WHERE id = p_parcela_id
      RETURNING id INTO v_resto_id;
    ELSE
      v_resto_id := NULL;
    END IF;
  ELSE
    UPDATE parcelas SET
      valor          = p_valor,
      vencimento     = p_vencimento,
      status         = v_status,
      valor_pago     = NULL,
      forma_pgto     = NULL,
      data_pagamento = NULL,
      observacoes    = p_observacoes,
      updated_at     = NOW()
    WHERE id = p_parcela_id;

    v_resto_id := NULL;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'parcela_id', p_parcela_id,
    'parcela_resto_id', v_resto_id,
    'parcelas_resto_removidas', v_removidas
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ══════════════════════════════════════════════════════════
-- fn_excluir_parcela_manual: remove uma parcela e seus saldos vinculados
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_excluir_parcela_manual(
  p_parcela_id INT
)
RETURNS JSONB AS $$
DECLARE
  v_removidas INT := 0;
BEGIN
  WITH RECURSIVE alvo AS (
    SELECT id FROM parcelas WHERE id = p_parcela_id
    UNION ALL
    SELECT p.id FROM parcelas p JOIN alvo a ON p.parcial_origem_id = a.id
  )
  DELETE FROM parcelas WHERE id IN (SELECT id FROM alvo);

  GET DIAGNOSTICS v_removidas = ROW_COUNT;

  IF v_removidas = 0 THEN
    RAISE EXCEPTION 'Parcela % não encontrada', p_parcela_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'parcelas_removidas', v_removidas
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ══════════════════════════════════════════════════════════
-- fn_excluir_grupo_parcelas: remove da parcela atual para frente
-- preserva parcelas anteriores do mesmo grupo
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_excluir_grupo_parcelas(
  p_parcela_id INT
)
RETURNS JSONB AS $$
DECLARE
  v_parcela    parcelas%ROWTYPE;
  v_removidas  INT := 0;
BEGIN
  SELECT * INTO v_parcela FROM parcelas WHERE id = p_parcela_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parcela % não encontrada', p_parcela_id;
  END IF;

  IF v_parcela.grupo_id IS NULL THEN
    RAISE EXCEPTION 'Parcela % não pertence a um grupo recorrente', p_parcela_id;
  END IF;

  WITH RECURSIVE base AS (
    SELECT id
    FROM parcelas
    WHERE grupo_id = v_parcela.grupo_id
      AND (
        COALESCE(num, 0) > COALESCE(v_parcela.num, 0)
        OR (
          COALESCE(num, 0) = COALESCE(v_parcela.num, 0)
          AND COALESCE(vencimento, DATE '9999-12-31') >= COALESCE(v_parcela.vencimento, DATE '9999-12-31')
        )
      )
  ), alvo AS (
    SELECT id FROM base
    UNION ALL
    SELECT p.id FROM parcelas p JOIN alvo a ON p.parcial_origem_id = a.id
  )
  DELETE FROM parcelas WHERE id IN (SELECT id FROM alvo);

  GET DIAGNOSTICS v_removidas = ROW_COUNT;

  IF v_removidas = 0 THEN
    RAISE EXCEPTION 'Nenhuma parcela do grupo foi removida a partir da parcela %', p_parcela_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'parcela_base_id', p_parcela_id,
    'grupo_id', v_parcela.grupo_id,
    'parcelas_removidas', v_removidas
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ══════════════════════════════════════════════════════════
-- fn_criar_lancamentos_manuais: inserção em lote de lançamentos
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_criar_lancamentos_manuais(
  p_lancamentos JSONB
)
RETURNS JSONB AS $$
DECLARE
  v_criadas INT := 0;
BEGIN
  IF p_lancamentos IS NULL OR jsonb_typeof(p_lancamentos) <> 'array' OR jsonb_array_length(p_lancamentos) = 0 THEN
    RAISE EXCEPTION 'Informe ao menos um lançamento para criar';
  END IF;

  INSERT INTO parcelas (
    contrato_id, cliente_id, referencia_nome, tipo_movimento,
    empresa, empresa_nomes, centro_custo_id, plano_conta_id,
    categoria, num, total, vencimento, valor, valor_pago,
    data_pagamento, status, forma_pgto, observacoes,
    is_entrada, grupo_id
  )
  SELECT
    item.contrato_id,
    item.cliente_id,
    item.referencia_nome,
    item.tipo_movimento::tipo_movimento,
    item.empresa,
    item.empresa_nomes,
    item.centro_custo_id,
    item.plano_conta_id,
    item.categoria,
    COALESCE(item.num, 1),
    COALESCE(item.total, 1),
    item.vencimento,
    item.valor,
    item.valor_pago,
    item.data_pagamento,
    COALESCE(item.status, 'pendente')::status_parcela,
    NULLIF(BTRIM(COALESCE(item.forma_pgto, '')), '')::forma_pagamento,
    item.observacoes,
    COALESCE(item.is_entrada, FALSE),
    item.grupo_id
  FROM jsonb_to_recordset(p_lancamentos) AS item(
    contrato_id INT,
    cliente_id INT,
    referencia_nome TEXT,
    tipo_movimento TEXT,
    empresa TEXT,
    empresa_nomes JSONB,
    centro_custo_id INT,
    plano_conta_id INT,
    categoria TEXT,
    num SMALLINT,
    total SMALLINT,
    vencimento DATE,
    valor DECIMAL(12,2),
    valor_pago DECIMAL(12,2),
    data_pagamento DATE,
    status TEXT,
    forma_pgto TEXT,
    observacoes TEXT,
    is_entrada BOOLEAN,
    grupo_id BIGINT
  );

  GET DIAGNOSTICS v_criadas = ROW_COUNT;

  RETURN jsonb_build_object(
    'ok', true,
    'parcelas_criadas', v_criadas
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ══════════════════════════════════════════════════════════
-- fn_gerar_parcelas_contrato: gera parcelas de recebimento
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_gerar_parcelas_contrato(
  p_contrato_id INT
)
RETURNS JSONB AS $$
DECLARE
  v_ct         contratos%ROWTYPE;
  v_valor_parc DECIMAL(12,2);
  v_valores    DECIMAL(12,2)[];
  v_empresa    TEXT;
  i            INT;
  v_criadas    INT := 0;
BEGIN
  SELECT * INTO v_ct FROM contratos WHERE id = p_contrato_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contrato % não encontrado', p_contrato_id;
  END IF;

  -- Remover parcelas existentes deste contrato (idempotente)
  DELETE FROM parcelas WHERE contrato_id = p_contrato_id;

  -- Nome da primeira empresa do cliente
  SELECT e.nome INTO v_empresa
  FROM empresas e WHERE e.cliente_id = v_ct.cliente_id
  ORDER BY e.ordem, e.id LIMIT 1;

  -- Parcela de entrada
  IF v_ct.entrada > 0 THEN
    INSERT INTO parcelas (contrato_id, cliente_id, tipo_movimento, empresa, num, total, vencimento, valor, status, is_entrada, data_pagamento)
    VALUES (p_contrato_id, v_ct.cliente_id, 'recebimento', v_empresa, 0, v_ct.parcelas_qtd, v_ct.inicio,
            v_ct.entrada, CASE WHEN v_ct.entrada_data_pagamento IS NOT NULL THEN 'pago' ELSE 'pendente' END,
            TRUE, v_ct.entrada_data_pagamento);
    v_criadas := v_criadas + 1;
  END IF;

  -- Distribuir valor restante
  v_valores := fn_split_amount_evenly(v_ct.valor - v_ct.entrada, v_ct.parcelas_qtd);

  FOR i IN 1..v_ct.parcelas_qtd LOOP
    INSERT INTO parcelas (contrato_id, cliente_id, tipo_movimento, empresa, num, total, vencimento, valor, status)
    VALUES (
      p_contrato_id, v_ct.cliente_id, 'recebimento', v_empresa,
      i, v_ct.parcelas_qtd,
      v_ct.inicio + (i * INTERVAL '1 month'),
      v_valores[i], 'pendente'
    );
    v_criadas := v_criadas + 1;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'parcelas_criadas', v_criadas);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ══════════════════════════════════════════════════════════
-- fn_salvar_contrato: persiste contrato + divisões de forma atômica
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_salvar_contrato(
  p_contrato_id INT DEFAULT NULL,
  p_cliente_id INT DEFAULT NULL,
  p_categoria TEXT DEFAULT NULL,
  p_descricao TEXT DEFAULT NULL,
  p_valor DECIMAL(12,2) DEFAULT NULL,
  p_entrada DECIMAL(12,2) DEFAULT 0,
  p_parcelas_qtd SMALLINT DEFAULT NULL,
  p_inicio DATE DEFAULT NULL,
  p_fim DATE DEFAULT NULL,
  p_duracao_meses SMALLINT DEFAULT NULL,
  p_link_contrato TEXT DEFAULT NULL,
  p_pdf_nome TEXT DEFAULT NULL,
  p_pdf_tipo TEXT DEFAULT NULL,
  p_pdf_tamanho INT DEFAULT NULL,
  p_entrada_data_pagamento DATE DEFAULT NULL,
  p_esp_divs JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB AS $$
DECLARE
  v_contrato_id INT;
  v_criado BOOLEAN := FALSE;
  v_item JSONB;
  v_empresa JSONB;
  v_contrato_especialista_id INT;
  v_especialista_id INT;
  v_valor_especialista DECIMAL(12,2);
  v_total_divisoes DECIMAL(12,2) := 0;
BEGIN
  IF p_cliente_id IS NULL THEN
    RAISE EXCEPTION 'Cliente é obrigatório';
  END IF;

  IF p_valor IS NULL OR p_valor <= 0 THEN
    RAISE EXCEPTION 'Valor do contrato deve ser maior que zero';
  END IF;

  IF p_entrada IS NULL OR p_entrada < 0 THEN
    RAISE EXCEPTION 'Entrada não pode ser negativa';
  END IF;

  IF p_entrada > p_valor THEN
    RAISE EXCEPTION 'Entrada não pode ser maior que o valor total do contrato';
  END IF;

  IF p_parcelas_qtd IS NULL OR p_parcelas_qtd < 1 THEN
    RAISE EXCEPTION 'Quantidade de parcelas deve ser maior que zero';
  END IF;

  IF p_inicio IS NULL OR p_fim IS NULL THEN
    RAISE EXCEPTION 'Datas de início e fim são obrigatórias';
  END IF;

  IF p_fim < p_inicio THEN
    RAISE EXCEPTION 'Data de encerramento não pode ser anterior ao início';
  END IF;

  IF p_esp_divs IS NULL THEN
    p_esp_divs := '[]'::jsonb;
  END IF;

  IF jsonb_typeof(p_esp_divs) <> 'array' THEN
    RAISE EXCEPTION 'Divisão de especialistas inválida';
  END IF;

  SELECT COALESCE(ROUND(SUM(COALESCE((empresa->>'valor')::DECIMAL, 0)), 2), 0)
    INTO v_total_divisoes
  FROM jsonb_array_elements(p_esp_divs) item
  LEFT JOIN LATERAL jsonb_array_elements(COALESCE(item->'empresas', '[]'::jsonb)) empresa ON TRUE;

  IF jsonb_array_length(p_esp_divs) > 0 AND ABS(COALESCE(v_total_divisoes, 0) - p_valor) > 0.009 THEN
    RAISE EXCEPTION 'A soma da divisão entre especialistas e empresas deve ser igual ao valor do contrato';
  END IF;

  IF p_contrato_id IS NULL THEN
    INSERT INTO contratos (
      cliente_id, categoria, descricao, valor, entrada, parcelas_qtd,
      inicio, fim, duracao_meses, link_contrato, pdf_nome, pdf_tipo,
      pdf_tamanho, entrada_data_pagamento
    ) VALUES (
      p_cliente_id, p_categoria, p_descricao, p_valor, p_entrada, p_parcelas_qtd,
      p_inicio, p_fim, p_duracao_meses, p_link_contrato, p_pdf_nome, p_pdf_tipo,
      p_pdf_tamanho, p_entrada_data_pagamento
    )
    RETURNING id INTO v_contrato_id;

    v_criado := TRUE;
  ELSE
    UPDATE contratos SET
      cliente_id = p_cliente_id,
      categoria = p_categoria,
      descricao = p_descricao,
      valor = p_valor,
      entrada = p_entrada,
      parcelas_qtd = p_parcelas_qtd,
      inicio = p_inicio,
      fim = p_fim,
      duracao_meses = p_duracao_meses,
      link_contrato = p_link_contrato,
      pdf_nome = p_pdf_nome,
      pdf_tipo = p_pdf_tipo,
      pdf_tamanho = p_pdf_tamanho,
      entrada_data_pagamento = p_entrada_data_pagamento,
      updated_at = NOW()
    WHERE id = p_contrato_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Contrato % não encontrado', p_contrato_id;
    END IF;

    v_contrato_id := p_contrato_id;
  END IF;

  DELETE FROM contrato_especialistas WHERE contrato_id = v_contrato_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_esp_divs)
  LOOP
    v_especialista_id := NULLIF(BTRIM(v_item->>'esp_id'), '')::INT;

    IF v_especialista_id IS NULL THEN
      CONTINUE;
    END IF;

    SELECT COALESCE(ROUND(SUM(COALESCE((empresa->>'valor')::DECIMAL, 0)), 2), 0)
      INTO v_valor_especialista
    FROM jsonb_array_elements(COALESCE(v_item->'empresas', '[]'::jsonb)) empresa;

    INSERT INTO contrato_especialistas (contrato_id, especialista_id, valor)
    VALUES (v_contrato_id, v_especialista_id, COALESCE(v_valor_especialista, 0))
    RETURNING id INTO v_contrato_especialista_id;

    FOR v_empresa IN SELECT * FROM jsonb_array_elements(COALESCE(v_item->'empresas', '[]'::jsonb))
    LOOP
      INSERT INTO contrato_divisoes (
        contrato_especialista_id,
        empresa_nome,
        tipo_id,
        papel,
        valor
      ) VALUES (
        v_contrato_especialista_id,
        NULLIF(BTRIM(v_empresa->>'nome'), ''),
        NULLIF(BTRIM(v_empresa->>'tipo_id'), '')::INT,
        COALESCE(NULLIF(BTRIM(v_empresa->>'papel'), ''), 'Especialista')::papel_especialista,
        COALESCE((v_empresa->>'valor')::DECIMAL, 0)
      );
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'contrato_id', v_contrato_id,
    'criado', v_criado,
    'divisoes_sincronizadas', jsonb_array_length(p_esp_divs)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ══════════════════════════════════════════════════════════
-- fn_replicar_tarefa: cria cópias com datas calculadas
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_replicar_tarefa(
  p_tarefa_id    INT,
  p_modo         TEXT,       -- 'diario','semanal','quinzenal','mensal','bimestral','trimestral','semestral','anual'
  p_quantidade   INT,
  p_data_inicio  DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB AS $$
DECLARE
  v_tarefa   tarefas%ROWTYPE;
  v_intervalo INTERVAL;
  v_criadas  INT := 0;
  i          INT;
  v_data     DATE;
BEGIN
  IF p_quantidade < 1 OR p_quantidade > 240 THEN
    RAISE EXCEPTION 'Quantidade deve ser entre 1 e 240';
  END IF;

  SELECT * INTO v_tarefa FROM tarefas WHERE id = p_tarefa_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tarefa % não encontrada', p_tarefa_id;
  END IF;

    CASE p_modo
      WHEN 'diario' THEN
        v_intervalo := INTERVAL '1 day';
      WHEN 'semanal' THEN
        v_intervalo := INTERVAL '1 week';
      WHEN 'quinzenal' THEN
        v_intervalo := INTERVAL '15 days';
      WHEN 'mensal' THEN
        v_intervalo := INTERVAL '1 month';
      WHEN 'bimestral' THEN
        v_intervalo := INTERVAL '2 months';
      WHEN 'trimestral' THEN
        v_intervalo := INTERVAL '3 months';
      WHEN 'semestral' THEN
        v_intervalo := INTERVAL '6 months';
      WHEN 'anual' THEN
        v_intervalo := INTERVAL '1 year';
      ELSE
        RAISE EXCEPTION 'Modo de recorrência inválido: %', p_modo;
    END CASE;

  FOR i IN 1..p_quantidade LOOP
    v_data := p_data_inicio + (v_intervalo * i);

    INSERT INTO tarefas (titulo, descricao, cliente_id, responsavel_id, prioridade, status, previsao_conclusao)
    VALUES (v_tarefa.titulo, v_tarefa.descricao, v_tarefa.cliente_id, v_tarefa.responsavel_id,
            v_tarefa.prioridade, 'pendente', v_data);

    v_criadas := v_criadas + 1;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'tarefas_criadas', v_criadas);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ══════════════════════════════════════════════════════════
-- fn_deletar_cliente: cascata atômica
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_deletar_cliente(
  p_cliente_id INT
)
RETURNS JSONB AS $$
DECLARE
  v_contratos_del INT;
  v_parcelas_del  INT;
  v_parcelas_avulsas_del INT;
  v_tarefas_del   INT;
BEGIN
  -- Parcelas de contratos deste cliente
  DELETE FROM parcelas WHERE contrato_id IN (
    SELECT id FROM contratos WHERE cliente_id = p_cliente_id
  );
  GET DIAGNOSTICS v_parcelas_del = ROW_COUNT;

  -- Parcelas avulsas do cliente
  DELETE FROM parcelas WHERE cliente_id = p_cliente_id;
  GET DIAGNOSTICS v_parcelas_avulsas_del = ROW_COUNT;
  v_parcelas_del := v_parcelas_del + v_parcelas_avulsas_del;

  -- Tarefas
  DELETE FROM tarefas WHERE cliente_id = p_cliente_id;
  GET DIAGNOSTICS v_tarefas_del = ROW_COUNT;

  -- Contratos (cascata remove contrato_especialistas e contrato_divisoes)
  DELETE FROM contratos WHERE cliente_id = p_cliente_id;
  GET DIAGNOSTICS v_contratos_del = ROW_COUNT;

  -- Cliente (cascata remove empresas e sócios)
  DELETE FROM clientes WHERE id = p_cliente_id;

  RETURN jsonb_build_object(
    'ok', true,
    'contratos_removidos', v_contratos_del,
    'parcelas_removidas', v_parcelas_del,
    'tarefas_removidas', v_tarefas_del
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ══════════════════════════════════════════════════════════
-- fn_dashboard_resumo: métricas agregadas
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_dashboard_resumo(
  p_de  DATE DEFAULT date_trunc('month', CURRENT_DATE)::date,
  p_ate DATE DEFAULT (date_trunc('month', CURRENT_DATE) + INTERVAL '1 month' - INTERVAL '1 day')::date
)
RETURNS JSONB AS $$
DECLARE
  v_fin    JSONB;
  v_ct     JSONB;
  v_tf     JSONB;
  v_aniv   JSONB;
BEGIN
  -- Financeiro
  SELECT jsonb_build_object(
    'faturamento',        COALESCE(SUM(valor) FILTER (WHERE tipo_movimento = 'recebimento'), 0),
    'recebido',           COALESCE(SUM(valor_pago) FILTER (WHERE tipo_movimento = 'recebimento' AND status IN ('pago','pago_parcial')), 0),
    'em_atraso',          COALESCE(SUM(valor) FILTER (WHERE tipo_movimento = 'recebimento' AND status = 'pendente' AND vencimento < CURRENT_DATE), 0),
    'pendente',           COALESCE(SUM(valor) FILTER (WHERE tipo_movimento = 'recebimento' AND status = 'pendente' AND vencimento >= CURRENT_DATE), 0),
    'total_parcelas',     COUNT(*) FILTER (WHERE tipo_movimento = 'recebimento'),
    'parcelas_pagas',     COUNT(*) FILTER (WHERE tipo_movimento = 'recebimento' AND status IN ('pago','pago_parcial')),
    'parcelas_atrasadas', COUNT(*) FILTER (WHERE tipo_movimento = 'recebimento' AND status = 'pendente' AND vencimento < CURRENT_DATE),
    'parcelas_pendentes', COUNT(*) FILTER (WHERE tipo_movimento = 'recebimento' AND status = 'pendente' AND vencimento >= CURRENT_DATE),
    'despesas_pagas',     COALESCE(SUM(valor_pago) FILTER (WHERE tipo_movimento = 'pagamento' AND status IN ('pago','pago_parcial')), 0),
    'despesas_pendentes', COALESCE(SUM(valor) FILTER (WHERE tipo_movimento = 'pagamento' AND status = 'pendente'), 0)
  ) INTO v_fin
  FROM parcelas
  WHERE vencimento BETWEEN p_de AND p_ate;

  -- Contratos
  SELECT jsonb_build_object(
    'ativos',        COUNT(*) FILTER (WHERE fim >= CURRENT_DATE AND inicio <= CURRENT_DATE),
    'expirando',     COUNT(*) FILTER (WHERE fim BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '10 days'),
    'encerrados',    COUNT(*) FILTER (WHERE fim < CURRENT_DATE),
    'valor_carteira', COALESCE(SUM(valor) FILTER (WHERE fim >= CURRENT_DATE), 0),
    'ticket_medio',  CASE WHEN COUNT(*) FILTER (WHERE fim >= CURRENT_DATE) > 0
                     THEN ROUND(SUM(valor) FILTER (WHERE fim >= CURRENT_DATE) / COUNT(*) FILTER (WHERE fim >= CURRENT_DATE), 2)
                     ELSE 0 END
  ) INTO v_ct
  FROM contratos;

  -- Tarefas
  SELECT jsonb_build_object(
    'total',           COUNT(*),
    'pendentes',       COUNT(*) FILTER (WHERE status IN ('pendente','pendente_cliente','pendente_responsavel')),
    'em_andamento',    COUNT(*) FILTER (WHERE status = 'em_andamento'),
    'atrasadas',       COUNT(*) FILTER (WHERE status != 'concluida' AND previsao_conclusao < CURRENT_DATE),
    'concluidas_hoje', COUNT(*) FILTER (WHERE status = 'concluida' AND data_conclusao = CURRENT_DATE)
  ) INTO v_tf
  FROM tarefas;

  -- Aniversariantes do mês
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id, 'nome', nome,
    'data', TO_CHAR(aniversario, 'DD/MM')
  )), '[]'::jsonb) INTO v_aniv
  FROM clientes
  WHERE EXTRACT(MONTH FROM aniversario) = EXTRACT(MONTH FROM CURRENT_DATE)
    AND aniversario IS NOT NULL;

  RETURN jsonb_build_object(
    'financeiro', v_fin,
    'contratos', v_ct,
    'tarefas', v_tf,
    'aniversariantes', jsonb_build_object(
      'mes', v_aniv,
      'hoje', (
        SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'nome', nome)), '[]'::jsonb)
        FROM clientes
        WHERE EXTRACT(MONTH FROM aniversario) = EXTRACT(MONTH FROM CURRENT_DATE)
          AND EXTRACT(DAY FROM aniversario) = EXTRACT(DAY FROM CURRENT_DATE)
          AND aniversario IS NOT NULL
      )
    )
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;


-- ══════════════════════════════════════════════════════════
-- fn_log_acessos_resumo: log agrupado por data e usuário
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_log_acessos_resumo(
  p_de DATE DEFAULT CURRENT_DATE,
  p_ate DATE DEFAULT CURRENT_DATE,
  p_user_id INT DEFAULT NULL,
  p_especialista_id INT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_total INT := 0;
  v_datas JSONB := '[]'::jsonb;
BEGIN
  IF auth_perfil() <> 'admin' THEN
    RAISE EXCEPTION 'Somente administradores podem consultar o log de acessos';
  END IF;

  WITH filtrado AS (
    SELECT
      al.id,
      al.user_id,
      COALESCE(u.nome, al.nome_usuario, 'Usuário não identificado') AS nome_usuario,
      COALESCE(u.perfil, al.perfil, '—') AS perfil,
      COALESCE(al.especialista_id, u.especialista_id) AS especialista_id,
      COALESCE(e.nome, '—') AS especialista_nome,
      al.acessado_em,
      timezone('America/Sao_Paulo', al.acessado_em)::date AS data_ref,
      to_char(timezone('America/Sao_Paulo', al.acessado_em), 'HH24:MI') AS hora
    FROM access_log al
    LEFT JOIN usuarios u ON u.id = al.user_id
    LEFT JOIN especialistas e ON e.id = COALESCE(al.especialista_id, u.especialista_id)
    WHERE timezone('America/Sao_Paulo', al.acessado_em)::date BETWEEN p_de AND p_ate
      AND (p_user_id IS NULL OR al.user_id = p_user_id)
      AND (p_especialista_id IS NULL OR COALESCE(al.especialista_id, u.especialista_id) = p_especialista_id)
  ), por_usuario AS (
    SELECT
      data_ref,
      user_id,
      nome_usuario,
      perfil,
      especialista_id,
      especialista_nome,
      COUNT(*) AS acessos_count,
      MAX(acessado_em) AS ultimo_acesso,
      jsonb_agg(
        jsonb_build_object(
          'id', id,
          'acessado_em', acessado_em,
          'hora', hora
        )
        ORDER BY acessado_em DESC
      ) AS acessos
    FROM filtrado
    GROUP BY data_ref, user_id, nome_usuario, perfil, especialista_id, especialista_nome
  ), por_data AS (
    SELECT
      data_ref,
      SUM(acessos_count)::INT AS total_dia,
      jsonb_agg(
        jsonb_build_object(
          'user_id', user_id,
          'nome_usuario', nome_usuario,
          'perfil', perfil,
          'especialista_id', especialista_id,
          'especialista_nome', especialista_nome,
          'acessos_count', acessos_count,
          'acessos', acessos
        )
        ORDER BY ultimo_acesso DESC, nome_usuario ASC
      ) AS usuarios
    FROM por_usuario
    GROUP BY data_ref
  )
  SELECT
    COALESCE((SELECT COUNT(*) FROM filtrado), 0),
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'data', data_ref,
          'total_dia', total_dia,
          'usuarios', usuarios
        )
        ORDER BY data_ref DESC
      )
      FROM por_data
    ), '[]'::jsonb)
  INTO v_total, v_datas;

  RETURN jsonb_build_object(
    'total', v_total,
    'datas', v_datas
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;


-- ══════════════════════════════════════════════════════════
-- fn_especialistas_carteira_resumo: cards de carteira
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_especialistas_carteira_resumo()
RETURNS JSONB AS $$
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', e.id,
      'nome', e.nome,
      'cor', e.cor,
      'cargo', e.cargo,
      'total_clientes', COALESCE((
        SELECT COUNT(*)
        FROM (
          SELECT emp.cliente_id
          FROM empresas emp
          WHERE emp.esp_id = e.id OR emp.aux_id = e.id
          UNION
          SELECT ct.cliente_id
          FROM contrato_especialistas ce
          JOIN contratos ct ON ct.id = ce.contrato_id
          WHERE ce.especialista_id = e.id
        ) clientes_visiveis
      ), 0),
      'total_empresas', COALESCE((
        SELECT COUNT(*)
        FROM (
          SELECT DISTINCT CONCAT(emp.cliente_id, ':', emp.nome) AS empresa_key
          FROM empresas emp
          WHERE emp.esp_id = e.id OR emp.aux_id = e.id
          UNION
          SELECT DISTINCT CONCAT(ct.cliente_id, ':', cd.empresa_nome) AS empresa_key
          FROM contrato_especialistas ce
          JOIN contratos ct ON ct.id = ce.contrato_id
          JOIN contrato_divisoes cd ON cd.contrato_especialista_id = ce.id
          WHERE ce.especialista_id = e.id
        ) empresas_visiveis
      ), 0),
      'total_contratos', COALESCE((
        SELECT COUNT(*)
        FROM contrato_especialistas ce
        WHERE ce.especialista_id = e.id
      ), 0),
      'valor_carteira', COALESCE((
        SELECT SUM(ce.valor)
        FROM contrato_especialistas ce
        WHERE ce.especialista_id = e.id
      ), 0),
      'preview_empresas', COALESCE((
        WITH empresas_preview AS (
          SELECT
            empresa_nome,
            SUM(valor_empresa) AS valor_empresa
          FROM (
            SELECT emp.nome AS empresa_nome, 0::numeric AS valor_empresa
            FROM empresas emp
            WHERE emp.esp_id = e.id OR emp.aux_id = e.id
            UNION ALL
            SELECT cd.empresa_nome, cd.valor
            FROM contrato_especialistas ce
            JOIN contrato_divisoes cd ON cd.contrato_especialista_id = ce.id
            WHERE ce.especialista_id = e.id
          ) base
          GROUP BY empresa_nome
          ORDER BY valor_empresa DESC, empresa_nome ASC
          LIMIT 3
        )
        SELECT jsonb_agg(
          jsonb_build_object(
            'nome', empresa_nome,
            'valor_empresa', valor_empresa
          )
          ORDER BY valor_empresa DESC, empresa_nome ASC
        )
        FROM empresas_preview
      ), '[]'::jsonb)
    )
    ORDER BY e.nome ASC
  ), '[]'::jsonb)
  FROM especialistas e;
$$ LANGUAGE sql STABLE SECURITY INVOKER;


-- ══════════════════════════════════════════════════════════
-- fn_especialista_carteira: detalhe da carteira por especialista
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION fn_especialista_carteira(
  p_especialista_id INT
)
RETURNS JSONB AS $$
  WITH empresas_base AS (
    SELECT
      emp.cliente_id,
      emp.nome AS empresa_nome,
      CASE
        WHEN emp.esp_id = p_especialista_id THEN 'Especialista'
        WHEN emp.aux_id = p_especialista_id THEN 'Auxiliar'
        ELSE 'Especialista'
      END AS papel,
      emp.tipo_id,
      0::numeric AS valor_empresa
    FROM empresas emp
    WHERE emp.esp_id = p_especialista_id OR emp.aux_id = p_especialista_id

    UNION ALL

    SELECT
      ct.cliente_id,
      cd.empresa_nome,
      COALESCE(cd.papel::text, 'Especialista') AS papel,
      cd.tipo_id,
      cd.valor AS valor_empresa
    FROM contrato_especialistas ce
    JOIN contratos ct ON ct.id = ce.contrato_id
    JOIN contrato_divisoes cd ON cd.contrato_especialista_id = ce.id
    WHERE ce.especialista_id = p_especialista_id
  ), empresas_agregadas AS (
    SELECT
      cliente_id,
      empresa_nome,
      papel,
      tipo_id,
      SUM(valor_empresa) AS valor_empresa
    FROM empresas_base
    GROUP BY cliente_id, empresa_nome, papel, tipo_id
  ), contratos_base AS (
    SELECT
      ct.id AS contrato_id,
      ct.cliente_id,
      ct.categoria,
      ct.inicio,
      ct.fim,
      ce.valor
    FROM contrato_especialistas ce
    JOIN contratos ct ON ct.id = ce.contrato_id
    WHERE ce.especialista_id = p_especialista_id
  ), clientes_base AS (
    SELECT DISTINCT
      c.id AS cliente_id,
      c.nome AS cliente_nome,
      c.fase AS cliente_fase
    FROM clientes c
    WHERE c.id IN (
      SELECT cliente_id FROM empresas_agregadas
      UNION
      SELECT cliente_id FROM contratos_base
    )
  )
  SELECT COALESCE(
    jsonb_build_object(
      'especialista_id', e.id,
      'nome', e.nome,
      'cor', e.cor,
      'cargo', e.cargo,
      'total_clientes', COALESCE((SELECT COUNT(*) FROM clientes_base), 0),
      'total_empresas', COALESCE((SELECT COUNT(*) FROM empresas_agregadas), 0),
      'total_contratos', COALESCE((SELECT COUNT(*) FROM contratos_base), 0),
      'valor_carteira', COALESCE((SELECT SUM(valor) FROM contratos_base), 0),
      'clientes', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'cliente_id', cb.cliente_id,
            'cliente_nome', cb.cliente_nome,
            'cliente_fase', cb.cliente_fase,
            'empresas', COALESCE((
              SELECT jsonb_agg(
                jsonb_build_object(
                  'nome', ea.empresa_nome,
                  'papel', ea.papel,
                  'tipo_id', ea.tipo_id,
                  'valor_empresa', ea.valor_empresa
                )
                ORDER BY ea.empresa_nome ASC, ea.papel ASC
              )
              FROM empresas_agregadas ea
              WHERE ea.cliente_id = cb.cliente_id
            ), '[]'::jsonb),
            'contratos', COALESCE((
              SELECT jsonb_agg(
                jsonb_build_object(
                  'contrato_id', ct.contrato_id,
                  'categoria', ct.categoria,
                  'inicio', ct.inicio,
                  'fim', ct.fim,
                  'valor', ct.valor
                )
                ORDER BY ct.fim DESC, ct.contrato_id DESC
              )
              FROM contratos_base ct
              WHERE ct.cliente_id = cb.cliente_id
            ), '[]'::jsonb)
          )
          ORDER BY cb.cliente_nome ASC
        )
        FROM clientes_base cb
      ), '[]'::jsonb)
    ),
    '{}'::jsonb
  )
  FROM especialistas e
  WHERE e.id = p_especialista_id;
$$ LANGUAGE sql STABLE SECURITY INVOKER;
