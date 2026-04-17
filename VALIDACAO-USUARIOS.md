# Validacao Final do Fluxo de Usuarios

Use este roteiro no ambiente atual para encerrar a validacao operacional do modulo de usuarios.

## Execucao realizada em 17/04/2026

Validacao executada com autenticacao de um admin real no projeto Supabase de producao atual.

Cenarios validados com sucesso por automacao de API:

- login com admin real;
- criacao de usuario comum com `first_login = true`;
- autenticacao do usuario criado;
- edicao de nome, permissoes e senha do usuario criado;
- autoedicao de um admin temporario com perda de permissao;
- exclusao do usuario comum;
- confirmacao de que o login do usuario excluido deixa de funcionar;
- confirmacao de que uma sessao antiga do usuario excluido deixa de encontrar vinculo interno em `usuarios`;
- limpeza final do admin temporario criado para o teste.

Pontos que a automacao nao validou visualmente na interface:

- reconstrucao imediata do menu lateral apos autoedicao;
- redirecionamento automatico para outra pagina permitida quando a pagina atual perde acesso;
- exibicao da mensagem visual de encerramento de sessao quando nenhuma pagina resta permitida;
- atualizacao visual do nome no topo apos autoedicao sem quebra de sessao.

Resultado atual: a validacao funcional do backend e da integracao Auth + `usuarios` foi concluida com sucesso. Os itens restantes acima sao apenas de comportamento visual da SPA, caso queira fazer uma conferencia manual final no navegador.

## Pre-condicao

- Entrar com um usuario `admin` valido.
- Abrir a tela de `Usuarios`.

## 1. Criacao de usuario

- Criar um novo usuario com e-mail inedito.
- Marcar `1o acesso = sim`.
- Definir um perfil e permissoes reduzidas.
- Salvar.
- Resultado esperado:
  - usuario aparece na grade;
  - nao ocorre erro generico;
  - o novo usuario consegue autenticar;
  - no primeiro login, o sistema exige redefinicao de senha.

## 2. Edicao de usuario comum

- Editar o usuario criado.
- Alterar nome, permissoes e, se quiser, senha.
- Salvar.
- Resultado esperado:
  - alteracoes persistem na grade apos recarga;
  - login com a nova senha funciona, se ela foi alterada;
  - nao fica divergencia entre tabela interna e Supabase Auth.

## 3. Exclusao de usuario

- Excluir o usuario criado.
- Resultado esperado:
  - usuario some da grade;
  - login deixa de funcionar;
  - se a sessao do usuario excluido estiver aberta em outro navegador/aba, ela cai ao focar a aba ou recarregar.

## 4. Autoedicao com perda de permissao

- Logado como admin, edite o proprio usuario.
- Remova pelo menos uma pagina que esteja disponivel no menu atual.
- Salve.
- Resultado esperado:
  - o menu lateral e reconstruido na hora;
  - se a pagina atual deixou de ser permitida, o sistema troca para uma pagina ainda permitida;
  - se nenhuma pagina ficar permitida, a sessao e encerrada com mensagem clara.

## 5. Autoedicao sem quebrar sessao

- Ainda logado como admin, altere apenas nome e/ou senha do proprio usuario.
- Resultado esperado:
  - sessao continua valida;
  - nome atualizado aparece no topo;
  - nova senha funciona no proximo login.

## 6. Usuario removido do vinculo interno

- Se houver algum caso legado/orfao, tente editar pela tela.
- Resultado esperado:
  - ou o vinculo com Auth e recuperado automaticamente por e-mail;
  - ou a tela exibe erro claro orientando excluir e recriar.

## Criterio de encerramento

Considere o fluxo de usuarios encerrado quando os 6 cenarios acima passarem sem erro de console, sem alerta generico inesperado e sem inconsistencias visiveis entre login, grade e permissoes.