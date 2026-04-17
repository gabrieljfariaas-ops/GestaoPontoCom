# admin-users

Edge Function para criação, edição e exclusão segura de usuários do sistema.

## O que ela faz

- cria usuário no Supabase Auth
- cria ou atualiza o registro correspondente na tabela `usuarios`
- sincroniza `perfil`, `usuario_id` e `especialista_id` no `user_metadata`
- remove usuário do Auth de forma segura

## Como publicar

1. Instale a CLI do Supabase.
2. Faça login:

```bash
supabase login
```

3. Vincule este projeto ao seu projeto remoto:

```bash
supabase link --project-ref fzhjfyrdiifyagzdsavd
```

4. Cadastre o segredo da service role:

```bash
supabase secrets set SUPABASE_SERVICE_ROLE_KEY="SUA_SERVICE_ROLE_KEY"
```

5. Cadastre também a anon key, porque a função usa o token do usuário logado para confirmar que ele é admin:

```bash
supabase secrets set SUPABASE_ANON_KEY="SUA_ANON_KEY"
```

6. Publique a função:

```bash
supabase functions deploy admin-users
```

## Como testar

Depois da publicação, abra o app, entre com um usuário admin e teste a tela de usuários.

## Observação

Se você alterar o próprio `perfil` ou `especialista_id`, o token atual pode continuar com os metadados antigos até novo login.