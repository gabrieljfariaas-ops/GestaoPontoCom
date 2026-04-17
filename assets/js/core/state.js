// ══════════════════════════════════
// CACHE LOCAL
// ══════════════════════════════════
let usuarios=[], especialistas=[], clientes=[], contratos=[], parcelas=[], tarefas=[], tiposProduto=[], centrosCusto=[], planosConta=[];
let currentUser=null, finPeriod='mes', pendingFirst=null;
let sidebarCollapsed=false;
const PHASES=['Onboarding','Diagnóstico','Planejamento','Implementação','Acompanhamento','Encerramento'];
const ALL_PERMS=['dashboard','clientes','contratos','financeiro','tarefas','servicos','centroscusto','planosconta','especialistas','usuarios','log'];
const PERM_LABELS={dashboard:'Dashboard',clientes:'Clientes',contratos:'Contratos',financeiro:'Financeiro',tarefas:'Tarefas',servicos:'Serviços',centroscusto:'Centros de Custo',planosconta:'Planos de Conta',especialistas:'Especialistas',usuarios:'Usuários',log:'Log de Acesso'};
const DEF_PERMS={admin:ALL_PERMS,gestor:['dashboard','clientes','contratos','financeiro','tarefas','servicos','centroscusto','planosconta','especialistas'],especialista:['dashboard','clientes','contratos','tarefas']};

