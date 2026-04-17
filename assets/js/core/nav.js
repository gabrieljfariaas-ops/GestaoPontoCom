// ══════════════════════════════════
// NAV
// ══════════════════════════════════
const NAV_ITEMS=[
  {id:'dashboard',icon:'📊',label:'Dashboard'},
  {id:'contratos',icon:'📋',label:'Contratos'},
  {id:'tarefas',icon:'✅',label:'Tarefas'},
  {id:'log',icon:'🕓',label:'Log de Acesso'}
];
const NAV_FINANCEIRO={
  id:'financeiro-group',
  icon:'💰',
  label:'Financeiro',
  children:[
    {id:'financeiro',icon:'💳',label:'Lançamentos'},
    {id:'centroscusto',icon:'🏛️',label:'Centros de Custo'},
    {id:'planosconta',icon:'🧾',label:'Planos de Conta'}
  ]
};
const NAV_CADASTROS={
  id:'cadastros',
  icon:'🗂️',
  label:'Cadastros',
  children:[
    {id:'clientes',icon:'👥',label:'Clientes'},
    {id:'servicos',icon:'🏷️',label:'Serviços'},
    {id:'especialistas',icon:'🧑‍💼',label:'Especialistas'},
    {id:'usuarios',icon:'🔐',label:'Usuários'}
  ]
};
let currentPage='dashboard';
const NAV_GROUPS=[NAV_FINANCEIRO,NAV_CADASTROS];
let navGroupOpenState=Object.fromEntries(NAV_GROUPS.map(group=>[
  group.id,
  localStorage.getItem(`gestaopro-nav-${group.id}-open`)!=='0'
]));

function isGroupPage(group,pageId){
  return group.children.some(item=>item.id===pageId);
}
function buildNavItem(item,{sub=false}={}){
  const cls=sub?'nav-item nav-subitem':'nav-item';
  const active=currentPage===item.id?' active':'';
  return`<div class="${cls}${active}" id="nav-${item.id}" onclick="goPage('${item.id}')" title="${item.label}"><span class="nav-icon">${item.icon}</span><span class="nav-label">${item.label}</span></div>`;
}
function buildNavGroup(group,items){
  if(!items.length)return'';
  const groupActive=isGroupPage(group,currentPage);
  const expanded=items.length&&(groupActive||navGroupOpenState[group.id]);
  return`
    <div class="nav-group ${groupActive?'active':''} ${expanded?'open':''}" id="nav-group-${group.id}">
      <button class="nav-group-toggle" type="button" onclick="toggleNavGroup('${group.id}')" title="${group.label}">
        <span class="nav-group-main"><span class="nav-icon">${group.icon}</span><span class="nav-label">${group.label}</span></span>
        <span class="nav-group-caret">▾</span>
      </button>
      <div class="nav-group-items" style="display:${expanded?'block':'none'}">${items.map(item=>buildNavItem(item,{sub:true})).join('')}</div>
    </div>
  `;
}
function buildNav(){
  const perms=currentUser.perms||[];
  const mainItems=NAV_ITEMS.filter(item=>perms.includes(item.id));
  const financeItems=NAV_FINANCEIRO.children.filter(item=>perms.includes(item.id));
  const cadastroItems=NAV_CADASTROS.children.filter(item=>perms.includes(item.id));
  const parts=[];
  mainItems.filter(item=>item.id!=='log').forEach(item=>parts.push(buildNavItem(item)));
  parts.push(buildNavGroup(NAV_FINANCEIRO,financeItems));
  parts.push(buildNavGroup(NAV_CADASTROS,cadastroItems));
  mainItems.filter(item=>item.id==='log').forEach(item=>parts.push(buildNavItem(item)));
  document.getElementById('sidebarNav').innerHTML=parts.join('');
}
function getFirstAccessiblePage(preferredPage=currentPage){
  const perms=currentUser?.perms||[];
  if(preferredPage&&perms.includes(preferredPage))return preferredPage;
  const orderedPages=[
    ...NAV_ITEMS.filter(item=>item.id!=='log'),
    ...NAV_FINANCEIRO.children,
    ...NAV_CADASTROS.children,
    ...NAV_ITEMS.filter(item=>item.id==='log')
  ];
  return orderedPages.find(item=>perms.includes(item.id))?.id||null;
}
function refreshNavigationForCurrentUser(preferredPage=currentPage){
  buildNav();
  const targetPage=getFirstAccessiblePage(preferredPage);
  if(!targetPage)return null;
  if(targetPage!==currentPage){
    goPage(targetPage);
    return targetPage;
  }
  ({dashboard:renderDashboard,clientes:renderClientes,contratos:renderContratos,financeiro:renderFinanceiro,tarefas:renderTarefas,servicos:renderServicos,centroscusto:renderCentrosCusto,planosconta:renderPlanosConta,especialistas:renderEspecialistas,usuarios:renderUsuarios,log:renderLog})[targetPage]?.();
  return targetPage;
}
function toggleNavGroup(groupId){
  const group=NAV_GROUPS.find(item=>item.id===groupId);
  if(!group)return;
  if(window.innerWidth>760&&sidebarCollapsed){
    sidebarCollapsed=false;
    localStorage.setItem('gestaopro-sidebar-collapsed','0');
    applySidebarState();
  }
  navGroupOpenState[groupId]=!navGroupOpenState[groupId];
  localStorage.setItem(`gestaopro-nav-${groupId}-open`,navGroupOpenState[groupId]?'1':'0');
  buildNav();
}
function goPage(name){
  if(!currentUser?.perms?.includes(name))return;
  currentPage=name;
  NAV_GROUPS.forEach(group=>{
    if(isGroupPage(group,name)){
      navGroupOpenState[group.id]=true;
      localStorage.setItem(`gestaopro-nav-${group.id}-open`,'1');
    }
  });
  buildNav();
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.getElementById('page-'+name).classList.add('active');
  ({dashboard:renderDashboard,clientes:renderClientes,contratos:renderContratos,financeiro:renderFinanceiro,tarefas:renderTarefas,servicos:renderServicos,centroscusto:renderCentrosCusto,planosconta:renderPlanosConta,especialistas:renderEspecialistas,usuarios:renderUsuarios,log:renderLog})[name]?.();
}
window.addEventListener('resize',applySidebarState);

