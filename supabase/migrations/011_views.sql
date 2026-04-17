-- ============================================================
-- Migration 011: Views
-- ============================================================

-- ══════════════════════════════════════════════════════════
-- View: parcelas com status atrasado calculado em tempo real
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE VIEW vw_parcelas_com_status AS
SELECT
  p.*,
  CASE
    WHEN p.status = 'pago' THEN 'pago'
    WHEN p.status = 'pago_parcial' THEN 'pago_parcial'
    WHEN p.vencimento < CURRENT_DATE AND p.status = 'pendente' THEN 'atrasado'
    ELSE p.status::text
  END AS status_calculado,
  c.nome AS cliente_nome,
  e.nome AS especialista_nome
FROM parcelas p
LEFT JOIN clientes c ON c.id = p.cliente_id
LEFT JOIN contratos ct ON ct.id = p.contrato_id
LEFT JOIN contrato_especialistas ce ON ce.contrato_id = ct.id
LEFT JOIN especialistas e ON e.id = ce.especialista_id;

-- ══════════════════════════════════════════════════════════
-- View: contratos com status calculado
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE VIEW vw_contratos_status AS
SELECT
  ct.*,
  c.nome AS cliente_nome,
  CASE
    WHEN ct.fim < CURRENT_DATE THEN 'encerrado'
    WHEN ct.fim <= CURRENT_DATE + INTERVAL '10 days' THEN 'expirando'
    ELSE 'ativo'
  END AS status_calculado,
  (ct.fim - CURRENT_DATE) AS dias_restantes
FROM contratos ct
LEFT JOIN clientes c ON c.id = ct.cliente_id;

-- ══════════════════════════════════════════════════════════
-- View: tarefas com dados expandidos
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE VIEW vw_tarefas_expandidas AS
SELECT
  t.*,
  c.nome AS cliente_nome,
  e.nome AS responsavel_nome,
  e.cor AS responsavel_cor,
  CASE
    WHEN t.status = 'concluida' THEN FALSE
    WHEN t.previsao_conclusao IS NOT NULL AND t.previsao_conclusao < CURRENT_DATE THEN TRUE
    ELSE FALSE
  END AS atrasada,
  (SELECT COUNT(*) FROM tarefa_comentarios tc WHERE tc.tarefa_id = t.id) AS total_comentarios
FROM tarefas t
LEFT JOIN clientes c ON c.id = t.cliente_id
LEFT JOIN especialistas e ON e.id = t.responsavel_id;

-- ══════════════════════════════════════════════════════════
-- View: resumo de especialistas (carteira)
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE VIEW vw_especialistas_carteira AS
SELECT
  e.id,
  e.nome,
  e.cor,
  e.cargo,
  (SELECT COUNT(DISTINCT emp.cliente_id) FROM empresas emp WHERE emp.esp_id = e.id OR emp.aux_id = e.id) AS total_clientes,
  (SELECT COUNT(*) FROM empresas emp WHERE emp.esp_id = e.id OR emp.aux_id = e.id) AS total_empresas,
  (SELECT COUNT(*) FROM contrato_especialistas ce
   JOIN contratos ct ON ct.id = ce.contrato_id
   WHERE ce.especialista_id = e.id AND ct.fim >= CURRENT_DATE) AS contratos_ativos,
  (SELECT COALESCE(SUM(ce.valor), 0) FROM contrato_especialistas ce
   JOIN contratos ct ON ct.id = ce.contrato_id
   WHERE ce.especialista_id = e.id AND ct.fim >= CURRENT_DATE) AS valor_carteira,
  (SELECT COUNT(*) FROM tarefas t
   WHERE t.responsavel_id = e.id AND t.status != 'concluida') AS tarefas_pendentes
FROM especialistas e
WHERE e.ativo = TRUE;
