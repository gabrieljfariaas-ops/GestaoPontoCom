-- ============================================================
-- Migration 012: Seed de desenvolvimento
-- Dados iniciais para ambiente dev/staging
-- ============================================================
-- NOTA: Executar DEPOIS de criar os usuários no Supabase Auth.
-- Os auth_id abaixo são placeholders — substitua pelos UUIDs
-- reais gerados pelo Supabase Auth ao criar os usuários.

-- ── Especialistas ──────────────────────────────────────────
INSERT INTO especialistas (id, nome, cargo, email, telefone, cor) VALUES
  (1, 'Carlos Silva',   'Especialista Sênior', 'carlos@empresa.com',  '(11) 9 9999-1111', '#0d72b9'),
  (2, 'Mariana Costa',  'Consultora',          'mariana@empresa.com', '(11) 9 9999-2222', '#16a34a'),
  (3, 'Rafael Souza',   'Analista',            'rafael@empresa.com',  '(11) 9 9999-3333', '#d97706');

SELECT setval('especialistas_id_seq', 3);

-- ── Usuários (placeholder auth_ids) ────────────────────────
-- Ao rodar no Supabase real, primeiro crie os users via Auth:
--   supabase.auth.admin.createUser({ email: 'admin@empresa.com', password: '...' })
-- E substitua os UUIDs abaixo.

-- INSERT INTO usuarios (id, auth_id, nome, email, perfil, cor, first_login, perms) VALUES
--   (1, '00000000-0000-0000-0000-000000000001', 'Administrador', 'admin@empresa.com', 'admin',  '#0d72b9', false,
--    '["dashboard","clientes","contratos","financeiro","tarefas","servicos","centroscusto","planosconta","especialistas","usuarios","log"]'::jsonb),
--   (2, '00000000-0000-0000-0000-000000000002', 'Ana Gestora',   'gestora@empresa.com', 'gestor', '#7c3aed', false,
--    '["dashboard","clientes","contratos","financeiro","tarefas","servicos","centroscusto","planosconta","especialistas"]'::jsonb);

-- ── Tipos de Produto ───────────────────────────────────────
INSERT INTO tipos_produto (id, nome) VALUES
  (1, 'Consultoria Financeira'),
  (2, 'Planejamento Tributário'),
  (3, 'Gestão Patrimonial'),
  (4, 'Assessoria Contábil');

SELECT setval('tipos_produto_id_seq', 4);

-- ── Centros de Custo ───────────────────────────────────────
INSERT INTO centros_custo (id, nome) VALUES
  (1, 'Operacional'),
  (2, 'Administrativo'),
  (3, 'Comercial');

SELECT setval('centros_custo_id_seq', 3);

-- ── Planos de Conta ────────────────────────────────────────
INSERT INTO planos_conta (id, centro_custo_id, nome) VALUES
  (1, 1, 'Aluguel'),
  (2, 1, 'Internet'),
  (3, 2, 'Material de Escritório'),
  (4, 3, 'Marketing Digital');

SELECT setval('planos_conta_id_seq', 4);

-- ── Clientes ───────────────────────────────────────────────
INSERT INTO clientes (id, nome, telefone, email, aniversario, status, fase, observacoes) VALUES
  (1, 'João Pereira',    '(71) 9 8888-0001', 'joao@email.com',  '1985-04-15', 'ativo',     2, 'Cliente desde 2022.'),
  (2, 'Maria Santos',    '(71) 9 8888-0002', 'maria@email.com', '1990-04-20', 'ativo',     3, ''),
  (3, 'Pedro Alves',     '(71) 9 8888-0003', 'pedro@email.com', '1985-03-10', 'ativo',     4, ''),
  (4, 'Fernanda Lima',   '(71) 9 8888-0004', 'fern@email.com',  '1990-07-22', 'prospecto', 1, 'Aguardando proposta.'),
  (5, 'Roberto Nunes',   '(71) 9 8888-0005', 'rob@email.com',   '1978-11-05', 'ativo',     5, ''),
  (6, 'Grupo Atlas',     '(71) 9 8888-0006', 'atlas@email.com', '1988-09-18', 'ativo',     3, 'Cliente demo para recebimentos rateados por empresa.');

SELECT setval('clientes_id_seq', 6);

-- ── Empresas (normalizado) ─────────────────────────────────
INSERT INTO empresas (id, cliente_id, nome, esp_id, aux_id, ordem) VALUES
  (1,  1, 'Pereira ME',          1, 2,    0),
  (2,  1, 'JP Holding',          2, 3,    1),
  (3,  2, 'Santos & Cia',        2, NULL, 0),
  (4,  3, 'Alves Investimentos', 1, NULL, 0),
  (5,  3, 'PA Participações',    3, 2,    1),
  (6,  4, 'Lima LTDA',           3, NULL, 0),
  (7,  5, 'RN Comércio',         2, 1,    0),
  (8,  6, 'Atlas Participações', 1, 2,    0),
  (9,  6, 'Atlas Logística',     2, 3,    1),
  (10, 6, 'Atlas Serviços',      3, 1,    2);

SELECT setval('empresas_id_seq', 10);

-- esp_id1/esp_id2 serão derivados automaticamente pelo trigger

-- ── Contratos ──────────────────────────────────────────────
INSERT INTO contratos (id, cliente_id, categoria, valor, entrada, parcelas_qtd, inicio, fim, duracao_meses) VALUES
  (1, 1, 'Consultoria Financeira', 12000, 2000, 10, CURRENT_DATE - INTERVAL '90 days',  CURRENT_DATE + INTERVAL '275 days', 12),
  (2, 2, 'Planejamento Tributário', 8400,    0, 12, CURRENT_DATE - INTERVAL '60 days',  CURRENT_DATE + INTERVAL '30 days',  3),
  (3, 3, 'Gestão Patrimonial',     15000, 3000,  6, CURRENT_DATE - INTERVAL '180 days', CURRENT_DATE - INTERVAL '30 days',  6),
  (4, 5, 'Consultoria Financeira',  6000, 1000,  5, CURRENT_DATE - INTERVAL '10 days',  CURRENT_DATE + INTERVAL '20 days',  1),
  (5, 6, 'Consultoria Financeira',  9000,    0,  3, CURRENT_DATE - INTERVAL '15 days',  CURRENT_DATE + INTERVAL '75 days',  3);

SELECT setval('contratos_id_seq', 5);

-- ── Contrato Especialistas ─────────────────────────────────
INSERT INTO contrato_especialistas (id, contrato_id, especialista_id, valor) VALUES
  (1, 1, 1, 6000),
  (2, 1, 2, 6000),
  (3, 2, 2, 8400),
  (4, 3, 1, 15000),
  (5, 4, 3, 6000),
  (6, 5, 1, 3000),
  (7, 5, 2, 3000),
  (8, 5, 3, 3000);

SELECT setval('contrato_especialistas_id_seq', 8);

-- ── Tarefas ────────────────────────────────────────────────
INSERT INTO tarefas (id, titulo, descricao, cliente_id, responsavel_id, prioridade, status, previsao_conclusao) VALUES
  (1, 'Revisar planejamento financeiro', 'Atualizar projeções para Q2', 1, 1, 'alta',  'pendente',              CURRENT_DATE + INTERVAL '3 days'),
  (2, 'Enviar relatório tributário',     'Relatório mensal de impostos', 2, 2, 'media', 'em_andamento',          CURRENT_DATE + INTERVAL '5 days'),
  (3, 'Reunião de alinhamento',          'Reunião semanal com cliente',  3, 1, 'baixa', 'pendente_cliente',      CURRENT_DATE - INTERVAL '2 days'),
  (4, 'Atualizar contratos',             'Renovação de contratos Q2',    5, 3, 'alta',  'pendente_responsavel',  CURRENT_DATE + INTERVAL '7 days'),
  (5, 'Análise de investimentos',        'Portfólio diversificado',      6, 1, 'media', 'pendente',              CURRENT_DATE + INTERVAL '10 days');

SELECT setval('tarefas_id_seq', 5);

-- ── Parcelas de exemplo (recebimentos dos contratos) ───────
-- Contrato 1: 10 parcelas de R$1.000 (12000 - 2000 entrada / 10)
INSERT INTO parcelas (contrato_id, cliente_id, tipo_movimento, empresa, num, total, vencimento, valor, status) VALUES
  (1, 1, 'recebimento', 'Pereira ME', 1,  10, CURRENT_DATE - INTERVAL '60 days', 1000, 'pago'),
  (1, 1, 'recebimento', 'Pereira ME', 2,  10, CURRENT_DATE - INTERVAL '30 days', 1000, 'pago'),
  (1, 1, 'recebimento', 'Pereira ME', 3,  10, CURRENT_DATE,                      1000, 'pendente'),
  (1, 1, 'recebimento', 'Pereira ME', 4,  10, CURRENT_DATE + INTERVAL '30 days', 1000, 'pendente'),
  (1, 1, 'recebimento', 'Pereira ME', 5,  10, CURRENT_DATE + INTERVAL '60 days', 1000, 'pendente');

-- Contrato 2: 12 parcelas de R$700
INSERT INTO parcelas (contrato_id, cliente_id, tipo_movimento, empresa, num, total, vencimento, valor, status) VALUES
  (2, 2, 'recebimento', 'Santos & Cia', 1, 12, CURRENT_DATE - INTERVAL '30 days', 700, 'pago'),
  (2, 2, 'recebimento', 'Santos & Cia', 2, 12, CURRENT_DATE,                      700, 'pendente'),
  (2, 2, 'recebimento', 'Santos & Cia', 3, 12, CURRENT_DATE + INTERVAL '30 days', 700, 'pendente');

-- Pagamentos (despesas)
INSERT INTO parcelas (referencia_nome, tipo_movimento, centro_custo_id, plano_conta_id, categoria, num, total, vencimento, valor, status, forma_pgto) VALUES
  ('Aluguel Escritório', 'pagamento', 1, 1, 'Aluguel',              1, 1, CURRENT_DATE - INTERVAL '5 days',  3500, 'pago', 'transferencia'),
  ('Internet Fibra',     'pagamento', 1, 2, 'Internet',             1, 1, CURRENT_DATE + INTERVAL '10 days', 299,  'pendente', NULL),
  ('Google Ads',         'pagamento', 3, 4, 'Marketing Digital',    1, 1, CURRENT_DATE - INTERVAL '15 days', 1500, 'pago', 'cartao'),
  ('Papelaria Central',  'pagamento', 2, 3, 'Material de Escritório',1, 1, CURRENT_DATE + INTERVAL '5 days', 180,  'pendente', NULL);
