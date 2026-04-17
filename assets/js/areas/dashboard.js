// ══════════════════════════════════
// DASHBOARD
// ══════════════════════════════════
let dashboardRenderToken=0;

async function renderDashboard(){
  const hoje=getAppTodayDate();
  const dataAtual=formatDateInAppTimezone(hoje,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const nomeUsuario=currentUser?.nome||'Usuário';
  document.getElementById('dashWelcome').textContent=`Seja bem vindo (a), ${nomeUsuario}`;
  document.getElementById('dashDate').textContent=dataAtual.charAt(0).toUpperCase()+dataAtual.slice(1);
  const ativos=clientes.filter(c=>c.status==='ativo').length;
  const ctAtivos=contratos.filter(ct=>ctStatus(ct)==='ativo');
  const ctExpirando=contratos.filter(ct=>ctStatus(ct)==='expirando').sort((a,b)=>daysDiff(a.fim)-daysDiff(b.fim));
  const ctInativos=contratos.filter(ct=>ctStatus(ct)==='encerrado').sort((a,b)=>b.fim.localeCompare(a.fim));
  const tarefasAbertas=tarefas.filter(t=>t.status!=='concluida');
  const[dFrom,dTo]=getDashRange();
  const parcelasPeriodo=parcelas.filter(p=>isRecebimentoParcela(p)&&!p.is_entrada&&p.vencimento>=dFrom&&p.vencimento<=dTo);
  const recebidoPeriodoLocal=sumValues(parcelasPeriodo.filter(p=>p.status==='pago'||p.status==='pago_parcial'),p=>p.valor_pago||p.valor);
  const faturadoPeriodoLocal=sumValues(parcelasPeriodo,p=>p.valor);
  const atrasoParcelas=parcelas.filter(p=>p.status==='atrasado');
  const atrasoValor=sumValues(atrasoParcelas,p=>p.valor);
  const today=todayStr();
  const dueSoonLimit=addDaysTo(today,7);
  const vencendo7d=parcelas.filter(p=>isRecebimentoParcela(p)&&!p.is_entrada&&p.status!=='pago'&&p.status!=='pago_parcial'&&p.vencimento>=today&&p.vencimento<=dueSoonLimit).sort((a,b)=>a.vencimento.localeCompare(b.vencimento));
  const birthsLocal=clientes.filter(c=>isBirthMonth(c.aniv)).length;
  const tarefasHoje=tarefasAbertas.filter(t=>taskDueDate(t)===today).length;
  const tarefasAtrasadas=tarefasAbertas.filter(t=>{const dt=taskDueDate(t);return dt&&dt<today;}).length;
  const concluidasPeriodo=tarefas.filter(t=>t.status==='concluida'&&t.data_conclusao&&t.data_conclusao>=dFrom&&t.data_conclusao<=dTo).length;
  const dashboardToken=++dashboardRenderToken;
  let dashboardResumo=null;
  try{
    const { data, error } = await sb.rpc('fn_dashboard_resumo', { p_de:dFrom, p_ate:dTo });
    if(error)throw error;
    dashboardResumo=data||null;
  }catch(error){
    console.error('Falha ao carregar resumo do dashboard', error);
  }
  if(dashboardToken!==dashboardRenderToken)return;
  const financeiroResumo=dashboardResumo?.financeiro||{};
  const contratosResumo=dashboardResumo?.contratos||{};
  const aniversariantesResumo=dashboardResumo?.aniversariantes||{};
  const recebidoPeriodo=Number(financeiroResumo.recebido??recebidoPeriodoLocal);
  const faturadoPeriodo=Number(financeiroResumo.faturamento??faturadoPeriodoLocal);
  const births=Array.isArray(aniversariantesResumo.mes)?aniversariantesResumo.mes.length:birthsLocal;
  const aniversariantesHoje=Array.isArray(aniversariantesResumo.hoje)?aniversariantesResumo.hoje:clientes.filter(c=>isBirthToday(c.aniv)).map(c=>({nome:c.nome}));
  const contratosAtivosCount=Number(contratosResumo.ativos??ctAtivos.length);
  const contratosEncerradosCount=Number(contratosResumo.encerrados??ctInativos.length);
  const contratosReceitaAtiva=Number(contratosResumo.valor_carteira??sumValues(ctAtivos,ct=>ct.valor));
  const ticketMedio=Number(contratosResumo.ticket_medio??(ctAtivos.length?sumValues(ctAtivos,ct=>ct.valor)/ctAtivos.length:0));
  let alerts='';
  if(aniversariantesHoje.length)alerts+=`<div class="alert-strip success">🎉 <strong>Aniversário hoje!</strong> ${aniversariantesHoje.map(c=>c.nome).join(', ')}</div>`;
  if(ctExpirando.length)alerts+=`<div class="alert-strip warning">⚠️ <strong>${ctExpirando.length} contrato(s) encerram em até ${CONTRACT_EXPIRING_DAYS} dias.</strong></div>`;
  if(atrasoParcelas.length)alerts+=`<div class="alert-strip danger">🔴 <strong>${atrasoParcelas.length} parcela(s) em atraso somando ${fmt(atrasoValor)}.</strong></div>`;
  document.getElementById('alertsArea').innerHTML=alerts;
  document.getElementById('statsGrid').innerHTML=`
    <div class="overview-card" onclick="drillDown('clientes-ativos')">
      <div class="overview-head"><div><div class="stat-label">Base ativa</div><div class="overview-value">${ativos}</div><div class="overview-sub">${births} aniversário(s) no mês</div></div><div class="overview-icon">👥</div></div>
      <div class="overview-alert">Alerta: ${aniversariantesHoje.length?`${aniversariantesHoje.length} cliente(s) fazem aniversário hoje.`:'Relacionamento sem eventos críticos hoje.'}</div>
    </div>
    <div class="overview-card" onclick="goPage('financeiro')">
      <div class="overview-head"><div><div class="stat-label">Financeiro no período</div><div class="overview-value" style="font-size:24px">${fmt(recebidoPeriodo)}</div><div class="overview-sub">de ${fmt(faturadoPeriodo)} projetado</div></div><div class="overview-icon">💰</div></div>
      <div class="overview-alert">Alerta: ${atrasoParcelas.length?`${atrasoParcelas.length} parcela(s) atrasadas exigem ação.`:'Sem inadimplência crítica no momento.'}</div>
    </div>
    <div class="overview-card" onclick="drillDown('expirando')">
      <div class="overview-head"><div><div class="stat-label">Contratos expirando</div><div class="overview-value" style="color:${ctExpirando.length?'var(--yellow)':'inherit'}">${ctExpirando.length}</div><div class="overview-sub">janela de ${CONTRACT_EXPIRING_DAYS} dias</div></div><div class="overview-icon">📋</div></div>
      <div class="overview-alert">Alerta: ${ctInativos.length?`${ctInativos.length} contrato(s) já estão inativos.`:'Nenhum contrato inativo na base atual.'}</div>
    </div>
    <div class="overview-card" onclick="goPage('tarefas')">
      <div class="overview-head"><div><div class="stat-label">Execução operacional</div><div class="overview-value">${tarefasAbertas.length}</div><div class="overview-sub">${tarefasHoje} prevista(s) para hoje</div></div><div class="overview-icon">✅</div></div>
      <div class="overview-alert">Alerta: ${tarefasAtrasadas?`${tarefasAtrasadas} tarefa(s) estão atrasadas.`:'Fila operacional controlada.'}</div>
    </div>`;

  document.getElementById('financePanel').innerHTML=`
    <div class="section-head">
      <div class="section-title-wrap">
        <div class="section-icon" style="background:linear-gradient(135deg,#0d72b9 0%,#1a85cc 100%)">💰</div>
        <div><div class="section-name">Financeiro</div><div class="section-desc">Fluxo de caixa, cobranças e próximos recebimentos.</div></div>
      </div>
      <div class="section-alert ${atrasoParcelas.length?'danger':'safe'}">${atrasoParcelas.length?`${atrasoParcelas.length} atraso(s) abertos`: 'Operação financeira em dia'}</div>
    </div>
    <div class="dash-simple-list">
      <div class="dash-simple-row" onclick="goPage('financeiro')" style="cursor:pointer">
        <div><strong>Faturado no período</strong><span>${parcelasPeriodo.length} parcela(s) no recorte selecionado.</span></div>
        <div class="dash-simple-value">${fmt(faturadoPeriodo)}</div>
      </div>
      <div class="dash-simple-row" onclick="goPage('financeiro')" style="cursor:pointer">
        <div><strong>Recebido</strong><span>${faturadoPeriodo?Math.round(recebidoPeriodo/faturadoPeriodo*100):0}% do valor previsto já entrou.</span></div>
        <div class="dash-simple-value" style="color:var(--green)">${fmt(recebidoPeriodo)}</div>
      </div>
      <div class="dash-simple-row" onclick="setFinStatusFilter('atrasado');goPage('financeiro')" style="cursor:pointer">
        <div><strong>Inadimplência</strong><span>${atrasoParcelas.length} parcela(s) vencidas aguardando baixa.</span></div>
        <div class="dash-simple-value" style="color:var(--red)">${fmt(atrasoValor)}</div>
      </div>
      <div class="dash-simple-row" onclick="goPage('financeiro')" style="cursor:pointer">
        <div><strong>Próximos 7 dias</strong><span>${vencendo7d.length?`${vencendo7d.length} cobrança(s) a acompanhar.`:'Sem vencimentos imediatos.'}</span></div>
        <div class="dash-simple-value">${vencendo7d.length?fmt(sumValues(vencendo7d,p=>p.valor)):'—'}</div>
      </div>
    </div>`;
  document.getElementById('contractsPanel').innerHTML=`
    <div class="section-head">
      <div class="section-title-wrap">
        <div class="section-icon" style="background:linear-gradient(135deg,#0f172a 0%,#334155 100%)">📋</div>
        <div><div class="section-name">Contratos</div><div class="section-desc">Prazos, carteira ativa e contratos que exigem renovação.</div></div>
      </div>
      <div class="section-alert ${ctExpirando.length?'warn':'safe'}">${ctExpirando.length?`${ctExpirando.length} a renovar em ${CONTRACT_EXPIRING_DAYS} dias`:'Sem risco imediato de vencimento'}</div>
    </div>
    <div class="dash-simple-list">
      <div class="dash-simple-row" onclick="drillDown('contratos-ativos')" style="cursor:pointer">
        <div><strong>Carteira ativa</strong><span>${contratosAtivosCount} contrato(s) em andamento.</span></div>
        <div class="dash-simple-value">${fmt(contratosReceitaAtiva)}</div>
      </div>
      <div class="dash-simple-row" onclick="drillDown('expirando')" style="cursor:pointer">
        <div><strong>Expirando</strong><span>Renovações e aditivos que pedem atenção imediata.</span></div>
        <div class="dash-simple-value" style="color:var(--yellow)">${ctExpirando.length}</div>
      </div>
      <div class="dash-simple-row" onclick="drillDown('contratos-inativos')" style="cursor:pointer">
        <div><strong>Inativos</strong><span>Histórico de contratos já encerrados.</span></div>
        <div class="dash-simple-value" style="color:var(--red)">${contratosEncerradosCount}</div>
      </div>
      <div class="dash-simple-row" onclick="goPage('contratos')" style="cursor:pointer">
        <div><strong>Ticket médio</strong><span>Valor médio dos contratos atualmente ativos.</span></div>
        <div class="dash-simple-value">${fmt(ticketMedio)}</div>
      </div>
    </div>
    <div class="dash-simple-stack" style="margin-top:12px">
      ${buildWatchList(ctExpirando.slice(0,4).map(ct=>({icon:'⚠️',title:getCl(ct.cliente_id).nome,sub:`${ct.categoria} · encerra em ${daysDiff(ct.fim)} dia(s)`,side:`<span class="badge ${daysDiff(ct.fim)<=3?'badge-red':'badge-yellow'}">${fmtD(ct.fim)}</span>`})),'Nenhum contrato expira nos próximos 10 dias.','📋')}
    </div>`;

  document.getElementById('tasksPanel').innerHTML=`
    <div class="section-head">
      <div class="section-title-wrap">
        <div class="section-icon" style="background:linear-gradient(135deg,#16a34a 0%,#4ade80 100%)">✅</div>
        <div><div class="section-name">Tarefas</div><div class="section-desc">Execução, prioridades e distribuição por responsável.</div></div>
      </div>
      <div class="section-alert ${tarefasAtrasadas?'danger':'safe'}">${tarefasAtrasadas?`${tarefasAtrasadas} tarefa(s) atrasadas`:'Sem backlog crítico hoje'}</div>
    </div>
    <div class="dash-simple-list">
      <div class="dash-simple-row" onclick="goPage('tarefas')" style="cursor:pointer">
        <div><strong>Abertas</strong><span>Volume total de tarefas não concluídas.</span></div>
        <div class="dash-simple-value">${tarefasAbertas.length}</div>
      </div>
      <div class="dash-simple-row" onclick="goPage('tarefas')" style="cursor:pointer">
        <div><strong>Para hoje</strong><span>Entregas com previsão para o dia atual.</span></div>
        <div class="dash-simple-value" style="color:${tarefasHoje?'var(--yellow)':'var(--text)'}">${tarefasHoje}</div>
      </div>
      <div class="dash-simple-row" onclick="goPage('tarefas')" style="cursor:pointer">
        <div><strong>Atrasadas</strong><span>Pendências que já estouraram o prazo.</span></div>
        <div class="dash-simple-value" style="color:var(--red)">${tarefasAtrasadas}</div>
      </div>
      <div class="dash-simple-row" onclick="goPage('tarefas')" style="cursor:pointer">
        <div><strong>Concluídas no período</strong><span>Entregas finalizadas dentro do recorte atual.</span></div>
        <div class="dash-simple-value" style="color:var(--green)">${concluidasPeriodo}</div>
      </div>
    </div>`;

  const bl=clientes.filter(c=>isBirthMonth(c.aniv)).sort((a,b)=>parseInt(a.aniv.split('-')[2])-parseInt(b.aniv.split('-')[2]));
  document.getElementById('dashBirths').innerHTML=bl.length?bl.map(c=>{const[,,d]=c.aniv.split('-');const it=isBirthToday(c.aniv);const clienteTasks=tarefasAbertas.filter(t=>t.cliente_id===c.id).length;return`<div class="list-row" style="margin-bottom:10px"><div class="list-row-icon">${it?'🎉':'🎂'}</div><div style="flex:1"><div class="list-row-title">${c.nome}</div><div class="list-row-sub">Aniversário no dia ${d} · ${clienteTasks} tarefa(s) aberta(s) vinculadas</div></div>${it?'<span class="badge badge-green">Hoje</span>':clienteTasks?`<span class="badge badge-blue">${clienteTasks} tarefa(s)</span>`:''}</div>`;}).join(''):'<div class="empty-state">Nenhum aniversário cadastrado para este mês.</div>';
  document.getElementById('dashExpiring').innerHTML=buildWatchList(ctExpirando.slice(0,5).map(ct=>{const d=daysDiff(ct.fim);const cl=getCl(ct.cliente_id);return{icon:'⚠️',title:cl.nome,sub:`${ct.categoria} · encerra em ${d} dia(s)`,side:`<span class="badge ${d<=3?'badge-red':'badge-yellow'}">${fmtD(ct.fim)}</span>`};}),'Nenhum contrato está expirando dentro da janela configurada.','📋');
  document.getElementById('dashInactive').innerHTML=buildWatchList(ctInativos.slice(0,5).map(ct=>{const cl=getCl(ct.cliente_id);const pp=parcelas.filter(p=>p.contrato_id===ct.id&&!p.is_entrada);const pagas=pp.filter(p=>p.status==='pago'||p.status==='pago_parcial').length;return{icon:'⏸️',title:cl.nome,sub:`${ct.categoria} · encerrado em ${fmtD(ct.fim)}`,side:`<span class="badge badge-gray">${pagas}/${ct.parc} baixadas</span>`};}),'Nenhum contrato inativo encontrado.','⏸️');
}

function drillDown(type){
  let title='',items=[];
  if(type==='clientes-ativos'){title='Clientes Ativos';const list=clientes.filter(c=>c.status==='ativo');items=list.map((c,i)=>({icon:'👤',main:c.nome,sub:`${c.tel||'—'} · ${PHASES[c.fase]||'—'}`,cb:()=>{closeModal('drillModal');viewCliente(c.id);}}));}
  else if(type==='contratos-ativos'){title='Contratos Ativos';items=contratos.filter(ct=>ctStatus(ct)==='ativo').map(ct=>({icon:'📋',main:getCl(ct.cliente_id).nome,sub:`${ct.categoria} · ${fmt(ct.valor)} · ${fmtD(ct.fim)}`}));}
  else if(type==='expirando'){title=`Expirando em ${CONTRACT_EXPIRING_DAYS} dias`;items=contratos.filter(ct=>ctStatus(ct)==='expirando').sort((a,b)=>daysDiff(a.fim)-daysDiff(b.fim)).map(ct=>({icon:'⚠️',main:getCl(ct.cliente_id).nome,sub:`Encerra em ${daysDiff(ct.fim)} dias — ${fmtD(ct.fim)}`}));}
  else if(type==='contratos-inativos'){title='Contratos Inativos';items=contratos.filter(ct=>ctStatus(ct)==='encerrado').sort((a,b)=>b.fim.localeCompare(a.fim)).map(ct=>({icon:'⏸️',main:getCl(ct.cliente_id).nome,sub:`${ct.categoria} · encerrado em ${fmtD(ct.fim)}`}));}
  else if(type==='receita'){title='Recebimentos este Mês';const m=new Date().getMonth();const y=new Date().getFullYear();items=parcelas.filter(p=>{const d=new Date(p.vencimento);return d.getMonth()===m&&d.getFullYear()===y&&p.status==='pago';}).map(p=>({icon:'💵',main:getCl(p.cliente_id).nome,sub:`Parcela ${p.num}/${p.total} · ${fmt(p.valor)}`}));}
  else if(type==='aniversarios'){title='Aniversários este Mês';items=clientes.filter(c=>isBirthMonth(c.aniv)).sort((a,b)=>parseInt(a.aniv.split('-')[2])-parseInt(b.aniv.split('-')[2])).map(c=>({icon:isBirthToday(c.aniv)?'🎉':'🎂',main:c.nome,sub:`dia ${c.aniv.split('-')[2]}${isBirthToday(c.aniv)?' — HOJE!':''}`}));}
  document.getElementById('drillTitle').textContent=title;
  const list2=items;
  document.getElementById('drillList').innerHTML=list2.length?list2.map((item,i)=>`<div style="display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--border);cursor:${item.cb?'pointer':'default'}" data-i="${i}"><span style="font-size:22px">${item.icon}</span><div><div style="font-weight:600">${item.main}</div><div style="font-size:12px;color:var(--muted)">${item.sub}</div></div></div>`).join(''):'<div style="padding:20px;color:var(--muted);text-align:center">Nenhum item.</div>';
  if(type==='clientes-ativos'){document.querySelectorAll('#drillList [data-i]').forEach(el=>{el.onclick=()=>list2[parseInt(el.dataset.i)].cb?.();});}
  document.getElementById('drillModal').style.display='flex';
}

// ══════════════════════════════════
// DASHBOARD PERIOD FILTER
// ══════════════════════════════════
let dashPeriod='mes';
function setDashPeriod(p,el){
  dashPeriod=p;
  document.querySelectorAll('.dash-filter-bar .filter-chip').forEach(c=>c.classList.remove('active'));
  el.classList.add('active');
  const pp=document.getElementById('dashCustomPicker');
  pp.style.display=p==='custom'?'flex':'none';
  if(p!=='custom')renderDashboard();
}
function getDashRange(){
  const now=getAppTodayDate();
  if(dashPeriod==='hoje'){const d=todayStr();return[d,d];}
  if(dashPeriod==='semana'){const d=new Date(now);d.setDate(d.getDate()-d.getDay());const e=new Date(d);e.setDate(e.getDate()+6);return[toLocalDateInputValue(d),toLocalDateInputValue(e)];}
  if(dashPeriod==='mes'){const f=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-01`;const lD=new Date(now.getFullYear(),now.getMonth()+1,0);return[f,toLocalDateInputValue(lD)];}
  if(dashPeriod==='custom'){return[document.getElementById('dashFrom').value||'2020-01-01',document.getElementById('dashTo').value||'2030-12-31'];}
  return['2020-01-01','2030-12-31'];
}

