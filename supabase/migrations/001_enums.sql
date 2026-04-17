-- ============================================================
-- Migration 001: Enums PostgreSQL
-- Projeto: CRM/ERP Gestão.com
-- ============================================================

-- Perfis de usuário
CREATE TYPE perfil_usuario AS ENUM ('admin', 'gestor', 'especialista');

-- Status do cliente
CREATE TYPE status_cliente AS ENUM ('ativo', 'prospecto', 'inativo');

-- Tipo de movimento financeiro
CREATE TYPE tipo_movimento AS ENUM ('recebimento', 'pagamento');

-- Status da parcela
CREATE TYPE status_parcela AS ENUM ('pendente', 'pago', 'pago_parcial', 'atrasado');

-- Forma de pagamento
CREATE TYPE forma_pagamento AS ENUM ('pix', 'cartao', 'dinheiro', 'transferencia', 'boleto', 'outro');

-- Prioridade de tarefa
CREATE TYPE prioridade_tarefa AS ENUM ('alta', 'media', 'baixa');

-- Status de tarefa
CREATE TYPE status_tarefa AS ENUM ('pendente', 'em_andamento', 'pendente_cliente', 'pendente_responsavel', 'concluida');

-- Papel do especialista no contrato
CREATE TYPE papel_especialista AS ENUM ('Especialista', 'Responsavel');

-- Ação de auditoria
CREATE TYPE acao_audit AS ENUM ('insert', 'update', 'delete');
