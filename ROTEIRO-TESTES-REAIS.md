# Roteiro Minimo de Testes Reais

Objetivo: validar rapidamente os fluxos mais criticos antes de colocar o sistema para uso real.

## Como usar

- Execute os testes na ordem abaixo.
- Se um teste falhar, anote:
  - tela;
  - acao executada;
  - mensagem exibida;
  - comportamento esperado;
  - se houve erro no console.
- Se todos os testes passarem, considere a migracao pronta para operacao assistida.

## Pre-condicoes

- Ter um usuario `admin` valido.
- Ter pelo menos:
  - 1 cliente com empresa cadastrada;
  - 1 especialista ativo;
  - 1 servico, 1 centro de custo e 1 plano de conta cadastrados;
  - 1 usuario comum para teste de permissao.

## Bloco 1. Login e sessao

### 1.1 Login admin

- Entrar com usuario admin.
- Confirmar:
  - sistema abre sem erro;
  - menu lateral carrega;
  - nome do usuario aparece corretamente.

### 1.2 Logout e novo login

- Sair do sistema.
- Entrar novamente.
- Confirmar:
  - sessao restaura corretamente;
  - nenhuma tela quebra ao recarregar a pagina.

## Bloco 2. Usuarios

### 2.1 Criar usuario

- Criar um usuario com permissoes reduzidas.
- Confirmar:
  - usuario aparece na grade;
  - login funciona;
  - primeiro acesso pede redefinicao de senha, se marcado.

### 2.2 Editar usuario

- Alterar nome e senha do usuario criado.
- Confirmar:
  - grade reflete os dados novos;
  - nova senha funciona.

### 2.3 Excluir usuario

- Excluir o usuario criado.
- Confirmar:
  - usuario some da grade;
  - login deixa de funcionar.

## Bloco 3. Clientes

### 3.1 Criar cliente

- Criar um cliente com pelo menos 1 empresa.
- Confirmar:
  - cliente aparece na listagem;
  - empresas aparecem vinculadas.

### 3.2 Editar cliente

- Alterar dados do cliente.
- Confirmar:
  - recarga mantem os dados alterados.

## Bloco 4. Contratos

### 4.1 Criar contrato

- Criar contrato para um cliente com:
  - valor;
  - entrada, se aplicavel;
  - parcelas;
  - especialista;
  - empresa;
  - divisao preenchida corretamente.
- Confirmar:
  - contrato aparece na grade;
  - valores e empresas aparecem corretamente;
  - se escolher gerar parcelas, elas aparecem no financeiro.

### 4.2 Editar contrato

- Alterar valor, parcelas ou divisao.
- Confirmar:
  - contrato atualiza sem inconsistencias;
  - parcelas acompanham, se voce optou por atualizar.

### 4.3 Excluir contrato

- Excluir o contrato criado.
- Confirmar:
  - contrato some da grade;
  - parcelas vinculadas deixam de aparecer no financeiro.

## Bloco 5. Financeiro

### 5.1 Baixa de parcela

- Dar baixa total em uma parcela.
- Confirmar:
  - status muda corretamente;
  - dashboard reflete o recebimento.

### 5.2 Estorno

- Estornar a baixa feita.
- Confirmar:
  - parcela volta ao status anterior;
  - dashboard reflete o estorno.

### 5.3 Lancamento manual

- Criar um lancamento manual.
- Confirmar:
  - aparece no financeiro;
  - pode ser editado e excluido.

## Bloco 6. Tarefas

### 6.1 Criar tarefa

- Criar tarefa vinculada a cliente e empresa.
- Confirmar:
  - aparece no board;
  - responsavel correto;
  - status inicial correto.

### 6.2 Mover status

- Arrastar a tarefa para outra coluna.
- Confirmar:
  - status atualiza;
  - apos recarregar, continua na coluna correta.

### 6.3 Replicar tarefa

- Replicar uma tarefa.
- Confirmar:
  - novas tarefas sao criadas;
  - datas e responsavel ficam corretos.

### 6.4 Comentario

- Adicionar comentario em uma tarefa.
- Confirmar:
  - comentario aparece no historico;
  - sem erro de salvamento.

## Bloco 7. Dashboard, log e especialistas

### 7.1 Dashboard

- Abrir dashboard.
- Confirmar:
  - cards carregam;
  - nao ha erro visivel;
  - numeros parecem coerentes com financeiro e contratos.

### 7.2 Log de acessos

- Abrir tela de log.
- Confirmar:
  - filtros funcionam;
  - agrupamento carrega sem erro.

### 7.3 Carteira de especialistas

- Abrir tela de especialistas.
- Consultar a carteira de um especialista.
- Confirmar:
  - resumo carrega;
  - detalhe abre sem erro.

## Criterio objetivo para liberar testes assistidos

Pode seguir para uso real assistido se:

- login, usuarios, contratos, financeiro e tarefas passarem;
- nao houver erro bloqueante no console;
- os dados persistirem apos recarregar a pagina;
- permissoes de usuario se comportarem como esperado.

## Se quiser reduzir ainda mais

Se o tempo estiver muito curto, execute apenas estes 6 testes:

1. login admin;
2. criar usuario e testar login;
3. criar contrato com parcelas;
4. baixar e estornar uma parcela;
5. criar tarefa e arrastar de coluna;
6. abrir dashboard e log.
