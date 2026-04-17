-- ============================================================
-- Migration 015: RPCs de carteira de especialistas
-- ============================================================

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