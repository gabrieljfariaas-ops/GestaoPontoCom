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