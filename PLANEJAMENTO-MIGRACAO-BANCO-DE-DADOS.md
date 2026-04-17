# Planejamento Técnico — Migração para Sistema com Banco de Dados

> **Projeto:** CRM/ERP Gestão.com  
> **Data:** Abril/2026  
> **Escopo:** Transformar o front-end atual (dados hardcoded em JS) em um sistema completo com persistência real, lógica de negócio no Supabase (database functions, triggers, RLS) e separação de responsabilidades.

---

## Sumário

1. [Visão Geral do Problema Atual](#1-visão-geral-do-problema-atual)
2. [Objetivo da Migração](#2-objetivo-da-migração)
3. [Diagnóstico da Arquitetura Atual](#3-diagnóstico-da-arquitetura-atual)
4. [Levantamento de Entidades e Tabelas](#4-levantamento-de-entidades-e-tabelas)
5. [Regras de Negócio que Devem Migrar para o Supabase](#5-regras-de-negócio-que-devem-migrar-para-o-supabase)
6. [Estratégia de Migração por Fases](#6-estratégia-de-migração-por-fases)
7. [Prioridade de Implementação](#7-prioridade-de-implementação)
8. [Estrutura Recomendada de Back-End](#8-estrutura-recomendada-de-back-end)
9. [Contrato de Integração Front-End x Supabase](#9-contrato-de-integração-front-end-x-supabase)
10. [Plano de Dashboard e Métricas](#10-plano-de-dashboard-e-métricas)
11. [Segurança e Governança dos Dados](#11-segurança-e-governança-dos-dados)
12. [Riscos Técnicos e Pontos de Atenção](#12-riscos-técnicos-e-pontos-de-atenção)
13. [Roadmap Resumido](#13-roadmap-resumido)
14. [Conclusão](#14-conclusão)
15. [Próximos Passos Práticos](#15-próximos-passos-práticos)

---

## 1. Visão Geral do Problema Atual

### 1.1 Situação encontrada

O sistema hoje opera como um **front-end monolítico** em HTML/CSS/JS puro, onde toda a lógica de negócio, dados de demonstração e regras de validação residem diretamente nos arquivos JavaScript do navegador. A estrutura está organizada em:

- **`core/`** — Estado global (`state.js`), dados seed (`seed.js`), autenticação (`auth.js`), utilitários (`utils.js`, `helpers.js`), navegação (`nav.js`), notificações (`notifications.js`) e inicialização (`init.js`)
- **`areas/`** — Módulos por domínio: `clientes.js`, `contratos.js`, `financeiro.js`, `tarefas.js`, `especialistas.js`, `usuarios.js`, `dashboard.js`, `log.js`, `servicos.js`, `centros-custo.js`, `planos-conta.js`

Já existe uma conexão com o **Supabase** (`demo-store.js`) que persiste dados em tabelas remotas, mas toda a lógica de negócio continua no front-end. As 9 entidades principais (`usuarios`, `especialistas`, `clientes`, `contratos`, `parcelas`, `tarefas`, `tiposProduto`, `centrosCusto`, `planosConta`) vivem como **arrays globais em memória**, alimentadas por `seedDemoData()` e sincronizadas manualmente com o Supabase.

### 1.2 Riscos e limitações

| Categoria | Problema concreto identificado |
|---|---|
| **Segurança** | Senhas armazenadas em texto puro nos objetos JS e transmitidas sem hash. Qualquer usuário com DevTools tem acesso total aos arrays `usuarios` e `especialistas` em memória. |
| **Integridade** | Não há constraints de banco — deleções em cascata são feitas via `Array.filter()` no front, sem garantia de atomicidade. Ex: deletar um cliente filtra `contratos` e `parcelas` separadamente. |
| **Escalabilidade** | Todos os dados são carregados na memória do navegador de uma vez. Com centenas de clientes e milhares de parcelas, o desempenho degradará significativamente. |
| **Consistência** | Arrays locais e tabelas Supabase podem dessincronizar. Se o `insert` no Supabase falhar silenciosamente, o dado existe localmente mas não no banco. |
| **Manutenção** | Regras de negócio estão espalhadas por 11+ arquivos JS sem camada de serviço. Ex: cálculo de parcelas (split por empresa, rateio, baixa parcial) vive inteiramente em `financeiro.js` e `contratos.js`. |
| **Multi-usuário** | Sem concorrência — dois usuários logados simultaneamente veem estados diferentes e podem sobrescrever dados um do outro. |
| **Auditoria** | O `access_log` registra apenas logins. Não há rastreamento de quem alterou, criou ou deletou registros. |
| **LGPD** | Dados pessoais (CPF, telefone, e-mail, endereço) ficam expostos no front sem controle de acesso granular ou criptografia. |

---

## 2. Objetivo da Migração

### 2.1 Definição clara

Transformar o sistema atual em uma **aplicação Supabase-first**, onde:

- O **banco de dados PostgreSQL (Supabase)** é a fonte única de verdade, com lógica de negócio em **database functions**, **triggers** e **RLS**
- **Supabase Auth** substitui a autenticação caseira com senhas em texto puro
- **Edge Functions (Deno/TypeScript)** cobrem apenas os casos que não cabem em SQL puro (notificações, integrações externas, PDFs)
- O **front-end** se mantém como camada de apresentação, chamando o Supabase Client SDK diretamente (como já faz), mas agora com segurança e lógica no banco

### 2.2 Separação de responsabilidades

| Camada | Continua no front-end | Migra para o Supabase |
|---|---|---|
| **Dados** | Cache local temporário para UX | Toda persistência, seed, geração de IDs |
| **Autenticação** | Formulário de login, armazenamento de sessão | Supabase Auth (bcrypt nativo, JWT, refresh tokens, sessão) |
| **Autorização** | Ocultação de UI por perfil | Row Level Security (RLS) — policies por tabela/perfil |
| **Regras de negócio** | Validação básica de formulário (campo obrigatório) | Database functions: cálculo de parcelas, baixa financeira, rateio, replicação de tarefas, cascata de exclusão |
| **Relatórios** | Renderização HTML/PDF | Views e views materializadas com agregações otimizadas |
| **Logs** | — | Triggers automáticos de audit log em todas as tabelas |
| **Orchestração complexa** | — | Edge Functions (Deno/TS) para lógica que extrapola SQL |

---

## 3. Diagnóstico da Arquitetura Atual

### 3.1 Modelo atual

```
┌─────────────────────────────────────────────┐
│              NAVEGADOR (Front-End)           │
│                                              │
│  state.js → Arrays globais em memória        │
│  seed.js  → Gera dados demo na inicialização │
│  auth.js  → Login contra array local         │
│                                              │
│  areas/*.js → CRUD completo no front         │
│      ├─ Validação                            │
│      ├─ Regras de negócio                    │
│      ├─ Cálculos financeiros                 │
│      ├─ Geração de parcelas                  │
│      ├─ Relatórios e PDFs                    │
│      └─ Renderização de UI                   │
│                                              │
│  demo-store.js → Wrapper Supabase            │
│      └─ sb.from('tabela').insert/update/...  │
└──────────────┬──────────────────────────────┘
               │ (chamadas diretas)
               ▼
┌──────────────────────────────┐
│   SUPABASE (Banco Postgres)  │
│   Tabelas sem constraints    │
│   Sem RLS configurado        │
│   Sem triggers/functions     │
└──────────────────────────────┘
```

### 3.1.1 Modelo alvo

```
┌─────────────────────────────────────────────┐
│              NAVEGADOR (Front-End)           │
│                                              │
│  areas/*.js → Apenas UI + chamadas Supabase  │
│      ├─ Renderização de telas                │
│      ├─ Validação básica de formulário       │
│      ├─ sb.auth.signInWithPassword()         │
│      ├─ sb.from('tabela').select/insert/...  │
│      └─ sb.rpc('fn_nome', params)            │
│                                              │
└──────────────┬──────────────────────────────┘
               │ (Supabase Client SDK)
               ▼
┌──────────────────────────────────────────────┐
│           SUPABASE PLATFORM                  │
│                                              │
│  Auth ─── Login, JWT, sessão, bcrypt         │
│  RLS  ─── Policies por perfil em cada tabela │
│  Functions ─ Lógica de negócio em plpgsql    │
│      ├─ fn_baixa_parcela()                   │
│      ├─ fn_gerar_parcelas_contrato()         │
│      ├─ fn_replicar_tarefa()                 │
│      └─ fn_dashboard_resumo()                │
│  Triggers ─ Audit log, updated_at, cascatas  │
│  Views ──── Agregações e status calculados   │
│  Storage ── PDFs, imagens (URLs assinadas)   │
│  Edge Functions (Deno/TS) ── Notificações,   │
│      integração externa, geração de PDFs     │
│                                              │
│  PostgreSQL com constraints, índices, enums  │
└──────────────────────────────────────────────┘
```

### 3.2 Entidades identificadas e suas dependências

```
usuarios ──────────────┐
   │                   │
   └─ especialista_id ─┤
                       ▼
especialistas ◄──── clientes.empresas[].esp_id
   │                clientes.empresas[].aux_id
   │                clientes.esp_id1 / esp_id2
   │                contratos.esp_ids[]
   │                contratos.esp_divs[]
   │                tarefas.responsavel_id
   │
clientes ──────────┐
   │               │
   ├─ empresas[]   │ (embedded array, não normalizado)
   ├─ socios[]     │ (embedded array, não normalizado)
   │               ▼
contratos ─────── parcelas
   │                │
   ├─ esp_divs[]    ├─ centro_custo_id → centros_custo
   ├─ empresas_sel  ├─ plano_conta_id  → planos_conta
   │                ├─ parcial_origem_id → parcelas (self-ref)
   │                └─ grupo_id (agrupamento de recorrência)
   │
tiposProduto ◄── clientes.empresas[].tipo_id
                  contratos.esp_divs[].empresas[].tipo_id

centros_custo ──► planos_conta (1:N)
                     │
                     └─► parcelas.plano_conta_id
```

### 3.3 Módulos que precisam de entidades próprias no banco

| Módulo JS atual | Entidade(s) necessária(s) | Complexidade |
|---|---|---|
| `usuarios.js` | `usuarios` | Média — sistema de permissões |
| `especialistas.js` | `especialistas` | Baixa — CRUD simples, carteira é calculada |
| `clientes.js` | `clientes`, `empresas`, `socios` | Alta — arrays embeddados precisam normalizar |
| `contratos.js` | `contratos`, `contrato_especialistas`, `contrato_divisoes` | Alta — divisão por empresa/especialista é complexa |
| `financeiro.js` | `parcelas` (já existe), `lancamentos_recorrentes` | Alta — baixa parcial, rateio, recorrência |
| `tarefas.js` | `tarefas`, `tarefa_comentarios`, `tarefa_historico` | Média — comentários hoje não persistem |
| `servicos.js` | `tipos_produto` | Baixa — CRUD simples |
| `centros-custo.js` | `centros_custo` | Baixa — CRUD simples com cascata |
| `planos-conta.js` | `planos_conta` | Baixa — hierarquia com centro de custo |
| `log.js` | `access_log`, `audit_log` (novo) | Média — precisa criar audit trail |
| `dashboard.js` | Sem tabela própria — consome agregações | Média — queries de performance |

---

## 4. Levantamento de Entidades e Tabelas

### 4.1 Tabelas principais

#### `usuarios`

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador único |
| `nome` | VARCHAR(255) NOT NULL | Nome completo |
| `usuario` | VARCHAR(100) UNIQUE NOT NULL | Login |
| `senha_hash` | VARCHAR(255) NOT NULL | Hash bcrypt da senha |
| `perfil` | ENUM('admin','gestor','especialista') NOT NULL | Papel no sistema |
| `especialista_id` | INT FK → especialistas(id) NULLABLE | Vínculo com especialista |
| `cor` | VARCHAR(7) DEFAULT '#0d72b9' | Cor de identificação |
| `foto_url` | TEXT NULLABLE | URL da foto de perfil |
| `first_login` | BOOLEAN DEFAULT TRUE | Indica primeiro acesso |
| `ativo` | BOOLEAN DEFAULT TRUE | Soft delete |
| `created_at` | TIMESTAMP DEFAULT NOW() | Criação |
| `updated_at` | TIMESTAMP | Última atualização |

**Relacionamentos:** 1:1 opcional com `especialistas`

---

#### `usuario_permissoes`

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `usuario_id` | INT FK → usuarios(id) ON DELETE CASCADE | Usuário |
| `permissao` | VARCHAR(50) NOT NULL | Código da permissão (ex: 'financeiro', 'clientes') |

**Finalidade:** Substitui o array `perms[]` que hoje vive no objeto JS. Permite queries do tipo "quem tem acesso ao financeiro?".

**Obs:** Alternativamente pode ser um campo JSONB `perms` na tabela `usuarios` para manter simplicidade, dado que o conjunto de permissões é pequeno e fixo (11 valores).

---

#### `especialistas`

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `nome` | VARCHAR(255) NOT NULL | Nome completo |
| `cargo` | VARCHAR(100) NULLABLE | Cargo/título |
| `email` | VARCHAR(255) NULLABLE | E-mail profissional |
| `telefone` | VARCHAR(20) NULLABLE | Telefone |
| `cor` | VARCHAR(7) DEFAULT '#999' | Cor de identificação visual |
| `ativo` | BOOLEAN DEFAULT TRUE | Status ativo |
| `created_at` | TIMESTAMP | Criação |
| `updated_at` | TIMESTAMP | Atualização |

**Relacionamentos:** Referenciado por `usuarios`, `empresas`, `contratos`, `tarefas`

---

#### `clientes`

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `nome` | VARCHAR(255) NOT NULL | Nome do cliente |
| `telefone` | VARCHAR(20) NULLABLE | Telefone |
| `email` | VARCHAR(255) NULLABLE | E-mail |
| `cpf_cnpj` | VARCHAR(20) NULLABLE | CPF ou CNPJ |
| `profissao` | VARCHAR(100) NULLABLE | Profissão |
| `aniversario` | DATE NULLABLE | Data de nascimento |
| `endereco` | TEXT NULLABLE | Endereço |
| `observacoes` | TEXT NULLABLE | Notas |
| `status` | ENUM('ativo','prospecto','inativo') DEFAULT 'ativo' | Status |
| `fase` | SMALLINT DEFAULT 0 CHECK (fase BETWEEN 0 AND 5) | Fase do cliente (0=Onboarding … 5=Encerramento) |
| `esp_id1` | INT FK → especialistas(id) NULLABLE | Especialista principal (derivado) |
| `esp_id2` | INT FK → especialistas(id) NULLABLE | Especialista auxiliar (derivado) |
| `created_at` | TIMESTAMP | Criação |
| `updated_at` | TIMESTAMP | Atualização |

**Relacionamentos:** 1:N com `empresas`, 1:N com `socios`, 1:N com `contratos`, 1:N com `parcelas`, 1:N com `tarefas`

---

#### `empresas` (normalização do array `cliente.empresas[]`)

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `cliente_id` | INT FK → clientes(id) ON DELETE CASCADE | Cliente |
| `nome` | VARCHAR(255) NOT NULL | Nome da empresa |
| `esp_id` | INT FK → especialistas(id) NULLABLE | Especialista responsável |
| `aux_id` | INT FK → especialistas(id) NULLABLE | Especialista auxiliar |
| `tipo_id` | INT FK → tipos_produto(id) NULLABLE | Tipo de serviço prestado |
| `ordem` | SMALLINT DEFAULT 0 | Ordem de exibição |

**Finalidade:** Hoje é um array JSON embutido no cliente. Normalizando, permite queries como "quais empresas o especialista X atende?" sem varrer todos os clientes.

---

#### `socios` (normalização do array `cliente.socios[]`)

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `cliente_id` | INT FK → clientes(id) ON DELETE CASCADE | Cliente |
| `nome` | VARCHAR(255) NOT NULL | Nome do sócio |
| `cpf` | VARCHAR(20) NULLABLE | CPF do sócio |
| `participacao` | DECIMAL(5,2) NULLABLE | Participação (%) |
| `aniversario` | DATE NULLABLE | Aniversário |

---

#### `tipos_produto` (atual `tiposProduto`)

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `nome` | VARCHAR(255) NOT NULL UNIQUE | Nome do tipo |
| `descricao` | TEXT NULLABLE | Descrição |
| `ativo` | BOOLEAN DEFAULT TRUE | Status |
| `created_at` | TIMESTAMP | Criação |

---

#### `centros_custo`

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `nome` | VARCHAR(255) NOT NULL UNIQUE | Nome do centro |
| `descricao` | TEXT NULLABLE | Descrição |
| `ativo` | BOOLEAN DEFAULT TRUE | Status |
| `created_at` | TIMESTAMP | Criação |

**Relacionamentos:** 1:N com `planos_conta`

---

#### `planos_conta`

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `centro_custo_id` | INT FK → centros_custo(id) ON DELETE RESTRICT | Centro de custo pai |
| `nome` | VARCHAR(255) NOT NULL | Nome do plano |
| `descricao` | TEXT NULLABLE | Descrição |
| `ativo` | BOOLEAN DEFAULT TRUE | Status |
| `created_at` | TIMESTAMP | Criação |

**Constraint:** UNIQUE(`centro_custo_id`, `nome`) — nome único por centro de custo, como já é validado no front

---

#### `contratos`

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `cliente_id` | INT FK → clientes(id) ON DELETE CASCADE | Cliente |
| `categoria` | VARCHAR(100) NULLABLE | Categoria do contrato |
| `descricao` | TEXT NULLABLE | Descrição |
| `valor` | DECIMAL(12,2) NOT NULL | Valor total do contrato |
| `entrada` | DECIMAL(12,2) DEFAULT 0 | Valor de entrada |
| `parcelas_qtd` | SMALLINT NOT NULL | Quantidade de parcelas |
| `inicio` | DATE NOT NULL | Data de início |
| `fim` | DATE NOT NULL | Data de fim |
| `duracao_meses` | SMALLINT | Duração em meses |
| `link_contrato` | TEXT NULLABLE | URL do documento |
| `pdf_nome` | VARCHAR(255) NULLABLE | Nome do arquivo PDF |
| `pdf_tipo` | VARCHAR(100) NULLABLE | MIME type |
| `pdf_tamanho` | INT NULLABLE | Tamanho em bytes |
| `entrada_data_pagamento` | DATE NULLABLE | Data de pagamento da entrada |
| `created_at` | TIMESTAMP | Criação |
| `updated_at` | TIMESTAMP | Atualização |

**Obs:** O campo `pdf_contrato.data_url` (base64) deve migrar para **armazenamento de arquivos** (S3, Supabase Storage, etc.) — nunca guardar blob base64 no banco relacional.

---

#### `contrato_especialistas` (normalização de `contratos.esp_ids[]` + `esp_divs[]`)

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `contrato_id` | INT FK → contratos(id) ON DELETE CASCADE | Contrato |
| `especialista_id` | INT FK → especialistas(id) | Especialista |
| `valor` | DECIMAL(12,2) DEFAULT 0 | Valor alocado ao especialista |

**Finalidade:** Substitui `esp_ids[]` e `esp_divs[].valor`. Cada linha representa a participação de um especialista em um contrato.

---

#### `contrato_divisoes` (normalização de `esp_divs[].empresas[]`)

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `contrato_especialista_id` | INT FK → contrato_especialistas(id) ON DELETE CASCADE | Vínculo especialista-contrato |
| `empresa_nome` | VARCHAR(255) NOT NULL | Nome da empresa |
| `tipo_id` | INT FK → tipos_produto(id) NULLABLE | Tipo de serviço |
| `papel` | ENUM('Especialista','Responsavel') DEFAULT 'Especialista' | Papel na empresa |
| `valor` | DECIMAL(12,2) DEFAULT 0 | Valor alocado à empresa |

**Finalidade:** Representa a granularidade mais fina da distribuição financeira: quanto cada especialista recebe por empresa dentro de cada contrato.

---

#### `parcelas`

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `contrato_id` | INT FK → contratos(id) ON DELETE SET NULL | Contrato origem (null para avulsos) |
| `cliente_id` | INT FK → clientes(id) ON DELETE SET NULL | Cliente (recebimentos) |
| `referencia_nome` | VARCHAR(255) NULLABLE | Fornecedor (pagamentos) |
| `tipo_movimento` | ENUM('recebimento','pagamento') NOT NULL | Tipo |
| `empresa` | VARCHAR(255) NULLABLE | Empresa (legado) |
| `empresa_nomes` | JSONB NULLABLE | Array de nomes de empresas |
| `centro_custo_id` | INT FK → centros_custo(id) NULLABLE | Centro de custo |
| `plano_conta_id` | INT FK → planos_conta(id) NULLABLE | Plano de contas |
| `categoria` | VARCHAR(100) NULLABLE | Categoria (nome do plano) |
| `num` | SMALLINT DEFAULT 1 | Número da parcela |
| `total` | SMALLINT DEFAULT 1 | Total de parcelas |
| `vencimento` | DATE NOT NULL | Data de vencimento |
| `valor` | DECIMAL(12,2) NOT NULL | Valor original |
| `valor_pago` | DECIMAL(12,2) NULLABLE | Valor efetivamente pago |
| `data_pagamento` | DATE NULLABLE | Data do pagamento |
| `status` | ENUM('pendente','pago','pago_parcial','atrasado') DEFAULT 'pendente' | Status |
| `forma_pgto` | ENUM('pix','cartao','dinheiro','transferencia','boleto','outro') NULLABLE | Forma de pagamento |
| `observacoes` | TEXT NULLABLE | Observações |
| `is_entrada` | BOOLEAN DEFAULT FALSE | Se é parcela de entrada |
| `grupo_id` | BIGINT NULLABLE | Agrupamento de parcelas recorrentes |
| `parcial_origem_id` | INT FK → parcelas(id) ON DELETE SET NULL | Auto-referência para baixa parcial |
| `created_at` | TIMESTAMP | Criação |
| `updated_at` | TIMESTAMP | Atualização |

**Índices recomendados:**
- `idx_parcelas_vencimento` em `(vencimento)`
- `idx_parcelas_tipo_status` em `(tipo_movimento, status)`
- `idx_parcelas_cliente` em `(cliente_id)`
- `idx_parcelas_contrato` em `(contrato_id)`
- `idx_parcelas_grupo` em `(grupo_id)` WHERE `grupo_id IS NOT NULL`

---

#### `tarefas`

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `titulo` | VARCHAR(255) NOT NULL | Título da tarefa |
| `descricao` | TEXT NULLABLE | Descrição |
| `cliente_id` | INT FK → clientes(id) ON DELETE SET NULL | Cliente vinculado |
| `responsavel_id` | INT FK → especialistas(id) NULLABLE | Responsável |
| `prioridade` | ENUM('alta','media','baixa') DEFAULT 'media' | Prioridade |
| `status` | ENUM('pendente','em_andamento','pendente_cliente','pendente_responsavel','concluida') DEFAULT 'pendente' | Status |
| `previsao_conclusao` | DATE NULLABLE | Data prevista |
| `data_conclusao` | DATE NULLABLE | Data efetiva de conclusão |
| `criado_em` | TIMESTAMP DEFAULT NOW() | Data de criação |
| `updated_at` | TIMESTAMP | Atualização |

---

#### `tarefa_comentarios` (hoje não persistido — vive em `comentariosData` na memória)

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `tarefa_id` | INT FK → tarefas(id) ON DELETE CASCADE | Tarefa |
| `autor_nome` | VARCHAR(255) NOT NULL | Nome do autor |
| `autor_cor` | VARCHAR(7) | Cor do avatar |
| `texto` | TEXT NOT NULL | Conteúdo do comentário |
| `criado_em` | TIMESTAMP DEFAULT NOW() | Data/hora |

**Obs:** Imagens anexas aos comentários (`imagens[]` com base64) devem ir para armazenamento externo (Supabase Storage / S3), com apenas a URL salva aqui.

---

#### `tarefa_comentario_imagens`

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `comentario_id` | INT FK → tarefa_comentarios(id) ON DELETE CASCADE | Comentário |
| `url` | TEXT NOT NULL | URL da imagem no storage |
| `ordem` | SMALLINT DEFAULT 0 | Ordem de exibição |

---

#### `tarefa_historico`

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `tarefa_id` | INT FK → tarefas(id) ON DELETE CASCADE | Tarefa |
| `campo` | VARCHAR(50) NOT NULL | Campo alterado (ex: 'previsao_conclusao') |
| `valor_anterior` | TEXT NULLABLE | Valor antes |
| `valor_novo` | TEXT NULLABLE | Valor depois |
| `autor_nome` | VARCHAR(255) | Quem alterou |
| `criado_em` | TIMESTAMP DEFAULT NOW() | Quando |

---

#### `access_log` (já existe no Supabase)

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | SERIAL PK | Identificador |
| `user_id` | INT FK → usuarios(id) | Quem logou |
| `especialista_id` | INT NULLABLE | Especialista vinculado |
| `nome_usuario` | VARCHAR(255) | Nome para exibição |
| `perfil` | VARCHAR(50) | Perfil no momento do login |
| `acessado_em` | TIMESTAMP DEFAULT NOW() | Data/hora do acesso |
| `ip_address` | INET NULLABLE | IP de origem (novo) |
| `user_agent` | TEXT NULLABLE | Navegador (novo) |

---

#### `audit_log` (nova — rastreabilidade completa)

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | BIGSERIAL PK | Identificador |
| `usuario_id` | INT FK → usuarios(id) | Quem executou |
| `acao` | ENUM('insert','update','delete') NOT NULL | Tipo de operação |
| `tabela` | VARCHAR(100) NOT NULL | Tabela afetada |
| `registro_id` | INT NOT NULL | ID do registro |
| `dados_anteriores` | JSONB NULLABLE | Snapshot antes da alteração |
| `dados_novos` | JSONB NULLABLE | Snapshot depois da alteração |
| `criado_em` | TIMESTAMP DEFAULT NOW() | Quando |

### 4.2 Diagrama de relacionamentos resumido

```
┌──────────┐    ┌──────────────┐    ┌──────────────────┐
│ usuarios │───►│ especialistas │◄───│ empresas         │
└──────────┘    └──────┬───────┘    │ (cliente_id FK)  │
                       │            │ esp_id, aux_id   │
                       │            │ tipo_id FK       │
                       ▼            └────────┬─────────┘
              ┌────────────────┐             │
              │    clientes    │◄────────────┘
              │                │◄── socios (cliente_id FK)
              └───────┬────────┘
                      │
         ┌────────────┼────────────┐
         ▼            ▼            ▼
    ┌─────────┐  ┌─────────┐  ┌─────────┐
    │contratos│  │ tarefas │  │parcelas │
    └────┬────┘  └────┬────┘  └────┬────┘
         │            │            │
         ▼            ▼            ├──► centros_custo
  contrato_esp   tarefa_coment.   └──► planos_conta
         │       tarefa_hist.
         ▼
  contrato_div
```

---

## 5. Regras de Negócio que Devem Migrar para o Supabase

### 5.1 Regras críticas identificadas no código atual

#### Financeiro (`financeiro.js`)

| Regra | Onde está hoje | Migra para |
|---|---|---|
| **Baixa parcial** — se `valor_pago < valor`, cria nova parcela com saldo restante, mesma data de vencimento, status pendente e `parcial_origem_id` | `settleParcelaPagamento()`, `upsertParcelaRemainder()` | **Database function** `fn_baixa_parcela()` — atômica, impossível burlar |
| **Estorno de pagamento** — desfaz a baixa, remove parcelas-resto recursivamente, reseta status do origen parcial | `togglePago()` | **Database function** `fn_estorno_parcela()` — com audit log via trigger |
| **Rateio por empresa** — valor total deve bater com soma das empresas (tolerância ±0.01) | `updateLancamentoEmpresaRateioTotal()` | **Database function** `fn_rateio_empresa()` — CHECK constraint na soma |
| **Geração de parcelas recorrentes** — cria N parcelas (diário, semanal, mensal, anual) com `grupo_id = Date.now()` | `saveLancamento()`, `gerarDatas()` | **Database function** — limite de 240 via CHECK no function body |
| **Status atrasado calculado** — se `vencimento < hoje` e não pago → atrasado | `getParcelaFinancialStatus()` | **View** `vw_parcelas_com_status` — `CASE WHEN` em tempo real |

#### Contratos (`contratos.js`)

| Regra | Onde está hoje | Migra para |
|---|---|---|
| **Divisão por especialista e empresa** — `esp_divs[]` com rateio de valor, soma deve bater com `contrato.valor` | `buildCtDivisionDraft()`, `syncCtDivisionSummary()` | **Database function** + CHECK constraint na soma |
| **Sincronização de parcelas** — ao criar contrato, gera automaticamente parcelas no financeiro | `syncContratoParcelas()` | **Database function** `fn_gerar_parcelas_contrato()` — idempotente, dentro de transaction |
| **Status do contrato** — ativo/expirando/encerrado calculado por `daysDiff(ct.fim)` | `ctStatus()` em `utils.js` | **View** `vw_contratos_status` — `CASE WHEN` no SQL |
| **Deleção cascata** — deletar contrato remove todas as parcelas associadas | `deleteContrato()` | **FK com ON DELETE CASCADE** — atômico, garantido pelo PostgreSQL |

#### Clientes (`clientes.js`)

| Regra | Onde está hoje | Migra para |
|---|---|---|
| **Deleção cascata completa** — remove contratos + parcelas do cliente | `deleteCliente()` | **Database function** `fn_deletar_cliente()` — atômica, ou FK com `ON DELETE CASCADE` |
| **Derivação de esp_id1/esp_id2** — pega da primeira empresa | `saveCliente()` | **Trigger** `trg_derivar_especialistas` — dispara ao inserir/atualizar empresa |
| **Fase do cliente (0-5)** — progressão manual pelo usuário | Campo numérico sem validação de transição | **CHECK constraint** + trigger de audit log na mudança de fase |

#### Tarefas (`tarefas.js`)

| Regra | Onde está hoje | Migra para |
|---|---|---|
| **Replicação de tarefas** — gera até 240 cópias com datas calculadas | `replicateTarefa()` | **Database function** `fn_replicar_tarefa()` — atômica, com limite via CHECK |
| **Comentários em memória** — `comentariosData[tarefaId]` vive apenas no browser | `addComment()`, `getComentarios()` | **Tabela** `tarefa_comentarios` — persistência real, não perde ao recarregar |
| **Visibilidade por perfil** — admin/gestor vê tudo, especialista vê apenas próprias | `canCurrentUserViewAllTasks()` | **RLS policy** — banco retorna apenas dados permitidos, impossível burlar |
| **Data de conclusão automática** — ao mudar status para 'concluida', seta `data_conclusao = hoje` | `saveTarefa()` | **Trigger** `trg_data_conclusao` — automático no banco |

#### Usuários e Permissões (`usuarios.js`, `auth.js`)

| Regra | Onde está hoje | Migra para |
|---|---|---|
| **Senha em texto puro** | Objeto JS `usuario.senha` | **Supabase Auth** — bcrypt nativo, senha nunca exposta |
| **Vínculo único usuário↔especialista** | `usuarios.find(u => u.especialista_id === X)` | **UNIQUE constraint** no banco |
| **Permissões default por perfil** | `DEF_PERMS` em `state.js` | **RLS policies** + custom claims no JWT via `auth.users` metadata |

#### Centros de Custo e Planos de Conta

| Regra | Onde está hoje | Migra para |
|---|---|---|
| **Proteção contra exclusão com vínculos** — não permite deletar centro se tem planos ou parcelas | `deleteCentro()`, `deletePlano()` | **FK com ON DELETE RESTRICT** — PostgreSQL impede automaticamente |
| **Nome único por escopo** — centro globalmente, plano por centro | Validação em `saveCentro()` / `savePlano()` | **UNIQUE constraint** no banco |

### 5.2 Listas fixas e enums hardcoded

Estas constantes hoje vivem no JS e devem migrar para **tabelas de referência** ou **enums no banco**:

| Dado | Localização atual | Recomendação |
|---|---|---|
| `PHASES` (6 fases do cliente) | `state.js` | Enum ou tabela `fases` |
| `ALL_PERMS` / `DEF_PERMS` | `state.js` | Tabela `permissoes` + `perfil_permissoes` |
| `FORMA_LABEL` (formas de pagamento) | `financeiro.js` | Enum PostgreSQL |
| Status de parcela (pendente/pago/parcial/atrasado) | `financeiro.js` | Enum PostgreSQL |
| Status de tarefa (5 valores) | `tarefas.js` | Enum PostgreSQL |
| Prioridades de tarefa (alta/media/baixa) | `tarefas.js` | Enum PostgreSQL |
| Papéis de especialista (Especialista/Responsavel) | `contratos.js` | Enum PostgreSQL |
| Perfis de usuário (admin/gestor/especialista) | `state.js` | Enum PostgreSQL |
| `CONTRACT_EXPIRING_DAYS = 10` | `utils.js` | Tabela `configuracoes` (chave-valor) |
| Modos de recorrência (6 tipos) | `tarefas.js`, `financeiro.js` | Enum PostgreSQL |

---

## 6. Estratégia de Migração por Fases

### Fase 1 — Mapeamento e preparação

**Objetivo:** Inventariar todos os dados hardcoded e criar a documentação de migração.

**Entregáveis:**
- Mapa completo de cada campo JS → coluna no banco (este documento cobre a maior parte)
- Lista de todas as regras de negócio por módulo (seção 5 deste documento)
- Definição do schema SQL final com migrations
- Setup do ambiente de desenvolvimento (back-end + banco)

**Riscos:**
- Descobrir campos ou regras não documentados em edge cases
- Subestimar a complexidade do `esp_divs[]` (divisão financeira por especialista/empresa)

**Dependências:** Nenhuma

---

### Fase 2 — Modelagem do banco de dados

**Objetivo:** Criar o schema PostgreSQL completo com constraints, índices e migrations.

**Entregáveis:**
- Arquivo(s) de migration com todas as tabelas da seção 4
- Enums criados no PostgreSQL para status, tipos e papéis
- Constraints de integridade (`FOREIGN KEY`, `UNIQUE`, `CHECK`, `ON DELETE`)
- Índices para queries frequentes (parcelas por período, tarefas por responsável, etc.)
- Seed de dados de referência (permissões, fases, configurações)
- Script de migração dos dados atuais do Supabase (se houver dados reais)

**Riscos:**
- Normalização excessiva pode complicar queries simples
- Migrar `empresas[]` e `socios[]` de arrays embutidos para tabelas separadas pode quebrar lógica existente

**Dependências:** Fase 1

---

### Fase 3 — Configuração do Supabase (RLS, Functions, Triggers)

**Objetivo:** Transferir toda a lógica de negócio do front-end para o Supabase, usando os recursos nativos do PostgreSQL e do Supabase Platform.

**Entregáveis:**

**Autenticação e autorização:**
- Migrar para **Supabase Auth** (e-mail/senha com bcrypt nativo)
- Configurar **Row Level Security (RLS)** em todas as tabelas
- Policies por perfil: admin vê tudo, gestor vê tudo, especialista vê apenas seus registros
- Custom claims no JWT via `auth.users` metadata (perfil, permissões, especialista_id)

**Database Functions (plpgsql):**
- `fn_gerar_parcelas_contrato(contrato_id)` — gera parcelas a partir de contrato dentro de transaction
- `fn_baixa_parcela(parcela_id, valor_pago, forma_pgto, data_pgto)` — baixa total ou parcial com criação automática de parcela-resto
- `fn_estorno_parcela(parcela_id)` — desfaz baixa, remove parcelas-resto recursivamente
- `fn_rateio_empresa(parcela_id, empresas jsonb)` — distribui valor entre empresas com validação de soma
- `fn_replicar_tarefa(tarefa_id, modo, quantidade, data_inicio)` — cria cópias com datas calculadas (max 240)
- `fn_deletar_cliente(cliente_id)` — cascata atômica (contratos + parcelas + empresas + sócios)
- `fn_dashboard_resumo(periodo_de, periodo_ate)` — retorna JSON com todas as métricas agregadas

**Triggers:**
- `trg_audit_log` — trigger genérico em todas as tabelas que registra insert/update/delete em `audit_log`
- `trg_parcela_atrasada` — atualiza status para 'atrasado' quando `vencimento < now()` (via pg_cron ou na consulta)
- `trg_data_conclusao` — ao mudar status de tarefa para 'concluida', seta `data_conclusao = now()`
- `trg_derivar_especialistas` — ao inserir/atualizar empresa, atualiza `esp_id1`/`esp_id2` do cliente
- `trg_updated_at` — atualiza `updated_at` automaticamente em todas as tabelas

**Edge Functions (Deno/TypeScript):**
- Apenas para lógica que **não cabe em SQL puro**: envio de notificações, integração com APIs externas, geração de PDFs
- Endpoint de webhook para eventos do Supabase Auth (first login flow, password change)

**Views:**
- `vw_parcelas_com_status` — view que calcula status atrasado em tempo real (`CASE WHEN vencimento < now() AND status = 'pendente' THEN 'atrasado'`)
- `vw_contratos_status` — view com status calculado (ativo/expirando/encerrado)
- `vw_dashboard_financeiro` — view materializada com métricas de faturamento
- `vw_ranking_especialistas` — view materializada com KPIs por especialista

**Riscos:**
- Complexidade de debug em functions plpgsql vs. código JS
- Limites de execução das Edge Functions (tempo de resposta, cold start)

**Dependências:** Fase 2

---

### Fase 4 — Integração gradual das telas

**Objetivo:** Substituir progressivamente as chamadas `sb.from()` por chamadas à nova API, módulo por módulo.

**Entregáveis (por módulo):**
- Substituição de chamadas diretas `sb.from('tabela').insert()` por **RPCs** (`sb.rpc('fn_nome', params)`) para operações com lógica de negócio
- CRUD simples continua usando `sb.from('tabela')` mas agora protegido por RLS
- Migrar autenticação para `supabase.auth.signInWithPassword()`
- Tratamento de loading, erro e estados vazios
- Remoção de regras de negócio do front que agora estão em database functions/triggers

**Ordem sugerida de integração:**
1. `usuarios` + `auth` (base de tudo)
2. `especialistas` (dependência de clientes/contratos)
3. `tipos_produto`, `centros_custo`, `planos_conta` (cadastros simples)
4. `clientes` + `empresas` + `socios` (normalização)
5. `contratos` + divisões (complexo)
6. `parcelas` / financeiro (mais complexo)
7. `tarefas` + comentários + histórico
8. `dashboard` (agregações)
9. `log` (access + audit)

**Riscos:**
- Período de coexistência onde parte usa API e parte ainda acessa Supabase direto
- Regressões visuais por diferença no formato de resposta

**Dependências:** Fase 3 (pelo menos os módulos que estão sendo integrados)

---

### Fase 5 — Remoção dos mocks e dados seed

**Objetivo:** Eliminar `seedDemoData()`, arrays globais e todo código de demonstração.

**Entregáveis:**
- Remoção de `seed.js` e `demo-store.js`
- `state.js` passa a exportar apenas declarações vazias (arrays inicializados pela API)
- Login autentica contra a API (não mais contra array local)
- Criação de script de seed para ambiente de desenvolvimento/staging
- Tela de setup inicial (primeiro admin, dados básicos)

**Riscos:**
- Esquecer algum `Array.find()` ou `Array.filter()` que dependia dos dados em memória
- Front-end quebrar por ausência de dados que antes eram garantidos pelo seed

**Dependências:** Fase 4 completa para todos os módulos

---

### Fase 6 — Testes e validações

**Objetivo:** Garantir paridade funcional e integridade após a migração.

**Entregáveis:**
- Testes de integração para cada endpoint da API
- Testes de regressão para os fluxos críticos:
  - Criar contrato → gerar parcelas → baixa parcial → estorno
  - Criar cliente com empresas → editar → deletar (cascata)
  - Replicar tarefa → comentar → concluir
  - Login → first login → trocar senha → relogin
- Teste de concorrência (dois usuários simultâneos)
- Teste de performance com volume realista (500+ clientes, 5000+ parcelas)
- Validação de segurança (OWASP top 10 no mínimo)
- Teste de migração de dados reais (se aplicável)

**Riscos:**
- Descobrir bugs de concorrência que não existiam no modelo single-user
- Performance de queries de dashboard com volume real

**Dependências:** Fases 4 e 5

---

## 7. Prioridade de Implementação

### 7.1 Por onde começar

**Começar por `usuarios` + autenticação (Supabase Auth).** Razões:
1. É pré-requisito para RLS em todos os outros módulos (policies dependem de `auth.jwt()`)
2. Resolve o problema crítico de senhas em texto puro
3. Estabelece o padrão de sessão e JWT para toda a aplicação
4. Supabase Auth é simples de configurar e já oferece bcrypt, refresh token e session management

### 7.2 Ordem lógica entre módulos

```
CAMADA 1 — Infraestrutura (crítico)
├── Supabase Auth + usuarios (JWT, bcrypt nativo, sessão)
├── RLS em todas as tabelas (policies por perfil)
├── especialistas (simples, muitas dependências downstream)
└── audit_log (trigger genérico, funciona desde o início)

CAMADA 2 — Cadastros auxiliares (simples, desbloqueia financeiro)
├── tipos_produto
├── centros_custo
└── planos_conta

CAMADA 3 — Domínio core (complexo — database functions)
├── clientes + empresas + socios (normalização)
├── contratos + contrato_especialistas + contrato_divisoes
│   └── fn_gerar_parcelas_contrato
└── parcelas (fn_baixa_parcela, fn_estorno, fn_rateio)

CAMADA 4 — Operacional
├── tarefas + comentários + histórico (fn_replicar_tarefa)
└── access_log

CAMADA 5 — Analítico
└── dashboard (fn_dashboard_resumo, views materializadas)
```

### 7.3 Áreas mais críticas

1. **Financeiro (parcelas)** — maior volume de dados, regras mais complexas, impacto financeiro direto
2. **Contratos** — divisão por especialista/empresa é a lógica mais intrincada do sistema
3. **Autenticação** — segurança é inegociável; senhas em texto puro é vulnerabilidade grave

---

## 8. Estrutura Recomendada de Back-End

### 8.1 Stack: Supabase-first

**Abordagem: Supabase como back-end principal, sem servidor próprio.**

O Supabase já é usado no projeto e oferece tudo que um back-end tradicional faria, mas com menos infraestrutura para manter:

| Recurso Supabase | Substitui |
|---|---|
| **Supabase Auth** | Login customizado em `auth.js`, senhas em texto puro |
| **Row Level Security (RLS)** | Middleware de autorização, RBAC por rota |
| **Database Functions (plpgsql)** | Controllers + Services (regras de negócio) |
| **Triggers** | Observers, audit middleware |
| **Views / Views Materializadas** | Endpoints de agregação, dashboard |
| **Supabase Storage** | Upload de PDFs e imagens (base64 → URLs assinadas) |
| **Edge Functions (Deno/TypeScript)** | Endpoints customizados para lógica que extrapola SQL |
| **Supabase Realtime** | Polling manual de dados (futuro: atualizações em tempo real) |

**Vantagens:**
- Sem servidor para hospedar, escalar ou manter
- Front-end já usa `supabase-js` — não precisa criar camada `api.js`
- RLS garante segurança no nível de cada linha do banco, impossível de burlar pelo DevTools
- Database functions rodam dentro da transaction do PostgreSQL — atomicidade garantida
- Edge Functions para os poucos casos que precisam de runtime JS/TS

**Quando usar cada recurso:**

| Cenário | Recurso |
|---|---|
| CRUD simples (criar especialista, listar tipos) | `sb.from('tabela')` + RLS |
| Operação com lógica de negócio (baixa parcial, gerar parcelas) | `sb.rpc('fn_nome', params)` — database function |
| Cálculo automático (updated_at, status atrasado, audit log) | Trigger no PostgreSQL |
| Status derivado (contrato ativo/expirando, parcela atrasada) | View com `CASE WHEN` |
| Métricas pesadas (dashboard, ranking) | View materializada + refresh periódico |
| Upload de arquivos (PDFs de contrato, imagens) | Supabase Storage com policies |
| Notificação por e-mail, integração externa | Edge Function (Deno/TS) |
| Geração de PDF server-side | Edge Function com puppeteer/jspdf |

### 8.2 Organização no Supabase

```
supabase/
├── migrations/
│   ├── 001_enums.sql                    ← Enums PostgreSQL
│   ├── 002_tabelas_base.sql             ← usuarios, especialistas, tipos_produto
│   ├── 003_tabelas_clientes.sql         ← clientes, empresas, socios
│   ├── 004_tabelas_contratos.sql        ← contratos, contrato_especialistas, contrato_divisoes
│   ├── 005_tabelas_financeiro.sql       ← parcelas
│   ├── 006_tabelas_tarefas.sql          ← tarefas, tarefa_comentarios, tarefa_historico
│   ├── 007_tabelas_log.sql              ← access_log, audit_log
│   ├── 008_indices.sql                  ← Índices otimizados
│   ├── 009_rls_policies.sql             ← Row Level Security para todas as tabelas
│   ├── 010_triggers.sql                 ← Triggers (audit, updated_at, derivações)
│   ├── 011_views.sql                    ← Views e views materializadas
│   └── 012_seed.sql                     ← Dados iniciais (admin, permissões, enums)
├── functions/
│   ├── fn_baixa_parcela.sql             ← Baixa total/parcial com parcela-resto
│   ├── fn_estorno_parcela.sql           ← Estorno recursivo
│   ├── fn_gerar_parcelas_contrato.sql   ← Geração de parcelas a partir de contrato
│   ├── fn_rateio_empresa.sql            ← Distribuição de valor entre empresas
│   ├── fn_replicar_tarefa.sql           ← Replicação com datas calculadas
│   ├── fn_deletar_cliente.sql           ← Cascata atômica
│   ├── fn_dashboard_resumo.sql          ← Métricas agregadas em JSON
│   └── fn_split_amount_evenly.sql       ← Distribuição de centavos (replica splitAmountEvenly)
└── edge-functions/
    ├── send-notification/index.ts       ← Envio de e-mail/push
    ├── generate-pdf/index.ts            ← Geração de relatório PDF
    └── webhook-auth/index.ts            ← Hook de primeiro login / troca de senha
```

### 8.3 Exemplo: database function para baixa parcial

```sql
CREATE OR REPLACE FUNCTION fn_baixa_parcela(
  p_parcela_id INT,
  p_valor_pago DECIMAL(12,2),
  p_forma_pgto TEXT,
  p_data_pgto DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_parcela parcelas%ROWTYPE;
  v_saldo DECIMAL(12,2);
  v_nova_id INT;
BEGIN
  SELECT * INTO v_parcela FROM parcelas WHERE id = p_parcela_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parcela % não encontrada', p_parcela_id;
  END IF;

  IF v_parcela.status IN ('pago', 'pago_parcial') THEN
    RAISE EXCEPTION 'Parcela já possui pagamento registrado';
  END IF;

  v_saldo := v_parcela.valor - p_valor_pago;

  IF v_saldo <= 0.01 THEN
    -- Baixa total
    UPDATE parcelas SET
      status = 'pago',
      valor_pago = p_valor_pago,
      forma_pgto = p_forma_pgto,
      data_pagamento = p_data_pgto,
      updated_at = NOW()
    WHERE id = p_parcela_id;
  ELSE
    -- Baixa parcial: atualiza original + cria parcela-resto
    UPDATE parcelas SET
      status = 'pago_parcial',
      valor_pago = p_valor_pago,
      forma_pgto = p_forma_pgto,
      data_pagamento = p_data_pgto,
      updated_at = NOW()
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
$$;
```

**Chamada no front-end:**
```javascript
const { data, error } = await sb.rpc('fn_baixa_parcela', {
  p_parcela_id: parcelaId,
  p_valor_pago: valorPago,
  p_forma_pgto: formaPgto,
  p_data_pgto: dataPgto
});
```

### 8.4 Exemplo: RLS policy

```sql
-- Especialista só vê suas próprias tarefas
CREATE POLICY "Especialistas veem próprias tarefas"
  ON tarefas FOR SELECT
  USING (
    (auth.jwt() ->> 'perfil') IN ('admin', 'gestor')
    OR responsavel_id = (auth.jwt() ->> 'especialista_id')::int
  );

-- Apenas admin pode gerenciar usuários
CREATE POLICY "Apenas admin gerencia usuarios"
  ON usuarios FOR ALL
  USING ((auth.jwt() ->> 'perfil') = 'admin');
```

### 8.5 Boas práticas

| Área | Prática |
|---|---|
| **Autenticação** | Supabase Auth com confirmação de e-mail, bcrypt nativo, refresh token automático |
| **Autorização** | RLS habilitado em **todas** as tabelas — sem exceção. Policies por perfil via `auth.jwt()` |
| **Validação** | CHECK constraints no banco + validação básica no front (UX). O banco é a autoridade |
| **Logs de auditoria** | Trigger genérico `trg_audit_log` que captura `OLD`/`NEW` em JSONB |
| **Transações** | Database functions com `BEGIN...EXCEPTION...END` para operações compostas |
| **Rate limiting** | Supabase tem rate limiting nativo por projeto. Para rotas sensíveis, usar Edge Functions com controle adicional |
| **CORS** | Configurado automaticamente pelo Supabase |
| **Storage** | Policies de storage por usuário/perfil, URLs assinadas com expiração |

---

## 9. Contrato de Integração Front-End x Supabase

### 9.1 Cliente Supabase (já existente)

O front-end já usa o `supabase-js`. A diferença é que agora as chamadas passam por **RLS** e operações complexas usam **RPCs**:

```javascript
// CRUD simples — protegido por RLS
const { data, error } = await sb.from('clientes').select('*, empresas(*), socios(*)').eq('id', clienteId);

// Operação com lógica de negócio — database function
const { data, error } = await sb.rpc('fn_baixa_parcela', {
  p_parcela_id: parcelaId,
  p_valor_pago: valorPago,
  p_forma_pgto: 'pix',
  p_data_pgto: '2026-04-16'
});

// Autenticação — Supabase Auth
const { data, error } = await sb.auth.signInWithPassword({ email, password });

// Upload de arquivo — Supabase Storage
const { data, error } = await sb.storage.from('contratos').upload(`${contratoId}/contrato.pdf`, file);
```

### 9.2 Padrão de chamadas por tipo de operação

| Operação | Método | Exemplo |
|---|---|---|
| Listar com filtros | `sb.from('tabela').select().eq().order()` | `sb.from('parcelas').select().eq('tipo_movimento','recebimento').gte('vencimento','2026-04-01')` |
| Detalhe com joins | `sb.from('tabela').select('*, rel(*)')` | `sb.from('clientes').select('*, empresas(*), socios(*)').eq('id', id)` |
| Criar registro simples | `sb.from('tabela').insert()` | `sb.from('especialistas').insert({ nome, cargo, email })` |
| Atualizar registro | `sb.from('tabela').update().eq()` | `sb.from('tarefas').update({ status: 'concluida' }).eq('id', id)` |
| Deletar registro | `sb.from('tabela').delete().eq()` | `sb.from('tipos_produto').delete().eq('id', id)` |
| Lógica de negócio | `sb.rpc('fn_nome', params)` | `sb.rpc('fn_gerar_parcelas_contrato', { p_contrato_id: id })` |
| Dashboard | `sb.rpc('fn_dashboard_resumo', params)` | `sb.rpc('fn_dashboard_resumo', { p_de: '2026-04-01', p_ate: '2026-04-30' })` |
| Login | `sb.auth.signInWithPassword()` | `sb.auth.signInWithPassword({ email, password })` |
| Logout | `sb.auth.signOut()` | `sb.auth.signOut()` |
| Trocar senha | `sb.auth.updateUser()` | `sb.auth.updateUser({ password: novaSenha })` |
| Upload | `sb.storage.from('bucket').upload()` | `sb.storage.from('contratos').upload(path, file)` |

### 9.3 Database functions disponíveis (RPCs)

| Função | Parâmetros | Retorno | Descrição |
|---|---|---|---|
| `fn_baixa_parcela` | `(p_parcela_id, p_valor_pago, p_forma_pgto, p_data_pgto)` | `{ ok, parcela_id, parcela_resto_id, saldo }` | Baixa total ou parcial |
| `fn_estorno_parcela` | `(p_parcela_id)` | `{ ok, parcelas_removidas }` | Estorna pagamento e remove parcelas-resto |
| `fn_gerar_parcelas_contrato` | `(p_contrato_id)` | `{ ok, parcelas_criadas }` | Gera parcelas a partir dos dados do contrato |
| `fn_replicar_tarefa` | `(p_tarefa_id, p_modo, p_quantidade, p_data_inicio)` | `{ ok, tarefas_criadas }` | Replica tarefa com datas calculadas |
| `fn_deletar_cliente` | `(p_cliente_id)` | `{ ok }` | Cascata atômica (contratos + parcelas + empresas + sócios) |
| `fn_rateio_empresa` | `(p_parcela_id, p_empresas)` | `{ ok }` | Distribui valor entre empresas com validação |
| `fn_dashboard_resumo` | `(p_de, p_ate)` | JSONB com métricas | Retorna todas as métricas agregadas do dashboard |

### 9.4 Filtros e paginação

```javascript
// Paginação
const { data, count } = await sb
  .from('parcelas')
  .select('*', { count: 'exact' })
  .eq('tipo_movimento', 'recebimento')
  .eq('status', 'pendente')
  .gte('vencimento', '2026-04-01')
  .lte('vencimento', '2026-04-30')
  .order('vencimento', { ascending: true })
  .range(0, 49); // página 1, 50 por página
```

### 9.5 Tratamento no front

| Estado | Comportamento |
|---|---|
| **Loading** | Exibir skeleton ou spinner no container do conteúdo |
| **`error` retornado** | Toast vermelho com `error.message`. Se `error.code === 'PGRST301'`, redirecionar para login |
| **Erro de RLS (sem dados)** | Dados retornam vazios — tratar como "sem permissão" e exibir empty state adequado |
| **Erro de function** | `error.message` contém a mensagem do `RAISE EXCEPTION` — exibir no toast |
| **Lista vazia** | Manter os empty states já existentes (ex: `tarefa-report-empty`) |
| **Paginação** | Usar `count: 'exact'` + `range()` para controle de páginas |
| **Sessão expirada** | `sb.auth.onAuthStateChange()` listener para redirecionar ao login |

---

## 10. Plano de Dashboard e Métricas

### 10.1 Diagnóstico atual

O `dashboard.js` atual é um **motor de agregação puro** que lê de 6 arrays globais (`clientes`, `contratos`, `parcelas`, `tarefas`, `especialistas`, `tiposProduto`) e calcula:

- Faturamento (soma de valores de parcelas recebidas)
- Recebido vs. Em atraso vs. Pendente
- Contratos ativos, expirando, encerrados
- Tarefas pendentes, atrasadas, concluídas hoje
- Aniversariantes do mês/dia
- KPIs por especialista (carteira, clientes, empresas)

### 10.2 Separação: tempo real vs. cacheado

| Métrica | Estratégia | Justificativa |
|---|---|---|
| **Total faturado no período** | Query em tempo real | Valor muda a cada baixa |
| **Parcelas em atraso** | Query em tempo real | Muda com o passar dos dias |
| **Tarefas pendentes/atrasadas** | Query em tempo real | Muda com interações |
| **Contratos por status** | Cache curto (5-10 min) | Muda raramente dentro do dia |
| **Aniversariantes do mês** | Cache longo (1 dia) | Muda apenas na virada do mês |
| **Ticket médio de contratos** | Cache curto (5-10 min) | Muda com novos contratos |
| **Ranking de especialistas** | Cache médio (15-30 min) | Depende de vários cálculos |

### 10.3 Estrutura: database function + view materializada

O dashboard será servido por uma **database function** que retorna um JSON consolidado:

```sql
-- Chamada no front:
-- const { data } = await sb.rpc('fn_dashboard_resumo', { p_de: '2026-04-01', p_ate: '2026-04-30' });
```

Resposta sugerida:

```json
{
  "financeiro": {
    "faturamento": 45000.00,
    "recebido": 32000.00,
    "em_atraso": 8000.00,
    "pendente": 5000.00,
    "total_parcelas": 48,
    "parcelas_pagas": 32,
    "parcelas_atrasadas": 6,
    "parcelas_pendentes": 10
  },
  "contratos": {
    "ativos": 12,
    "expirando": 2,
    "encerrados": 3,
    "valor_carteira": 156000.00,
    "ticket_medio": 9000.00
  },
  "tarefas": {
    "total": 25,
    "pendentes": 10,
    "em_andamento": 8,
    "atrasadas": 3,
    "concluidas_hoje": 4
  },
  "aniversariantes": {
    "mes": [{ "id": 1, "nome": "João", "data": "15/04" }],
    "hoje": []
  },
  "alertas": [
    { "tipo": "contrato_expirando", "mensagem": "2 contratos vencem em 10 dias" },
    { "tipo": "parcelas_atrasadas", "mensagem": "6 parcelas em atraso totalizando R$ 8.000" }
  ]
}
```

### 10.4 Otimização recomendada

- **Views materializadas** no PostgreSQL para métricas pesadas (ranking de especialistas, faturamento mensal histórico)
- **Refresh periódico** via `pg_cron` (extensão do Supabase) a cada 15 min ou sob demanda via `REFRESH MATERIALIZED VIEW CONCURRENTLY`
- **Índices compostos** nas parcelas: `(tipo_movimento, status, vencimento)` e `(cliente_id, tipo_movimento)`
- A database function `fn_dashboard_resumo` combina dados da view materializada com queries em tempo real para métricas que mudam frequentemente

---

## 11. Segurança e Governança dos Dados

### 11.1 Permissões por perfil de usuário

| Recurso | Admin | Gestor | Especialista |
|---|---|---|---|
| Dashboard | ✅ Completo | ✅ Completo | ✅ Apenas próprios dados |
| Clientes | ✅ CRUD | ✅ CRUD | ✅ Leitura (própria carteira) |
| Contratos | ✅ CRUD | ✅ CRUD | ✅ Leitura (própria carteira) |
| Financeiro | ✅ CRUD + Estorno | ✅ CRUD | ❌ |
| Tarefas | ✅ Todas | ✅ Todas | ✅ Apenas próprias |
| Especialistas | ✅ CRUD | ✅ Leitura | ❌ |
| Usuários | ✅ CRUD | ❌ | ❌ |
| Log de acesso | ✅ | ❌ | ❌ |
| Serviços | ✅ CRUD | ✅ CRUD | ❌ |
| Centros/Planos | ✅ CRUD | ✅ CRUD | ❌ |

**Implementação:** Row Level Security (RLS) com policies por tabela. O perfil e `especialista_id` são extraídos do JWT via `auth.jwt()`. O front-end não precisa filtrar — o banco retorna apenas dados permitidos.

### 11.2 Rastreabilidade

- **Access log:** Cada login registra `usuario_id`, `ip`, `user_agent`, `timestamp`
- **Audit log:** Cada operação CRUD registra `usuario_id`, `acao`, `tabela`, `registro_id`, `dados_antes`, `dados_depois`, `timestamp`
- **Retenção:** Manter audit log por no mínimo 2 anos
- **Consulta:** Endpoint filtrado por tabela, usuário, período e tipo de ação

### 11.3 Integridade dos dados

| Mecanismo | Implementação |
|---|---|
| Chaves estrangeiras | `ON DELETE CASCADE` para dados subordinados, `ON DELETE RESTRICT` para referências protegidas (centros de custo com parcelas) |
| Transações | Database functions com `BEGIN...EXCEPTION...END` para operações compostas |
| Constraints | `UNIQUE`, `CHECK`, `NOT NULL` conforme modelagem da seção 4 |
| Enums | Tipos PostgreSQL para status, formas de pagamento, perfis |
| Validação dupla | Front (UX) + banco (constraints + CHECK + functions). O banco é mandatório |
| RLS | Garante que mesmo chamadas diretas ao Supabase respeitam permissões |

### 11.4 Cuidados com LGPD

| Dado sensível | Medida |
|---|---|
| CPF/CNPJ de clientes e sócios | Criptografia em repouso (AES-256 no nível da aplicação ou TDE no banco) |
| E-mails e telefones | Acesso controlado por permissão — não retornar em listagens sem necessidade |
| Senhas | bcrypt com custo ≥ 12, nunca retornar na API |
| Endereços | Criptografia ou mascaramento em logs |
| Fotos de perfil | Storage com acesso autenticado (URLs assinadas) |
| Logs de acesso | Retenção limitada, anonimização após período legal |
| **Direito ao esquecimento** | Endpoint de exclusão completa de dados pessoais com confirmação e registro no audit log |

---

## 12. Riscos Técnicos e Pontos de Atenção

### 12.1 Riscos da migração

| Risco | Probabilidade | Impacto | Mitigação |
|---|---|---|---|
| **Regressão funcional** — regra de negócio replicada incorretamente em plpgsql | Alta | Alto | Testes de integração comparando resultado front atual vs. database function para os mesmos inputs |
| **Inconsistência de dados na transição** — período onde parte dos dados usa RLS e parte não | Média | Alto | Migrar módulo a módulo, habilitar RLS por tabela após testar; feature flag por módulo |
| **Normalização de `empresas[]` e `socios[]`** — transformar arrays embutidos em tabelas pode gerar dados órfãos | Média | Médio | Script de migração com validação antes/depois; contar registros |
| **Perda de comentários de tarefas** — hoje estão só em memória, nunca foram persistidos | Certa | Baixo (dados atuais são demo) | Implementar persistência antes de ter dados reais |
| **Complexidade de debug em plpgsql** — mais difícil debugar que JS | Média | Médio | Logs via `RAISE NOTICE`, testes automatizados com pgTAP, ambientes de staging |
| **Performance do dashboard** — queries de agregação sobre tabelas grandes | Média | Médio | Views materializadas, refresh via pg_cron |
| **Quebra de PDF** — relatórios PDF hoje usam HTML inline no JS; podem divergir se dados mudarem de formato | Baixa | Baixo | Manter geração de HTML no front (consome dados do Supabase), ou migrar para Edge Function |
| **Concorrência** — dois usuários editando o mesmo registro simultaneamente | Média | Médio | `updated_at` com optimistic locking (check antes do update na database function) |
| **Migração de `esp_divs[]`** — estrutura aninhada complexa (especialista → empresas → valores) | Alta | Alto | Testar exaustivamente a migração com todos os cenários existentes |
| **Limites do Supabase** — rate limiting, tamanho de payload, cold start de Edge Functions | Baixa | Médio | Monitorar uso, otimizar queries, usar batch operations quando possível |

### 12.2 Pontos de atenção específicos

1. **`parcial_origem_id` em parcelas:** A cadeia de baixas parciais cria uma linked list. A API precisa tratar recursão ao estornar.
2. **`grupo_id = Date.now()`:** Funciona como agrupador de recorrência, mas não é uma FK. Manter como campo indexado, não normalizar.
3. **Timezone:** O front usa `America/Sao_Paulo` via `Intl.DateTimeFormat`. O back-end deve usar o mesmo timezone e armazenar tudo em UTC no banco com conversão explícita.
4. **`splitAmountEvenly()`:** Distribui centavos para evitar arredondamento. Replicar exatamente a mesma lógica no back.
5. **Base64 de PDFs e imagens:** Migrar para storage externo antes de ter volume. Base64 no banco relacional é anti-pattern.

---

## 13. Roadmap Resumido

```
FASE 1   ▸ Mapeamento e preparação
              │
FASE 2   ▸ Modelagem do banco (migrations, enums, constraints)
              │
FASE 3   ▸ Supabase: RLS, functions, triggers, views
              │
FASE 4   ▸ Integração gradual do front-end (módulo a módulo)
              │
FASE 5   ▸ Remoção de mocks e dados seed
              │
FASE 6   ▸ Testes e validações
```

| Fase | Marco |
|---|---|
| 1 | Documento de mapeamento completo (campos JS → colunas, regras de negócio catalogadas) |
| 2 | Schema SQL finalizado — migrations rodando no Supabase |
| 3 | Auth + RLS + database functions + triggers operacionais |
| 4 | Front-end consumindo Supabase com RLS e RPCs, módulo a módulo |
| 5 | `seed.js` e `demo-store.js` removidos, arrays globais alimentados pelo banco |
| 6 | Testes de integração, segurança e performance concluídos |

---

## 14. Conclusão

### Recomendação técnica

O projeto já possui uma base funcional sólida — a organização por módulos, a separação em `core/` e `areas/`, e o uso de Supabase indicam que a equipe pensou em escalabilidade desde o início. O principal problema é que **a lógica de negócio e os dados vivem no lugar errado** (navegador), o que compromete segurança, integridade e escalabilidade.

### Abordagem recomendada

**Migração Supabase-first por módulo**, sem reescrever o front-end e sem criar servidor back-end separado. O HTML/CSS/JS atual continua funcionando — o que muda é que as regras de negócio saem do JS do navegador para **database functions**, a autorização vai para **RLS**, e a autenticação migra para **Supabase Auth**.

Esta abordagem:
- **Não quebra** o sistema atual em nenhum momento — cada módulo migra independentemente
- **Mantém** toda a UX e lógica visual já construída
- **Elimina** a necessidade de hospedar/manter um servidor back-end separado
- **Resolve** os problemas de segurança (senhas, exposição de dados, autorização via RLS)
- **Habilita** multi-usuário real com concorrência e consistência
- **Garante** atomicidade em operações complexas (database functions rodam dentro de transactions do PostgreSQL)
- **Prepara** o sistema para crescer como CRM/ERP com centenas de clientes e milhares de transações

---

## 15. Próximos Passos Práticos

### Ações iniciais (Fase 1-2)

- [ ] **Instalar Supabase CLI** — `npm install -g supabase` para gerenciar migrations localmente
- [ ] **Escrever as migrations SQL** — começar pelas tabelas sem dependências: `especialistas`, `tipos_produto`, `centros_custo`, `planos_conta`
- [ ] **Criar enums PostgreSQL** — status, perfis, formas de pagamento, prioridades
- [ ] **Definir constraints** — FKs, UNIQUEs, CHECKs em todas as tabelas
- [ ] **Criar índices** — parcelas por vencimento, tarefas por responsável, etc.

### Ações intermediárias (Fase 3)

- [ ] **Migrar autenticação para Supabase Auth** — substituir login contra array local por `sb.auth.signInWithPassword()`
- [ ] **Configurar RLS em todas as tabelas** — policies por perfil (admin/gestor/especialista)
- [ ] **Implementar database functions** — começar por `fn_baixa_parcela` e `fn_gerar_parcelas_contrato`
- [ ] **Criar triggers** — `trg_audit_log`, `trg_updated_at`, `trg_data_conclusao`
- [ ] **Criar views** — `vw_parcelas_com_status`, `vw_contratos_status`
- [ ] **Configurar Supabase Storage** — bucket para PDFs de contrato e imagens de comentários

### Ações de integração (Fase 4-5)

- [ ] **Migrar `auth.js`** — trocar autenticação caseira por Supabase Auth
- [ ] **Normalizar `empresas[]` e `socios[]`** — criar migration + script de migração de dados
- [ ] **Substituir lógica de negócio por RPCs** — `settleParcelaPagamento()` → `sb.rpc('fn_baixa_parcela', ...)`, `syncContratoParcelas()` → `sb.rpc('fn_gerar_parcelas_contrato', ...)`, etc.
- [ ] **Persistir comentários de tarefas** — migrar `comentariosData` em memória para tabela `tarefa_comentarios`
- [ ] **Remover `seed.js`** e toda a lógica demo quando o Supabase estiver 100% integrado

### Ações finais (Fase 6)

- [ ] **Testes de integração** — validar paridade funcional de cada RPC vs. lógica JS original
- [ ] **Testes de RLS** — confirmar que especialista não acessa dados de outros
- [ ] **Testes de concorrência** — dois usuários simultâneos editando o mesmo registro
- [ ] **Teste de performance** — queries de dashboard com volume realista (500+ clientes, 5000+ parcelas)
- [ ] **Validação de segurança** — OWASP top 10

---

> **Suposições declaradas:**
> - O Supabase atual é usado como banco de persistência mas sem RLS, triggers ou functions configurados
> - Não há dados reais de produção significativos (o sistema está em fase de demonstração/MVP)
> - A equipe mantém o Supabase como plataforma — não há necessidade de servidor back-end separado
> - O front-end atual continuará sendo usado (não haverá reescrita com framework SPA)
> - O volume esperado de curto prazo é de até 500 clientes e 10.000 parcelas
> - Lógica de negócio que não cabe em SQL será tratada por Edge Functions (Deno/TypeScript)
