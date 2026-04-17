-- ============================================================
-- Migration 014: RPC para resumo do log de acessos
-- ============================================================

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