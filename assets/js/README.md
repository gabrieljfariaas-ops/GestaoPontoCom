# Estrutura JS

## core
- `demo-store.js`: mock do Supabase e persistência demo em memória
- `state.js`: estados globais e constantes compartilhadas
- `seed.js`: dados iniciais de demonstração
- `init.js`: bootstrap inicial da aplicação
- `utils.js`: funções utilitárias globais
- `auth.js`: login, logout e estado da sidebar
- `nav.js`: navegação principal da barra lateral
- `helpers.js`: combos e helpers reutilizados entre áreas
- `notifications.js`: sino e painel de notificações

## areas
- `dashboard.js`: dashboard principal e filtros de período
- `clientes.js`: listagem, modal e detalhe de clientes
- `contratos.js`: contratos, colunas e modal de contrato
- `financeiro.js`: parcelas, timeline e lançamentos
- `tarefas.js`: tarefas, comentários, imagens e filtros
- `servicos.js`: serviços
- `especialistas.js`: especialistas e carteira
- `usuarios.js`: usuários e permissões
- `log.js`: log de acesso
