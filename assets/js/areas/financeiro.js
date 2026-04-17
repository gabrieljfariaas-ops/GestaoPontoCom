// ══════════════════════════════════
// FINANCEIRO
// ══════════════════════════════════
const FIN_COLS=[
  {id:'cliente',label:'Cliente',def:true},
  {id:'empresa',label:'Empresa',def:true},
  {id:'centro_custo',label:'Centro de Custo',def:true},
  {id:'categoria',label:'Categoria',def:true},
  {id:'parcela',label:'Parcela',def:true},
  {id:'vencimento',label:'Vencimento',def:true},
  {id:'data_pagamento',label:'Dt. Pagamento',def:true},
  {id:'valor',label:'Valor',def:true},
  {id:'valor_pago',label:'Vl. Pago',def:true},
  {id:'descricao',label:'Descrição',def:true},
  {id:'forma_pgto',label:'Forma Pgto',def:true},
  {id:'status',label:'Status',def:true},
];
const FIN_VIEW_META={
  recebimento:{
    subtitle:'Mensalidades e recebimentos',
    launch:'+ Novo Recebimento',
    listTitle:'Recebimentos no período',
    timelineTitle:'Timeline completa — todos os recebimentos',
    partyLabel:'Cliente',
    partyFilterEmpty:'Todos os clientes',
    launchTitle:'Novo Recebimento',
    launchSubtitle:'Lance um recebimento avulso ou recorrente',
    baixaTitle:'Baixa de Recebimento',
    baixaSubtitle:'Registre o valor recebido e a data do recebimento.',
    baixaHint:'Se o valor pago for menor que o valor original, o sistema criará automaticamente um novo lançamento com o saldo restante em aberto e a mesma data de vencimento.',
    totalLabel:'Faturamento',
    settledLabel:'Recebido',
    overdueLabel:'Em Atraso',
    pendingLabel:'Pendente',
    timelineEmpty:'Nenhum recebimento.',
    centerLabel:'Centro de Custo',
    categoryLabel:'Categoria'
  },
  pagamento:{
    subtitle:'Contas a pagar e despesas',
    launch:'+ Novo Pagamento',
    listTitle:'Pagamentos no período',
    timelineTitle:'Timeline completa — todos os pagamentos',
    partyLabel:'Fornecedor',
    partyFilterEmpty:'Todos os fornecedores',
    launchTitle:'Novo Pagamento',
    launchSubtitle:'Lance um pagamento avulso ou recorrente para fornecedor',
    baixaTitle:'Baixa de Pagamento',
    baixaSubtitle:'Registre o valor pago e a data da quitação.',
    baixaHint:'Se o valor pago for menor que o valor original, o sistema criará automaticamente um novo lançamento com o saldo restante em aberto e a mesma data de vencimento.',
    totalLabel:'Previsto',
    settledLabel:'Pago',
    overdueLabel:'Em Atraso',
    pendingLabel:'A Pagar',
    timelineEmpty:'Nenhum pagamento.',
    centerLabel:'Centro de Custo',
    categoryLabel:'Plano de Conta'
  }
};
let finStatusFilter=null;
let selParcelas=new Set();
let finColVis=null;
let finView='recebimento';
let finDocumentMode='report';
let finReportGeneratedAt=null;
let finPdfPreviewReady=false;

const FIN_PDF_BRAND_LOGO='logo%20gestao.png';

function toEntityId(value){
  const id=Number(value);
  return Number.isFinite(id)?id:null;
}

function escapeFinHtml(value=''){
  return String(value)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#39;');
}

function formatFinDateTimeLabel(value){
  return formatDateTimeInAppTimezone(value);
}

function getFinanceBrandLogoUrl(){
  return new URL(FIN_PDF_BRAND_LOGO,window.location.href).href;
}

function getFinViewMeta(){return FIN_VIEW_META[finView]||FIN_VIEW_META.recebimento;}
function isCurrentFinViewParcela(parcela){return getParcelaTipo(parcela)===finView;}
function isSettledParcelaStatus(status){return status==='pago'||status==='pago_parcial';}
function getParcelaFinancialStatus(parcela){
  if(isSettledParcelaStatus(parcela?.status))return parcela.status;
  if((parcela?.vencimento||'')<todayStr())return'atrasado';
  return'pendente';
}
function matchesFinStatusFilter(parcela,status){
  const finStatus=getParcelaFinancialStatus(parcela);
  if(status==='pago')return isSettledParcelaStatus(finStatus);
  return finStatus===status;
}
function getParcelaBookedValue(parcela){
  return parcela?.parcial_origem_id?0:Number(parcela?.valor||0);
}
function getParcelaDisplayValor(parcela){
  return getParcelaBookedValue(parcela);
}
function getFinanceiroSnapshot(){
  const[from,to]=getFinRange();
  const dateType=getFinDateType();
  const meta=getFinViewMeta();
  const allInPeriod=parcelas.filter(p=>{
    if(!isCurrentFinViewParcela(p))return false;
    const dt=dateType==='pagamento'?(p.data_pagamento||''):(p.vencimento||'');
    return dt>=from&&dt<=to;
  });
  const list=(finStatusFilter?allInPeriod.filter(p=>matchesFinStatusFilter(p,finStatusFilter)):allInPeriod).slice().sort((a,b)=>{
    const da=dateType==='pagamento'?(a.data_pagamento||a.vencimento||''):(a.vencimento||'');
    const db=dateType==='pagamento'?(b.data_pagamento||b.vencimento||''):(b.vencimento||'');
    return da.localeCompare(db);
  });
  const baseList=getFinBaseParcelas(allInPeriod);
  const settledInPeriod=allInPeriod.filter(p=>isSettledParcelaStatus(p.status));
  const overdueInPeriod=allInPeriod.filter(p=>getParcelaFinancialStatus(p)==='atrasado');
  const pendingInPeriod=allInPeriod.filter(p=>getParcelaFinancialStatus(p)==='pendente');
  const totalValue=dateType==='pagamento'
    ? settledInPeriod.reduce((sum,p)=>sum+Number(p.valor_pago||0),0)
    : baseList.reduce((sum,p)=>sum+getParcelaBookedValue(p),0);
  const settledValue=settledInPeriod.reduce((sum,p)=>sum+Number(p.valor_pago||0),0);
  const overdueValue=overdueInPeriod.reduce((sum,p)=>sum+Number(p.valor||0),0);
  const pendingValue=pendingInPeriod.reduce((sum,p)=>sum+Number(p.valor||0),0);
  return{from,to,dateType,meta,allInPeriod,list,baseList,settledInPeriod,overdueInPeriod,pendingInPeriod,totalValue,settledValue,overdueValue,pendingValue};
}

function getFinanceReportPartyLabel(){
  return finView==='recebimento'?'Todos os clientes':'Todos os fornecedores';
}

function getFinanceReportPartySelection(parcela,selectedValue){
  if(!selectedValue)return true;
  return finView==='recebimento'
    ? String(parcela.cliente_id||'')===selectedValue
    : getParcelaPartyName(parcela)===selectedValue;
}

function shouldGroupFinanceReportByDate(){
  return finPeriod==='semana'||finPeriod==='mes'||finPeriod==='custom'||finPeriod==='ano';
}

function getFinanceReportDateKey(parcela,dateType){
  return dateType==='pagamento'?(parcela.data_pagamento||''):(parcela.vencimento||'');
}

function getFinanceReportPrimaryValue(parcela,dateType){
  return dateType==='pagamento'?Number(parcela.valor_pago||0):getParcelaBookedValue(parcela);
}

function getFinanceReportCompanyNames(parcela){
  if(Array.isArray(parcela?.empresa_nomes)&&parcela.empresa_nomes.length)return parcela.empresa_nomes.filter(Boolean);
  if(parcela?.empresa)return[String(parcela.empresa)];
  const contrato=contratos.find(item=>Number(item.id)===Number(parcela?.contrato_id))||null;
  const contratoEmpresas=[...(Array.isArray(contrato?.empresas_sel)?contrato.empresas_sel:[])].filter(Boolean);
  if(contratoEmpresas.length)return contratoEmpresas;
  if(contrato?.empresa)return[String(contrato.empresa)];
  const cliente=getCl(parcela?.cliente_id);
  return Array.isArray(cliente?.empresas)
    ? cliente.empresas.map(empresa=>typeof empresa==='object'?empresa.nome:empresa).filter(Boolean)
    : [];
}

function getFinanceReportCompanyLabel(parcela){
  const companies=getFinanceReportCompanyNames(parcela);
  return companies.length?companies.join(', '):'—';
}

function getFinanceReportDescription(parcela){
  return String(parcela?.obs||'').trim()||'—';
}

function getLancamentoClienteEmpresas(){
  const clienteId=toEntityId(document.getElementById('lCliente')?.value);
  const cliente=clienteId?getCl(clienteId):null;
  return Array.isArray(cliente?.empresas)
    ? cliente.empresas.map(empresa=>typeof empresa==='object'?empresa.nome:empresa).filter(Boolean)
    : [];
}

function getLancamentoEmpresaRateio(){
  return [...document.querySelectorAll('.l-empresa-rateio-input')]
    .map(input=>({nome:input.dataset.empresa,valor:parseFloat(input.value)||0}))
    .filter(item=>item.nome);
}

function updateLancamentoEmpresaRateioTotal(){
  const totalBox=document.getElementById('lEmpresaRateioTotal');
  if(!totalBox)return true;
  const valorTotal=parseFloat(document.getElementById('lValor')?.value)||0;
  const rateio=getLancamentoEmpresaRateio();
  const totalRateado=sumValues(rateio,item=>item.valor);
  if(!rateio.length){
    totalBox.style.display='none';
    totalBox.classList.remove('is-invalid');
    totalBox.innerHTML='';
    return true;
  }
  const diff=Math.round((totalRateado-valorTotal)*100)/100;
  const valido=Math.abs(diff)<=0.01;
  totalBox.style.display='flex';
  totalBox.classList.toggle('is-invalid',!valido);
  totalBox.innerHTML=`<span>Total rateado: ${fmt(totalRateado)}</span><span>${valido?'Fechado com o valor do lançamento':`Diferença de ${fmt(Math.abs(diff))}`}</span>`;
  return valido;
}

function syncLancamentoEmpresaOptions(){
  const wrap=document.getElementById('lEmpresaCheck');
  const rateioWrap=document.getElementById('lEmpresaRateio');
  const totalBox=document.getElementById('lEmpresaRateioTotal');
  if(!wrap||!rateioWrap||!totalBox)return;
  const clienteId=toEntityId(document.getElementById('lCliente')?.value);
  const empresas=getLancamentoClienteEmpresas();
  if(!clienteId){
    wrap.innerHTML='<span style="font-size:12px;color:var(--muted)">Selecione um cliente primeiro</span>';
    rateioWrap.style.display='none';
    rateioWrap.innerHTML='';
    totalBox.style.display='none';
    totalBox.innerHTML='';
    return;
  }
  if(!empresas.length){
    wrap.innerHTML='<span style="font-size:12px;color:var(--muted)">Cliente sem empresas cadastradas</span>';
    rateioWrap.style.display='none';
    rateioWrap.innerHTML='';
    totalBox.style.display='none';
    totalBox.innerHTML='';
    return;
  }
  wrap.innerHTML=empresas.map(nome=>`<label class="tf-company-chip"><input type="checkbox" class="l-emp-cb" value="${escapeFinHtml(nome)}" onchange="syncLancamentoEmpresaRateio()"> ${escapeFinHtml(nome)}</label>`).join('');
  syncLancamentoEmpresaRateio();
}

function syncLancamentoEmpresaRateio(){
  const rateioWrap=document.getElementById('lEmpresaRateio');
  const totalBox=document.getElementById('lEmpresaRateioTotal');
  if(!rateioWrap||!totalBox)return;
  const selected=[...document.querySelectorAll('.l-emp-cb:checked')].map(input=>input.value);
  document.querySelectorAll('.l-emp-cb').forEach(input=>{
    const chip=input.closest('.tf-company-chip');
    if(chip)chip.classList.toggle('active',input.checked);
  });
  if(!selected.length){
    rateioWrap.style.display='none';
    rateioWrap.innerHTML='';
    totalBox.style.display='none';
    totalBox.innerHTML='';
    return;
  }
  const valorTotal=parseFloat(document.getElementById('lValor')?.value)||0;
  const rateioBase=splitAmountEvenly(valorTotal,selected.length);
  rateioWrap.style.display='grid';
  rateioWrap.innerHTML=selected.map((nome,index)=>`<div class="fin-rateio-row"><div class="fin-rateio-company">${escapeFinHtml(nome)}</div><input class="form-input l-empresa-rateio-input" type="number" step="0.01" min="0" data-empresa="${escapeFinHtml(nome)}" value="${Number(rateioBase[index]||0).toFixed(2)}" oninput="updateLancamentoEmpresaRateioTotal()"></div>`).join('');
  updateLancamentoEmpresaRateioTotal();
}

function getFinanceReportContext(snapshot=getFinanceiroSnapshot(),selectedParty=(document.getElementById('finReportParty')?.value||'')){
  const meta=snapshot.meta;
  const list=snapshot.list.filter(p=>getFinanceReportPartySelection(p,selectedParty));
  const settled=list.filter(p=>isSettledParcelaStatus(p.status));
  const overdue=list.filter(p=>getParcelaFinancialStatus(p)==='atrasado');
  const pending=list.filter(p=>getParcelaFinancialStatus(p)==='pendente');
  const totalValue=snapshot.dateType==='pagamento'
    ? settled.reduce((sum,p)=>sum+Number(p.valor_pago||0),0)
    : getFinBaseParcelas(list).reduce((sum,p)=>sum+getParcelaBookedValue(p),0);
  const settledValue=settled.reduce((sum,p)=>sum+Number(p.valor_pago||0),0);
  const overdueValue=overdue.reduce((sum,p)=>sum+Number(p.valor||0),0);
  const pendingValue=pending.reduce((sum,p)=>sum+Number(p.valor||0),0);
  return{
    snapshot,
    meta,
    selectedParty,
    selectedPartyLabel:selectedParty||getFinanceReportPartyLabel(),
    list,
    settled,
    overdue,
    pending,
    totalValue,
    settledValue,
    overdueValue,
    pendingValue,
    periodLabel:`${fmtD(snapshot.from)} até ${fmtD(snapshot.to)}`
  };
}

function getFinanceReportGroups(list,dateType){
  const groups={};
  list.forEach(parcela=>{
    const key=getFinanceReportDateKey(parcela,dateType)||'Sem data';
    if(!groups[key])groups[key]=[];
    groups[key].push(parcela);
  });
  return Object.keys(groups).sort((a,b)=>{
    if(a==='Sem data')return 1;
    if(b==='Sem data')return-1;
    return a.localeCompare(b);
  }).map(key=>({
    key,
    label:key==='Sem data'?'Sem data definida':fmtD(key),
    items:groups[key],
    subtotal:groups[key].reduce((sum,parcela)=>sum+getFinanceReportPrimaryValue(parcela,dateType),0)
  }));
}

function buildFinanceReportRow(parcela){
  const STATUS_BADGE2={pago:'badge-green',pago_parcial:'badge-blue',atrasado:'badge-red',pendente:'badge-yellow'};
  const STATUS_LABEL2={pago:'Pago',pago_parcial:'Parcial',atrasado:'Atrasado',pendente:'Pendente'};
  const partyName=getParcelaPartyName(parcela);
  const finStatus=getParcelaFinancialStatus(parcela);
  return`<div class="tarefa-report-row">
    <div><strong style="display:block;color:var(--text)">${escapeFinHtml(partyName)}</strong></div>
    <div>${escapeFinHtml(getFinanceReportCompanyLabel(parcela))}</div>
    <div>${parcela.vencimento?fmtD(parcela.vencimento):'—'}</div>
    <div>${parcela.data_pagamento?fmtD(parcela.data_pagamento):'—'}</div>
    <div>${fmt(getParcelaDisplayValor(parcela))}</div>
    <div>${parcela.valor_pago?fmt(parcela.valor_pago):'—'}</div>
    <div><span class="badge ${STATUS_BADGE2[finStatus]||'badge-gray'}">${STATUS_LABEL2[finStatus]||finStatus}</span></div>
    <div>${escapeFinHtml(getFinanceReportDescription(parcela))}</div>
  </div>`;
}

function buildFinanceReportTable(rows){
  return`<div class="tarefa-report-table finance-report-table">
    <div class="tarefa-report-head"><div>${getFinViewMeta().partyLabel}</div><div>Empresa</div><div>Vencimento</div><div>Pagamento</div><div>Valor</div><div>Vl. Pago</div><div>Status</div><div>Descrição</div></div>
    ${rows}
  </div>`;
}

function buildFinanceReportGroupedContent(groups){
  const sections=groups.map(group=>{
    return`<div class="finance-report-day-group">
      <div class="finance-report-day-head">
        <strong>${group.label}</strong>
        <span>${group.items.length} lançamento(s)</span>
        <span class="finance-report-day-total">${fmt(group.subtotal)}</span>
      </div>
      ${buildFinanceReportTable(group.items.map(buildFinanceReportRow).join(''))}
    </div>`;
  }).join('');
  const grandTotal=groups.reduce((sum,group)=>sum+group.subtotal,0);
  return`${sections}<div class="finance-report-grand-total">Total geral pelas datas: <strong>${fmt(grandTotal)}</strong></div>`;
}

function getFinanceComprovanteTargetDate(){
  if(finPeriod==='custom'){
    const from=document.getElementById('finFrom')?.value||'';
    const to=document.getElementById('finTo')?.value||'';
    if(from&&to&&from===to)return from;
  }
  const[from,to]=getFinRange();
  return from===to?from:todayStr();
}

function getFinanceComprovanteContext(targetDate=getFinanceComprovanteTargetDate()){
  const documentMeta=finView==='recebimento'
    ?{
      title:'Comprovante Diário de Recebimentos',
      heroLabel:'Comprovante Operacional',
      heroTitle:'Comprovante diário de recebimentos',
      heroText:'Documento simples para conferência dos recebimentos efetivados no dia e das pendências que permaneceram em aberto.',
      paidSectionTitle:'Recebimentos efetivados no dia',
      openSectionTitle:'Recebimentos que ficaram em aberto',
      paidTotalLabel:'Total recebido no dia',
      openTotalLabel:'Total que ficou em aberto',
      paidCountLabel:'Recebimento(s) efetivado(s)',
      totalDayLabel:'Faturamento do dia',
      partyColumn:'Cliente',
      paidValueColumn:'Valor Recebido',
      openValueColumn:'Valor em Aberto',
      settledEmpty:'Nenhum recebimento efetivado nesta data.',
      openEmpty:'Nenhum recebimento ficou em aberto nesta data.',
      dailyLabel:'Documento interno para conferência diária de recebimentos.'
    }
    :{
      title:'Comprovante Diário de Pagamentos',
      heroLabel:'Comprovante Operacional',
      heroTitle:'Comprovante diário de pagamentos',
      heroText:'Documento simples para conferência dos pagamentos efetivados no dia e das pendências que permaneceram em aberto.',
      paidSectionTitle:'Pagamentos efetivados no dia',
      openSectionTitle:'Pagamentos que ficaram em aberto',
      paidTotalLabel:'Total pago no dia',
      openTotalLabel:'Total que ficou em aberto',
      paidCountLabel:'Pagamento(s) efetivado(s)',
      totalDayLabel:'Valor total do dia',
      partyColumn:'Nome do dono',
      paidValueColumn:'Valor Pago',
      openValueColumn:'Valor em Aberto',
      settledEmpty:'Nenhum pagamento efetivado nesta data.',
      openEmpty:'Nenhum pagamento ficou em aberto nesta data.',
      dailyLabel:'Documento interno para conferência diária de pagamentos.'
    };
  const entries=parcelas.filter(parcela=>getParcelaTipo(parcela)===finView);
  const paid=entries
    .filter(parcela=>isSettledParcelaStatus(parcela.status)&&(parcela.data_pagamento||'')===targetDate)
    .sort((a,b)=>getParcelaPartyName(a).localeCompare(getParcelaPartyName(b),'pt-BR'));
  const open=entries
    .filter(parcela=>!isSettledParcelaStatus(parcela.status)&&(parcela.vencimento||'')===targetDate)
    .sort((a,b)=>getParcelaPartyName(a).localeCompare(getParcelaPartyName(b),'pt-BR'));
  return{
    targetDate,
    paid,
    open,
    meta:documentMeta,
    totalDay:sumValues(paid,parcela=>Number(parcela.valor_pago||0))+sumValues(open,parcela=>Number(parcela.valor||0)),
    totalPaid:sumValues(paid,parcela=>Number(parcela.valor_pago||0)),
    totalOpen:sumValues(open,parcela=>Number(parcela.valor||0)),
    generatedBy:currentUser?.nome||'Sistema'
  };
}

function buildFinanceComprovanteTable(rows,variant='paid'){
  const meta=getFinanceComprovanteContext().meta;
  const head=variant==='paid'
    ?`<div class="tarefa-report-head"><div>${escapeFinHtml(meta.partyColumn)}</div><div>Empresa</div><div>${escapeFinHtml(meta.paidValueColumn)}</div><div>Data do Pagamento</div></div>`
    :`<div class="tarefa-report-head"><div>${escapeFinHtml(meta.partyColumn)}</div><div>Empresa</div><div>${escapeFinHtml(meta.openValueColumn)}</div><div>Vencimento</div><div>Status</div></div>`;
  return`<div class="tarefa-report-table finance-comprovante-table is-${variant}">${head}${rows}</div>`;
}

function buildFinanceComprovantePaidRow(parcela){
  return`<div class="tarefa-report-row">
    <div><strong style="display:block;color:var(--text)">${escapeFinHtml(getParcelaPartyName(parcela))}</strong></div>
    <div>${escapeFinHtml(getFinanceReportCompanyLabel(parcela))}</div>
    <div>${fmt(parcela.valor_pago||0)}</div>
    <div>${parcela.data_pagamento?fmtD(parcela.data_pagamento):'—'}</div>
  </div>`;
}

function buildFinanceComprovanteOpenRow(parcela){
  const finStatus=getParcelaFinancialStatus(parcela);
  const statusLabel={pendente:'Pendente',atrasado:'Atrasado'}[finStatus]||finStatus;
  const statusBadge={pendente:'badge-yellow',atrasado:'badge-red'}[finStatus]||'badge-gray';
  return`<div class="tarefa-report-row">
    <div><strong style="display:block;color:var(--text)">${escapeFinHtml(getParcelaPartyName(parcela))}</strong></div>
    <div>${escapeFinHtml(getFinanceReportCompanyLabel(parcela))}</div>
    <div class="finance-comprovante-open-value">${fmt(parcela.valor||0)}</div>
    <div>${parcela.vencimento?fmtD(parcela.vencimento):'—'}</div>
    <div><span class="badge ${statusBadge}">${escapeFinHtml(statusLabel)}</span></div>
  </div>`;
}

function generateFinanceiroComprovante(){
  const host=document.getElementById('financeiroReportContent');
  if(!host)return;
  const context=getFinanceComprovanteContext();
  finReportGeneratedAt=new Date().toISOString();
  if(!context.paid.length&&!context.open.length){
    host.innerHTML='<div class="tarefa-report-empty">Nenhum lançamento encontrado para emitir o comprovante diário nesta data.</div>';
    return;
  }
  host.innerHTML=`<div class="tarefa-report-summary" style="grid-template-columns:repeat(4,minmax(0,1fr))">
      <div class="tarefa-report-stat"><strong>${fmtD(context.targetDate)}</strong><span>Data-base do comprovante</span></div>
      <div class="tarefa-report-stat"><strong>${fmt(context.totalDay)}</strong><span>${escapeFinHtml(context.meta.totalDayLabel)}</span></div>
      <div class="tarefa-report-stat"><strong>${fmt(context.totalPaid)}</strong><span>${escapeFinHtml(context.meta.paidSectionTitle)}</span></div>
      <div class="tarefa-report-stat" style="border-color:#f3d2d5;background:#fff7f7"><strong style="color:var(--red)">${fmt(context.totalOpen)}</strong><span>${escapeFinHtml(context.meta.openSectionTitle)}</span></div>
    </div>
    <div class="finance-comprovante-section">
      <div class="finance-report-day-head">
        <strong>${escapeFinHtml(context.meta.paidSectionTitle)}</strong>
        <span>${context.paid.length} registro(s)</span>
        <span class="finance-report-day-total is-paid">${fmt(context.totalPaid)}</span>
      </div>
      <div class="finance-comprovante-caption">Itens efetivados na data-base do comprovante.</div>
      ${context.paid.length?buildFinanceComprovanteTable(context.paid.map(buildFinanceComprovantePaidRow).join(''),'paid'):`<div class="tarefa-report-empty">${escapeFinHtml(context.meta.settledEmpty)}</div>`}
    </div>
    <div class="finance-comprovante-section">
      <div class="finance-report-day-head">
        <strong>${escapeFinHtml(context.meta.openSectionTitle)}</strong>
        <span>${context.open.length} registro(s)</span>
        <span class="finance-report-day-total is-open">${fmt(context.totalOpen)}</span>
      </div>
      <div class="finance-comprovante-caption">Pendências com vencimento na mesma data-base e que não foram quitadas.</div>
      ${context.open.length?buildFinanceComprovanteTable(context.open.map(buildFinanceComprovanteOpenRow).join(''),'open'):`<div class="tarefa-report-empty">${escapeFinHtml(context.meta.openEmpty)}</div>`}
    </div>
    <div class="tarefa-report-footer">Comprovante emitido por ${escapeFinHtml(context.generatedBy)} em ${formatFinDateTimeLabel(finReportGeneratedAt)}</div>`;
}

function generateFinanceiroDocument(){
  if(finDocumentMode==='receipt'){
    generateFinanceiroComprovante();
    return;
  }
  generateFinanceiroReport();
}

function buildFinanceReportPdfHtml(context){
  const dateModeLabel=context.snapshot.dateType==='pagamento'?'Data de pagamento':'Data de vencimento';
  const reportModeLabel=finView==='recebimento'?'Recebimentos':'Pagamentos';
  const generatedAt=formatFinDateTimeLabel(finReportGeneratedAt||new Date().toISOString());
  const groups=getFinanceReportGroups(context.list,context.snapshot.dateType);
  const mainSections=shouldGroupFinanceReportByDate()
    ? groups.map(group=>`
      <section class="pdf-day-block">
        <div class="pdf-day-head">
          <div>
            <strong>${escapeFinHtml(group.label)}</strong>
            <span>${group.items.length} lançamento(s)</span>
          </div>
          <div class="pdf-day-total">${fmt(group.subtotal)}</div>
        </div>
        <table class="pdf-table">
          <thead>
            <tr>
              <th>${escapeFinHtml(context.meta.partyLabel)}</th>
              <th>Empresa</th>
              <th>Vencimento</th>
              <th>Pagamento</th>
              <th>Valor</th>
              <th>Vl. Pago</th>
              <th>Status</th>
              <th>Descrição</th>
            </tr>
          </thead>
          <tbody>
            ${group.items.map(parcela=>{
              const finStatus=getParcelaFinancialStatus(parcela);
              const statusLabel={pago:'Pago',pago_parcial:'Parcial',atrasado:'Atrasado',pendente:'Pendente'}[finStatus]||finStatus;
              return`<tr>
                <td><strong>${escapeFinHtml(getParcelaPartyName(parcela))}</strong></td>
                <td>${escapeFinHtml(getFinanceReportCompanyLabel(parcela))}</td>
                <td>${parcela.vencimento?fmtD(parcela.vencimento):'—'}</td>
                <td>${parcela.data_pagamento?fmtD(parcela.data_pagamento):'—'}</td>
                <td>${fmt(getParcelaDisplayValor(parcela))}</td>
                <td>${parcela.valor_pago?fmt(parcela.valor_pago):'—'}</td>
                <td>${escapeFinHtml(statusLabel)}</td>
                <td>${escapeFinHtml(getFinanceReportDescription(parcela))}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </section>`).join('')
    : `<section class="pdf-day-block">
        <table class="pdf-table">
          <thead>
            <tr>
              <th>${escapeFinHtml(context.meta.partyLabel)}</th>
              <th>Empresa</th>
              <th>Vencimento</th>
              <th>Pagamento</th>
              <th>Valor</th>
              <th>Vl. Pago</th>
              <th>Status</th>
              <th>Descrição</th>
            </tr>
          </thead>
          <tbody>
            ${context.list.map(parcela=>{
              const finStatus=getParcelaFinancialStatus(parcela);
              const statusLabel={pago:'Pago',pago_parcial:'Parcial',atrasado:'Atrasado',pendente:'Pendente'}[finStatus]||finStatus;
              return`<tr>
                <td><strong>${escapeFinHtml(getParcelaPartyName(parcela))}</strong></td>
                <td>${escapeFinHtml(getFinanceReportCompanyLabel(parcela))}</td>
                <td>${parcela.vencimento?fmtD(parcela.vencimento):'—'}</td>
                <td>${parcela.data_pagamento?fmtD(parcela.data_pagamento):'—'}</td>
                <td>${fmt(getParcelaDisplayValor(parcela))}</td>
                <td>${parcela.valor_pago?fmt(parcela.valor_pago):'—'}</td>
                <td>${escapeFinHtml(statusLabel)}</td>
                <td>${escapeFinHtml(getFinanceReportDescription(parcela))}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </section>`;
  const groupedGrandTotal=groups.reduce((sum,group)=>sum+group.subtotal,0);
  return`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Relatório Financeiro</title>
  <style>
    :root{color-scheme:light only;--blue:#0d72b9;--blue-dark:#0b4f86;--ink:#16233a;--muted:#6c7a91;--line:#dce6f1;--soft:#f4f8fc;--soft-2:#eef4fb;--green:#178a54;--red:#c43d4b;--amber:#b7791f;}
    *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
    html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}
    body{margin:0;padding:10mm 8mm;font-family:Arial,sans-serif;color:var(--ink);background:#eef3f8;display:flex;justify-content:center;}
    .sheet{width:194mm;max-width:194mm;margin:0 auto;padding:18px 16px 20px;}
    .hero{position:relative;overflow:hidden;border-radius:22px;background:linear-gradient(135deg,var(--blue-dark) 0%,var(--blue) 58%,#1f8cd8 100%);padding:18px 18px 16px;color:#fff;box-shadow:0 24px 54px rgba(13,114,185,.22);}
    .hero::after{content:'';position:absolute;right:-90px;top:-80px;width:260px;height:260px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.24) 0%,rgba(255,255,255,0) 70%);}
    .hero-top{display:block;position:relative;z-index:1;}
    .brand{display:flex;align-items:center;gap:12px;min-width:0;}
    .brand-mark{width:74px;height:auto;object-fit:contain;filter:drop-shadow(0 10px 18px rgba(7,31,56,.18));flex-shrink:0;}
    .brand-copy small{display:block;font-size:10px;letter-spacing:1px;text-transform:uppercase;opacity:.76;margin-bottom:6px;}
    .brand-copy h1{margin:0;font-size:19px;line-height:1.05;letter-spacing:-.8px;}
    .brand-copy p{margin:6px 0 0;font-size:9.8px;line-height:1.45;max-width:none;color:rgba(255,255,255,.82);}
    .summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:10px auto 0;max-width:980px;}
    .summary-card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:10px 11px;box-shadow:0 12px 24px rgba(20,45,84,.06);}
    .summary-card span{display:block;font-size:9px;text-transform:uppercase;letter-spacing:.55px;color:var(--muted);margin-bottom:6px;}
    .summary-card strong{display:block;font-size:16px;letter-spacing:-.5px;color:var(--ink);}
    .summary-card em{display:block;font-style:normal;font-size:9px;color:var(--muted);margin-top:4px;}
    .summary-card.primary strong{color:var(--blue-dark);}
    .summary-card.success strong{color:var(--green);}
    .summary-card.warn{border-color:#f3d2d5;background:#fff7f7;}
    .summary-card.warn strong{color:var(--red);}
    .detail-strip{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:8px;}
    .detail-card{padding:9px 10px;border-radius:14px;background:var(--soft);border:1px solid var(--line);}
    .detail-card span{display:block;font-size:8.5px;text-transform:uppercase;letter-spacing:.7px;color:var(--muted);margin-bottom:5px;}
    .detail-card strong{display:block;font-size:11px;line-height:1.25;color:var(--ink);}
    .content{margin-top:12px;display:flex;flex-direction:column;gap:8px;}
    .pdf-day-block{background:#fff;border:1px solid var(--line);border-radius:18px;padding:8px 8px 7px;box-shadow:0 12px 24px rgba(20,45,84,.05);page-break-inside:auto;break-inside:auto;}
    .pdf-day-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:14px;background:linear-gradient(180deg,var(--soft) 0%,var(--soft-2) 100%);border:1px solid var(--line);margin-bottom:8px;}
    .pdf-day-head strong{display:block;font-size:13px;color:var(--ink);}
    .pdf-day-head span{display:block;font-size:9px;color:var(--muted);margin-top:2px;}
    .pdf-day-total{font-size:15px;font-weight:700;color:var(--blue-dark);white-space:nowrap;}
    .pdf-table{width:100%;border-collapse:collapse;table-layout:fixed;}
    .pdf-table thead{display:table-header-group;}
    .pdf-table tfoot{display:table-footer-group;}
    .pdf-table th{padding:6px 4px;background:#f7fafd;border-bottom:1px solid var(--line);font-size:8px;text-transform:uppercase;letter-spacing:.45px;color:var(--muted);text-align:left;}
    .pdf-table td{padding:6px 4px;border-bottom:1px solid #edf2f7;font-size:8.8px;vertical-align:top;color:var(--ink);word-wrap:break-word;}
    .pdf-table tbody tr:last-child td{border-bottom:none;}
    .pdf-table td strong{display:block;font-size:9.2px;color:var(--ink);}
    .pdf-table td small{display:block;font-size:7.8px;line-height:1.2;color:var(--muted);margin-top:2px;}
    .pdf-table th:nth-child(1),.pdf-table td:nth-child(1){width:16%;}
    .pdf-table th:nth-child(2),.pdf-table td:nth-child(2){width:17%;}
    .pdf-table th:nth-child(3),.pdf-table td:nth-child(3){width:10%;}
    .pdf-table th:nth-child(4),.pdf-table td:nth-child(4){width:10%;}
    .pdf-table th:nth-child(5),.pdf-table td:nth-child(5){width:10%;}
    .pdf-table th:nth-child(6),.pdf-table td:nth-child(6){width:11%;}
    .pdf-table th:nth-child(7),.pdf-table td:nth-child(7){width:8%;}
    .pdf-table th:nth-child(8),.pdf-table td:nth-child(8){width:18%;}
    .grand-total{display:flex;justify-content:flex-end;align-items:center;gap:8px;padding:10px 12px;border-radius:16px;background:linear-gradient(135deg,#dfeefe 0%,#ffffff 100%);border:1px solid #cfe0f4;box-shadow:0 12px 24px rgba(20,45,84,.05);}
    .grand-total span{font-size:9px;text-transform:uppercase;letter-spacing:.7px;color:var(--muted);}
    .grand-total strong{font-size:18px;letter-spacing:-.6px;color:var(--blue-dark);}
    .footer{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:10px;padding-top:8px;border-top:1px solid var(--line);font-size:8.8px;color:var(--muted);}
    @page{size:A4 portrait;margin:0;}
    @media print{
      html,body,*{-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;}
      html,body{width:210mm;height:auto;}
      body{background:#eef3f8 !important;padding:10mm 8mm !important;display:flex !important;justify-content:center !important;}
      .sheet{width:194mm !important;max-width:194mm !important;margin:0 auto !important;padding:18px 16px 20px !important;}
    }
  </style>
</head>
<body>
  <main class="sheet">
    <section class="hero">
      <div class="hero-top">
        <div class="brand">
          <img src="${getFinanceBrandLogoUrl()}" alt="Gestão.com" class="brand-mark">
          <div class="brand-copy">
            <small>Relatório Executivo Financeiro</small>
            <h1>${escapeFinHtml(reportModeLabel)} consolidado(s)</h1>
            <p>Painel analítico com visão operacional, filtros aplicados, desempenho financeiro e detalhamento diário para acompanhamento gerencial.</p>
          </div>
        </div>
      </div>
    </section>
    <section class="content">${mainSections}</section>
    ${shouldGroupFinanceReportByDate()?`<section class="grand-total"><span>Total geral pelas datas</span><strong>${fmt(groupedGrandTotal)}</strong></section>`:''}
    <footer class="footer">
      <span>Documento interno para conferência financeira.</span>
      <span>Emitido por ${escapeFinHtml(currentUser?.nome||'Sistema')}</span>
    </footer>
  </main>
</body>
</html>`;
}

function buildFinanceComprovantePdfHtml(context){
  const generatedAt=formatFinDateTimeLabel(finReportGeneratedAt||new Date().toISOString());
  return`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Comprovante Diário de Pagamentos</title>
  <style>
    :root{color-scheme:light only;--blue:#0d72b9;--blue-dark:#0b4f86;--ink:#16233a;--muted:#6c7a91;--line:#dce6f1;--soft:#f4f8fc;--soft-2:#eef4fb;--green:#178a54;--red:#c43d4b;--amber:#b7791f;}
    *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
    html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}
    body{margin:0;padding:10mm 8mm;font-family:Arial,sans-serif;color:var(--ink);background:#eef3f8;display:flex;justify-content:center;}
    .sheet{width:194mm;max-width:194mm;margin:0 auto;padding:18px 16px 20px;}
    .hero{position:relative;overflow:hidden;border-radius:22px;background:linear-gradient(135deg,var(--blue-dark) 0%,var(--blue) 58%,#1f8cd8 100%);padding:18px 18px 16px;color:#fff;box-shadow:0 24px 54px rgba(13,114,185,.22);}
    .hero::after{content:'';position:absolute;right:-90px;top:-80px;width:260px;height:260px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.24) 0%,rgba(255,255,255,0) 70%);}
    .hero-top{display:block;position:relative;z-index:1;}
    .brand{display:flex;align-items:center;gap:12px;min-width:0;}
    .brand-mark{width:74px;height:auto;object-fit:contain;filter:drop-shadow(0 10px 18px rgba(7,31,56,.18));flex-shrink:0;}
    .brand-copy small{display:block;font-size:10px;letter-spacing:1px;text-transform:uppercase;opacity:.76;margin-bottom:6px;}
    .brand-copy h1{margin:0;font-size:19px;line-height:1.05;letter-spacing:-.8px;}
    .brand-copy p{margin:6px 0 0;font-size:9.8px;line-height:1.45;max-width:none;color:rgba(255,255,255,.82);}
    .summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:10px;}
    .summary-card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:10px 11px;box-shadow:0 12px 24px rgba(20,45,84,.06);}
    .summary-card span{display:block;font-size:9px;text-transform:uppercase;letter-spacing:.55px;color:var(--muted);margin-bottom:6px;}
    .summary-card strong{display:block;font-size:16px;letter-spacing:-.5px;color:var(--ink);}
    .summary-card em{display:block;font-style:normal;font-size:9px;color:var(--muted);margin-top:4px;}
    .summary-card.primary strong{color:var(--blue-dark);}
    .summary-card.success strong{color:var(--green);}
    .summary-card.warn{border-color:#f3d2d5;background:#fff7f7;}
    .summary-card.warn strong{color:var(--red);}
    .detail-strip{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:8px;}
    .detail-card{padding:9px 10px;border-radius:14px;background:var(--soft);border:1px solid var(--line);}
    .detail-card span{display:block;font-size:8.5px;text-transform:uppercase;letter-spacing:.7px;color:var(--muted);margin-bottom:5px;}
    .detail-card strong{display:block;font-size:11px;line-height:1.25;color:var(--ink);}
    .content{margin-top:12px;display:flex;flex-direction:column;gap:10px;}
    .section{background:#fff;border:1px solid var(--line);border-radius:18px;padding:8px 8px 7px;box-shadow:0 12px 24px rgba(20,45,84,.05);page-break-inside:auto;break-inside:auto;}
    .section-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:14px;background:linear-gradient(180deg,var(--soft) 0%,var(--soft-2) 100%);border:1px solid var(--line);margin-bottom:8px;}
    .section-head strong{display:block;font-size:13px;color:var(--ink);}
    .section-head span{display:block;font-size:9px;color:var(--muted);margin-top:2px;}
    .section-total{font-size:15px;font-weight:700;color:var(--blue-dark);white-space:nowrap;}
    .section-total.paid-total{color:var(--green);}
    .section-total.open-total{color:var(--red);}
    .caption{font-size:8.6px;color:var(--muted);padding:0 4px 8px;}
    .empty{padding:16px 12px;border:1px dashed var(--line);border-radius:14px;background:#fbfdff;font-size:10px;color:var(--muted);text-align:center;}
    .pdf-table{width:100%;border-collapse:collapse;table-layout:fixed;}
    .pdf-table thead{display:table-header-group;}
    .pdf-table tfoot{display:table-footer-group;}
    .pdf-table th{padding:6px 4px;background:#f7fafd;border-bottom:1px solid var(--line);font-size:8px;text-transform:uppercase;letter-spacing:.45px;color:var(--muted);text-align:left;}
    .pdf-table td{padding:6px 4px;border-bottom:1px solid #edf2f7;font-size:8.8px;vertical-align:top;color:var(--ink);word-wrap:break-word;}
    .pdf-table tbody tr:last-child td{border-bottom:none;}
    .pdf-table td strong{display:block;font-size:9.2px;color:var(--ink);}
    .open-table td:nth-child(3){color:var(--red);font-weight:700;}
    .paid-table th:nth-child(1),.paid-table td:nth-child(1){width:30%;}
    .paid-table th:nth-child(2),.paid-table td:nth-child(2){width:26%;}
    .paid-table th:nth-child(3),.paid-table td:nth-child(3){width:20%;}
    .paid-table th:nth-child(4),.paid-table td:nth-child(4){width:24%;}
    .open-table th:nth-child(1),.open-table td:nth-child(1){width:27%;}
    .open-table th:nth-child(2),.open-table td:nth-child(2){width:23%;}
    .open-table th:nth-child(3),.open-table td:nth-child(3){width:18%;}
    .open-table th:nth-child(4),.open-table td:nth-child(4){width:18%;}
    .open-table th:nth-child(5),.open-table td:nth-child(5){width:14%;}
    .footer{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:10px;padding-top:8px;border-top:1px solid var(--line);font-size:8.8px;color:var(--muted);}
    @page{size:A4 portrait;margin:0;}
    @media print{
      html,body,*{-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;}
      html,body{width:210mm;height:auto;}
      body{background:#eef3f8 !important;padding:10mm 8mm !important;display:flex !important;justify-content:center !important;}
      .sheet{width:194mm !important;max-width:194mm !important;margin:0 auto !important;padding:18px 16px 20px !important;}
    }
  </style>
</head>
<body>
  <main class="sheet">
    <section class="hero">
      <div class="hero-top">
        <div class="brand">
          <img src="${getFinanceBrandLogoUrl()}" alt="Gestão.com" class="brand-mark">
          <div class="brand-copy">
            <small>Relatório Executivo Financeiro</small>
            <h1>${escapeFinHtml(context.meta.heroTitle)}</h1>
            <p>${escapeFinHtml(context.meta.heroText)}</p>
          </div>
        </div>
      </div>
    </section>
    <section class="summary">
      <article class="summary-card primary"><span>Data-base</span><strong>${fmtD(context.targetDate)}</strong><em>Conferência diária</em></article>
      <article class="summary-card primary"><span>${escapeFinHtml(context.meta.totalDayLabel)}</span><strong>${fmt(context.totalDay)}</strong><em>Total consolidado da data-base</em></article>
      <article class="summary-card success"><span>${escapeFinHtml(context.meta.paidSectionTitle)}</span><strong>${fmt(context.totalPaid)}</strong><em>${context.paid.length} registro(s)</em></article>
      <article class="summary-card warn"><span>${escapeFinHtml(context.meta.openSectionTitle)}</span><strong>${fmt(context.totalOpen)}</strong><em>${context.open.length} registro(s)</em></article>
    </section>
    <section class="content">
      <section class="section">
        <div class="section-head">
          <div>
            <strong>${escapeFinHtml(context.meta.paidSectionTitle)}</strong>
            <span>${context.paid.length} registro(s)</span>
          </div>
          <div class="section-total paid-total">${fmt(context.totalPaid)}</div>
        </div>
        <div class="caption">Itens efetivados na data-base do comprovante.</div>
        ${context.paid.length?`<table class="pdf-table paid-table"><thead><tr><th>${escapeFinHtml(context.meta.partyColumn)}</th><th>Empresa</th><th>${escapeFinHtml(context.meta.paidValueColumn)}</th><th>Data do Pagamento</th></tr></thead><tbody>${context.paid.map(parcela=>`<tr><td><strong>${escapeFinHtml(getParcelaPartyName(parcela))}</strong></td><td>${escapeFinHtml(getFinanceReportCompanyLabel(parcela))}</td><td>${fmt(parcela.valor_pago||0)}</td><td>${parcela.data_pagamento?fmtD(parcela.data_pagamento):'—'}</td></tr>`).join('')}</tbody></table>`:`<div class="empty">${escapeFinHtml(context.meta.settledEmpty)}</div>`}
      </section>
      <section class="section">
        <div class="section-head">
          <div>
            <strong>${escapeFinHtml(context.meta.openSectionTitle)}</strong>
            <span>${context.open.length} registro(s)</span>
          </div>
          <div class="section-total open-total">${fmt(context.totalOpen)}</div>
        </div>
        <div class="caption">Pendências com vencimento na mesma data-base e que não foram quitadas.</div>
        ${context.open.length?`<table class="pdf-table open-table"><thead><tr><th>${escapeFinHtml(context.meta.partyColumn)}</th><th>Empresa</th><th>${escapeFinHtml(context.meta.openValueColumn)}</th><th>Vencimento</th><th>Status</th></tr></thead><tbody>${context.open.map(parcela=>`<tr><td><strong>${escapeFinHtml(getParcelaPartyName(parcela))}</strong></td><td>${escapeFinHtml(getFinanceReportCompanyLabel(parcela))}</td><td>${fmt(parcela.valor||0)}</td><td>${parcela.vencimento?fmtD(parcela.vencimento):'—'}</td><td>${escapeFinHtml(({pendente:'Pendente',atrasado:'Atrasado'}[getParcelaFinancialStatus(parcela)]||getParcelaFinancialStatus(parcela)))}</td></tr>`).join('')}</tbody></table>`:`<div class="empty">${escapeFinHtml(context.meta.openEmpty)}</div>`}
      </section>
    </section>
    <footer class="footer">
      <span>${escapeFinHtml(context.meta.dailyLabel)}</span>
      <span>Emitido por ${escapeFinHtml(context.generatedBy)}</span>
    </footer>
  </main>
</body>
</html>`;
}

function openFinanceiroPdfPreview(){
  const isReceipt=finDocumentMode==='receipt';
  finReportGeneratedAt=new Date().toISOString();
  finPdfPreviewReady=false;
  const frame=document.getElementById('finPdfPreviewFrame');
  const title=document.getElementById('finPdfPreviewTitle');
  const subtitle=document.getElementById('finPdfPreviewSubtitle');
  if(isReceipt){
    const context=getFinanceComprovanteContext();
    if(!context.paid.length&&!context.open.length){
      showToast('Não há pagamentos do dia para gerar o comprovante.');
      return;
    }
    if(title)title.textContent='Pré-visualização PDF · Comprovante diário';
    if(subtitle)subtitle.textContent='Confira o comprovante do dia antes de salvar em PDF.';
    if(frame){
      frame.onload=()=>{finPdfPreviewReady=true;};
      frame.srcdoc=buildFinanceComprovantePdfHtml(context);
    }
  }else{
    const context=getFinanceReportContext();
    if(!context.list.length){
      showToast('Gere um relatório com dados antes de abrir a pré-visualização em PDF.');
      return;
    }
    if(title)title.textContent=`Pré-visualização PDF · ${finView==='recebimento'?'Recebimentos':'Pagamentos'}`;
    if(subtitle)subtitle.textContent='Confira o layout final e, se estiver tudo certo, salve em PDF.';
    if(frame){
      frame.onload=()=>{finPdfPreviewReady=true;};
      frame.srcdoc=buildFinanceReportPdfHtml(context);
    }
  }
  document.getElementById('finPdfPreviewModal').style.display='flex';
}

function closeFinanceiroPdfPreview(){
  finPdfPreviewReady=false;
  const frame=document.getElementById('finPdfPreviewFrame');
  if(frame){
    frame.onload=null;
    frame.srcdoc='';
  }
  closeModal('finPdfPreviewModal');
}

function printFinanceiroPdfPreview(){
  const frame=document.getElementById('finPdfPreviewFrame');
  if(!frame||!frame.contentWindow){
    showToast('Não foi possível abrir a impressão do PDF.');
    return;
  }
  if(!finPdfPreviewReady){
    showToast('Aguarde a pré-visualização carregar completamente.');
    return;
  }
  frame.contentWindow.focus();
  frame.contentWindow.print();
}

function populateFinanceiroReportPartyFilter(sourceList){
  const select=document.getElementById('finReportParty');
  if(!select)return;
  const current=select.value;
  const meta=getFinViewMeta();
  const list=sourceList||getFinanceiroSnapshot().allInPeriod;
  let options='';
  if(finView==='recebimento'){
    const ids=[...new Set(list.map(p=>toEntityId(p.cliente_id)).filter(Boolean))];
    options=ids.map(id=>`<option value="${id}">${escapeFinHtml(getCl(id).nome||'—')}</option>`).join('');
  }else{
    const names=[...new Set(list.map(p=>getParcelaPartyName(p)).filter(name=>name&&name!=='—'))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    options=names.map(name=>`<option value="${escapeFinHtml(name)}">${escapeFinHtml(name)}</option>`).join('');
  }
  select.innerHTML=`<option value="">${getFinanceReportPartyLabel()}</option>${options}`;
  if(current&&Array.from(select.options).some(option=>option.value===current))select.value=current;
}

function syncFinanceDocumentViewUI(){
  const title=document.getElementById('finReportTitle');
  const description=document.getElementById('finReportDescription');
  const select=document.getElementById('finReportParty');
  const generateBtn=document.getElementById('finDocumentGenerateBtn');
  if(finDocumentMode==='receipt'){
    const context=getFinanceComprovanteContext();
    if(title)title.textContent=context.meta.title;
    if(description)description.textContent=`Documento operacional da data ${fmtD(context.targetDate)} com itens efetivados e pendências que permaneceram em aberto.`;
    if(select)select.style.display='none';
    if(generateBtn)generateBtn.textContent='Gerar comprovante';
    return;
  }
  const meta=getFinViewMeta();
  if(title)title.textContent=`Relatório Interno de ${finView==='recebimento'?'Recebimentos':'Pagamentos'}`;
  if(description)description.textContent=`Filtre por ${meta.partyLabel.toLowerCase()} e período para gerar um relatório interno resumido.`;
  if(select)select.style.display='';
  if(generateBtn)generateBtn.textContent='Gerar relatório';
}

function openFinanceiroReportView(){
  finDocumentMode='report';
  const main=document.getElementById('financeiroMainView');
  const report=document.getElementById('financeiroReportView');
  if(main)main.style.display='none';
  if(report)report.style.display='block';
  const snapshot=getFinanceiroSnapshot();
  populateFinanceiroReportPartyFilter(snapshot.allInPeriod);
  syncFinanceDocumentViewUI();
  generateFinanceiroReport(snapshot);
}

function openFinanceiroComprovanteView(){
  finDocumentMode='receipt';
  const main=document.getElementById('financeiroMainView');
  const report=document.getElementById('financeiroReportView');
  if(main)main.style.display='none';
  if(report)report.style.display='block';
  syncFinanceDocumentViewUI();
  generateFinanceiroComprovante();
}

function backToFinanceiroMainView(){
  const main=document.getElementById('financeiroMainView');
  const report=document.getElementById('financeiroReportView');
  if(main)main.style.display='block';
  if(report)report.style.display='none';
}

function generateFinanceiroReport(snapshot=getFinanceiroSnapshot()){
  const host=document.getElementById('financeiroReportContent');
  if(!host)return;
  const context=getFinanceReportContext(snapshot);
  const{meta,list}=context;
  finReportGeneratedAt=new Date().toISOString();
  if(!list.length){
    host.innerHTML='<div class="tarefa-report-empty">Nenhum lançamento encontrado com os filtros selecionados.</div>';
    return;
  }
  const groups=getFinanceReportGroups(list,snapshot.dateType);
  const reportTableHtml=shouldGroupFinanceReportByDate()
    ? buildFinanceReportGroupedContent(groups)
    : buildFinanceReportTable(list.map(buildFinanceReportRow).join(''));
  const autor=currentUser?.nome||'Sistema';
  host.innerHTML=`${reportTableHtml}
    <div class="tarefa-report-footer">Gerado por ${escapeFinHtml(autor)} em ${formatFinDateTimeLabel(finReportGeneratedAt)}</div>`;
}

function setFinView(view,el){
  finView=view==='pagamento'?'pagamento':'recebimento';
  document.querySelectorAll('#page-financeiro [data-fin-view]').forEach(btn=>btn.classList.toggle('active',btn===el?true:btn.dataset.finView===finView));
  finStatusFilter=null;
  selParcelas.clear();
  renderFinanceiro();
}
function syncFinanceViewUI(){
  const meta=getFinViewMeta();
  const subtitle=document.getElementById('finPageSubtitle');
  const launchBtn=document.getElementById('finLaunchBtn');
  const receiptBtn=document.getElementById('finReceiptBtn');
  const listTitle=document.getElementById('finListTitle');
  const timelineTitle=document.getElementById('finTimelineTitle');
  if(subtitle)subtitle.textContent=meta.subtitle;
  if(launchBtn)launchBtn.textContent=meta.launch;
  if(receiptBtn)receiptBtn.style.display='';
  if(listTitle)listTitle.textContent=meta.listTitle;
  if(timelineTitle)timelineTitle.textContent=meta.timelineTitle;
  syncFinanceDocumentViewUI();
}

function getFinCols(){
  if(!finColVis){
    const saved=localStorage.getItem('gestaopro-fin-cols');
    if(saved){
      try{finColVis=JSON.parse(saved);}catch{finColVis=null;}
    }
    if(!finColVis){finColVis={};FIN_COLS.forEach(col=>finColVis[col.id]=col.def);}
    FIN_COLS.forEach(col=>{if(typeof finColVis[col.id]!=='boolean')finColVis[col.id]=col.def;});
  }
  return finColVis;
}
function persistFinCols(){localStorage.setItem('gestaopro-fin-cols',JSON.stringify(getFinCols()));}
function toggleFinColPicker(){
  const picker=document.getElementById('finColPicker');
  if(!picker)return;
  if(picker.style.display==='none'){
    const cols=getFinCols();
    document.getElementById('finColOptions').innerHTML=FIN_COLS.map(col=>`
      <label style="display:flex;align-items:center;gap:7px;padding:4px 0;font-size:12px;cursor:pointer">
        <input type="checkbox" ${cols[col.id]?'checked':''} onchange="setFinCol('${col.id}',this.checked)"> ${col.label}
      </label>`).join('');
    picker.style.display='block';
  } else picker.style.display='none';
}
function setFinCol(id,val){getFinCols()[id]=val;persistFinCols();renderFinanceiro();}
document.addEventListener('click',e=>{
  const picker=document.getElementById('finColPicker');
  if(picker&&picker.style.display==='block'&&!picker.contains(e.target)&&!e.target.closest('[onclick="toggleFinColPicker()"]'))picker.style.display='none';
});

function getParcelaOpenRemainder(parcelaId){
  const linked=parcelas.filter(item=>item.parcial_origem_id===parcelaId&&item.status!=='pago');
  return linked.length?linked[linked.length-1]:null;
}
function getParcelaNextBaixaTarget(parcela){
  if(!parcela)return null;
  if(parcela.status==='pendente'||parcela.status==='atrasado')return parcela;
  if(parcela.status!=='pago_parcial')return null;
  let current=parcela;
  let remainder=getParcelaOpenRemainder(current.id);
  while(remainder&&remainder.status==='pago_parcial'){
    current=remainder;
    remainder=getParcelaOpenRemainder(current.id);
  }
  return remainder&&(remainder.status==='pendente'||remainder.status==='atrasado')?remainder:null;
}
function getParcelaActionMeta(parcela){
  const nextTarget=getParcelaNextBaixaTarget(parcela);
  if(parcela.status==='pago')return{label:'↩',title:'Desfazer pagamento'};
  if(parcela.status==='pago_parcial'&&nextTarget)return{label:'💸',title:'Baixar saldo restante'};
  if(parcela.status==='pago_parcial')return{label:'↩',title:'Desfazer baixa parcial'};
  return{label:'✅',title:'Marcar pago'};
}
function getFinBaseParcelas(list){
  return finView==='recebimento'?list.filter(p=>!p.is_entrada):list;
}
function renderFinPartyFilter(list){
  const meta=getFinViewMeta();
  const sel=document.getElementById('finClientFilter');
  if(!sel)return;
  const cur=sel.value;
  let options='';
  if(finView==='recebimento'){
    const ids=[...new Set(list.map(p=>p.cliente_id).filter(Boolean))];
    options=ids.map(id=>`<option value="${id}">${getCl(id).nome}</option>`).join('');
  }else{
    const names=[...new Set(list.map(p=>getParcelaPartyName(p)).filter(name=>name&&name!=='—'))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    options=names.map(name=>`<option value="${name}">${name}</option>`).join('');
  }
  sel.innerHTML=`<option value="">${meta.partyFilterEmpty}</option>${options}`;
  sel.value=Array.from(sel.options).some(opt=>opt.value===cur)?cur:'';
}

function setFinPeriod(p,el){
  finPeriod=p;
  document.querySelectorAll('#page-financeiro .filter-chip').forEach(c=>c.classList.remove('active'));
  el.classList.add('active');
  document.getElementById('customPicker').style.display=p==='custom'?'flex':'none';
  if(p!=='custom')renderFinanceiro();
}
function getFinRange(){
  const now=getAppTodayDate();
  if(finPeriod==='hoje'){const d=todayStr();return[d,d];}
  if(finPeriod==='semana'){const d=new Date(now);d.setDate(d.getDate()-d.getDay());const e=new Date(d);e.setDate(e.getDate()+6);return[toLocalDateInputValue(d),toLocalDateInputValue(e)];}
  if(finPeriod==='mes'){const f=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-01`;const lD=new Date(now.getFullYear(),now.getMonth()+1,0);return[f,toLocalDateInputValue(lD)];}
  if(finPeriod==='ano'){return[`${now.getFullYear()}-01-01`,`${now.getFullYear()}-12-31`];}
  if(finPeriod==='custom'){return[document.getElementById('finFrom').value||'2020-01-01',document.getElementById('finTo').value||'2030-12-31'];}
  return['2020-01-01','2030-12-31'];
}
function getFinDateType(){return document.querySelector('input[name="finDateType"]:checked')?.value||'vencimento';}

function renderFinanceiro(){
  syncFinanceViewUI();
  const snapshot=getFinanceiroSnapshot();
  const{dateType,meta,allInPeriod,list,baseList,settledInPeriod,overdueInPeriod,pendingInPeriod}=snapshot;
  const cols=getFinCols();
  const fat=snapshot.totalValue;
  const rec=snapshot.settledValue;
  const atras=snapshot.overdueValue;
  const pend=snapshot.pendingValue;

  // #5: clickable cards apply status filter
  const activeCard=finStatusFilter;
  document.getElementById('finSummary').innerHTML=`
    <div class="stat-card" style="border-top:3px solid var(--accent);cursor:pointer;${activeCard===null?'':'opacity:.7'}" onclick="setFinStatusFilter(null)"><div class="stat-label">${meta.totalLabel}</div><div class="stat-value" style="font-size:18px">${fmt(fat)}</div><div class="stat-sub">no período</div></div>
    <div class="stat-card" style="border-top:3px solid var(--green);cursor:pointer;${activeCard==='pago'?'box-shadow:0 0 0 2px var(--green)':''}" onclick="setFinStatusFilter('pago')"><div class="stat-label">${meta.settledLabel}</div><div class="stat-value" style="font-size:18px;color:var(--green)">${fmt(rec)}</div><div class="stat-sub">${settledInPeriod.length} parcelas</div></div>
    <div class="stat-card" style="border-top:3px solid var(--red);cursor:pointer;${activeCard==='atrasado'?'box-shadow:0 0 0 2px var(--red)':''}" onclick="setFinStatusFilter('atrasado')"><div class="stat-label">${meta.overdueLabel}</div><div class="stat-value" style="font-size:18px;color:var(--red)">${fmt(atras)}</div><div class="stat-sub">${overdueInPeriod.length} parcelas</div></div>
    <div class="stat-card" style="border-top:3px solid var(--yellow);cursor:pointer;${activeCard==='pendente'?'box-shadow:0 0 0 2px var(--yellow)':''}" onclick="setFinStatusFilter('pendente')"><div class="stat-label">${meta.pendingLabel}</div><div class="stat-value" style="font-size:18px;color:var(--yellow)">${fmt(pend)}</div><div class="stat-sub">${pendingInPeriod.length} parcelas</div></div>`;

  const pl={hoje:'Hoje',semana:'Esta Semana',mes:'Este Mês',ano:'Este Ano',custom:'Período personalizado'};
  document.getElementById('finPeriodLabel').textContent=pl[finPeriod]||'';
  const sfEl=document.getElementById('finStatusFilter');
  if(sfEl)sfEl.style.display=finStatusFilter?'inline':'none';

  const FORMA_LABEL={pix:'Pix',cartao:'Cartão',dinheiro:'Dinheiro',transferencia:'Transferência',boleto:'Boleto',outro:'Outro'};
  const STATUS_BADGE2={pago:'badge-green',pago_parcial:'badge-blue',atrasado:'badge-red',pendente:'badge-yellow'};
  const STATUS_LABEL2={pago:'Pago',pago_parcial:'Parcial',atrasado:'Atrasado',pendente:'Pendente'};

  let ths='<tr><th data-col-key="select" style="width:28px"><input type="checkbox" id="selAll" onchange="toggleSelAll(this)"></th>';
  if(cols.cliente)ths+=`<th data-col-key="cliente">${meta.partyLabel}</th>`;
  if(cols.empresa)ths+='<th data-col-key="empresa">Empresa</th>';
  if(cols.centro_custo)ths+=`<th data-col-key="centro_custo">${meta.centerLabel}</th>`;
  if(cols.categoria)ths+=`<th data-col-key="categoria">${meta.categoryLabel}</th>`;
  if(cols.parcela)ths+='<th data-col-key="parcela">Parcela</th>';
  if(cols.vencimento)ths+='<th data-col-key="vencimento">Vencimento</th>';
  if(cols.data_pagamento)ths+='<th data-col-key="data_pagamento">Dt. Pagamento</th>';
  if(cols.valor)ths+='<th data-col-key="valor">Valor</th>';
  if(cols.valor_pago)ths+='<th data-col-key="valor_pago">Vl. Pago</th>';
  if(cols.descricao)ths+='<th data-col-key="descricao">Descrição</th>';
  if(cols.forma_pgto)ths+='<th data-col-key="forma_pgto">Forma Pgto</th>';
  if(cols.status)ths+='<th data-col-key="status">Status</th>';
  ths+='<th data-col-key="acoes">Ações</th></tr>';
  const thead=document.getElementById('finThead');
  if(thead)thead.innerHTML=ths;

  // #9 descrição + #1 data pgto + #2 valor pago + #10 checkbox
  document.getElementById('finBody').innerHTML=list.map(p=>{
    const partyName=getParcelaPartyName(p);
    const finStatus=getParcelaFinancialStatus(p);
    const sb2=STATUS_BADGE2[finStatus]||'badge-gray';
    const checked=selParcelas.has(p.id)?'checked':'';
    const actionMeta=getParcelaActionMeta(p);
    return`<tr>
      <td><input type="checkbox" data-pid="${p.id}" ${checked} onchange="toggleSelParcela(${p.id},this)"></td>
      ${cols.cliente?`<td style="font-weight:600">${partyName}</td>`:''}
      ${cols.empresa?`<td style="font-size:12px;color:var(--text2)">${getFinanceReportCompanyLabel(p)}</td>`:''}
      ${cols.centro_custo?`<td style="font-size:12px;color:var(--muted)">${p.centro_custo||'—'}</td>`:''}
      ${cols.categoria?`<td><span class="badge badge-purple" style="font-size:11px">${p.categoria||'—'}</span></td>`:''}
      ${cols.parcela?`<td style="font-size:12px;color:var(--muted)">${p.is_entrada?'Entrada':`${p.num}/${p.total}`}</td>`:''}
      ${cols.vencimento?`<td style="font-family:'DM Mono',monospace;font-size:12px">${fmtD(p.vencimento)}</td>`:''}
      ${cols.data_pagamento?`<td style="font-family:'DM Mono',monospace;font-size:12px;color:${p.data_pagamento?'var(--green)':'var(--muted)'}">${p.data_pagamento?fmtD(p.data_pagamento):'—'}</td>`:''}
      ${cols.valor?`<td style="font-family:'DM Mono',monospace;font-weight:700">${fmt(getParcelaDisplayValor(p))}</td>`:''}
      ${cols.valor_pago?`<td style="font-family:'DM Mono',monospace;font-size:12px;color:var(--green)">${p.valor_pago?fmt(p.valor_pago):'—'}</td>`:''}
      ${cols.descricao?`<td style="font-size:12px;color:var(--muted);max-width:120px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${p.obs||''}">${p.obs||'—'}</td>`:''}
      ${cols.forma_pgto?`<td style="font-size:11px">${p.forma_pgto?FORMA_LABEL[p.forma_pgto]||p.forma_pgto:'—'}</td>`:''}
      ${cols.status?`<td><span class="badge ${sb2}">${STATUS_LABEL2[finStatus]||finStatus}</span></td>`:''}
      <td><div class="tbl-actions">
        <button class="btn btn-ghost btn-xs" onclick="openEditParcela(${p.id})">✏️</button>
        <button class="btn btn-ghost btn-xs" title="${actionMeta.title}" onclick="togglePago(${p.id})">${actionMeta.label}</button>
        <button class="btn btn-danger btn-xs" onclick="confirmarExclusaoParcela(${p.id})">✕</button>
      </div></td>
    </tr>`;
  }).join('');

  updateSelBar();
  renderFinPartyFilter(allInPeriod);
  if(document.getElementById('financeiroReportView')?.style.display==='block'){
    if(finDocumentMode==='receipt'){
      syncFinanceDocumentViewUI();
      generateFinanceiroComprovante();
    }else{
      populateFinanceiroReportPartyFilter(allInPeriod);
      generateFinanceiroReport(snapshot);
    }
  }
  refreshResizableTables();
}

// #5 status filter
function setFinStatusFilter(st){finStatusFilter=st;renderFinanceiro();}
function clearFinStatusFilter(){finStatusFilter=null;renderFinanceiro();}

// #1 & #2 toggle pago — asks for date and partial amount
async function togglePago(pid){
  const p=parcelas.find(x=>x.id===pid);if(!p)return;
  const nextTarget=getParcelaNextBaixaTarget(p);
  if(nextTarget){
    openBaixaPagamentoModal(nextTarget.id);
    return;
  }
  if(p.status==='pago'||p.status==='pago_parcial'){
    try{
      const { error } = await sb.rpc('fn_estorno_parcela', { p_parcela_id: Number(pid) });
      if(error)throw error;
      await loadAll();
      renderFinanceiro();renderDashboard();showToast('Desmarcado.');
    }catch(error){
      alert(error.message||'Não foi possível desfazer o pagamento.');
    }
    return;
  }
  openBaixaPagamentoModal(pid);
}

function openBaixaPagamentoModal(pid){
  const parcela=parcelas.find(item=>item.id===pid);if(!parcela)return;
  const meta=FIN_VIEW_META[getParcelaTipo(parcela)]||FIN_VIEW_META.recebimento;
  document.getElementById('bpId').value=pid;
  document.getElementById('bpTitle').textContent=meta.baixaTitle;
  document.getElementById('bpSubtitle').textContent=meta.baixaSubtitle;
  document.getElementById('bpPartyLabel').textContent=meta.partyLabel;
  document.getElementById('bpHint').textContent=meta.baixaHint;
  document.getElementById('bpCliente').value=getParcelaPartyName(parcela);
  document.getElementById('bpVencimento').value=fmtD(parcela.vencimento);
  document.getElementById('bpValorOriginal').value=fmt(parcela.valor);
  document.getElementById('bpDataPgto').value=todayStr();
  document.getElementById('bpValorPago').value=Number(parcela.valor).toFixed(2);
  document.getElementById('bpForma').value=parcela.forma_pgto||'';
  document.getElementById('bpObs').value=parcela.obs||'';
  document.getElementById('baixaPagamentoModal').style.display='flex';
}

async function saveBaixaPagamento(){
  const pid=toEntityId(document.getElementById('bpId').value);
  const parcela=parcelas.find(item=>item.id===pid);if(!parcela)return;
  const dataPgto=document.getElementById('bpDataPgto').value;
  const valorPago=parseFloat(document.getElementById('bpValorPago').value);
  const formaPgto=document.getElementById('bpForma').value||null;
  const obs=document.getElementById('bpObs').value||parcela.obs||'';
  try{
    const { error } = await sb.rpc('fn_baixa_parcela', {
      p_parcela_id: Number(pid),
      p_valor_pago: valorPago,
      p_forma_pgto: formaPgto,
      p_data_pgto: dataPgto
    });
    if(error)throw error;

    if(obs!==String(parcela.obs||'')){
      const { error: obsError } = await sb.from('parcelas').update({ observacoes: obs }).eq('id', Number(pid));
      if(obsError)throw obsError;
    }

    await loadAll();
  }catch(err){
    alert(err.message||'Não foi possível registrar a baixa.');
    return;
  }
  closeModal('baixaPagamentoModal');
  renderFinanceiro();renderDashboard();showToast(valorPago<Number(parcela.valor)?'Baixa parcial registrada!':'Pagamento baixado!');
}

function openEditParcela(pid){
  const p=parcelas.find(x=>x.id===pid);if(!p)return;
  document.getElementById('epId').value=pid;
  document.getElementById('epValor').value=p.valor;
  document.getElementById('epValorPago').value=p.valor_pago||'';
  document.getElementById('epVenc').value=p.vencimento;
  document.getElementById('epDataPgto').value=p.data_pagamento||'';
  document.getElementById('epStatus').value=p.status||'pendente';
  document.getElementById('epForma').value=p.forma_pgto||'';
  document.getElementById('epObs').value=p.obs||'';
  document.getElementById('editParcelaModal').style.display='flex';
}
function epStatusChange(){
  const st=document.getElementById('epStatus').value;
  if(st==='pago'&&!document.getElementById('epDataPgto').value)document.getElementById('epDataPgto').value=todayStr();
}
async function saveEditParcela(){
  const pid=toEntityId(document.getElementById('epId').value);
  const vpStr=document.getElementById('epValorPago').value;
  const obj={
    valor:parseFloat(document.getElementById('epValor').value),
    valor_pago:vpStr?parseFloat(vpStr):null,
    vencimento:document.getElementById('epVenc').value,
    data_pagamento:document.getElementById('epDataPgto').value||null,
    status:document.getElementById('epStatus').value,
    forma_pgto:document.getElementById('epForma').value||null,
    observacoes:document.getElementById('epObs').value
  };
  if((obj.status==='pago_parcial'||obj.status==='pago')&&(obj.valor_pago===null||obj.valor_pago<=0||obj.valor_pago>obj.valor)){
    alert('O valor pago deve ser maior que zero e menor ou igual ao valor da parcela.');
    return;
  }
  try{
    const { error } = await sb.rpc('fn_atualizar_parcela_manual', {
      p_parcela_id: Number(pid),
      p_valor: obj.valor,
      p_vencimento: obj.vencimento,
      p_status: obj.status,
      p_valor_pago: obj.valor_pago,
      p_forma_pgto: obj.forma_pgto,
      p_data_pgto: obj.data_pagamento,
      p_observacoes: obj.observacoes
    });
    if(error)throw error;
    await loadAll();
  }catch(error){
    alert(error.message||'Não foi possível atualizar a parcela.');
    return;
  }
  closeModal('editParcelaModal');renderFinanceiro();renderDashboard();showToast('Parcela atualizada!');
}

// #11 delete with confirmation
function confirmarExclusaoParcela(pid){
  const p=parcelas.find(x=>x.id===pid);if(!p)return;
  const grupoId=Number(p.grupo_id)||null;
  const temGrupo=grupoId!==null&&parcelas.filter(x=>Number(x.grupo_id)===grupoId).length>1;
  if(temGrupo){
    const op=confirm('Esta parcela faz parte de um grupo recorrente. Clique OK para excluir ESTA e as PRÓXIMAS parcelas do grupo. Clique Cancelar para excluir apenas esta.');
    if(op){excluirGrupoParcelas(pid);}else{excluirParcela(pid);}
  } else {
    if(confirm('Excluir esta parcela?'))excluirParcela(pid);
  }
}
async function excluirParcela(pid){
  try{
    const { error } = await sb.rpc('fn_excluir_parcela_manual', { p_parcela_id: Number(pid) });
    if(error)throw error;
    await loadAll();
  }catch(error){
    alert(error.message||'Não foi possível excluir a parcela.');
    return;
  }
  renderFinanceiro();showToast('Parcela excluída.');
}
async function excluirGrupoParcelas(pid){
  try{
    const { error } = await sb.rpc('fn_excluir_grupo_parcelas', { p_parcela_id: Number(pid) });
    if(error)throw error;
    await loadAll();
  }catch(error){
    alert(error.message||'Não foi possível excluir o grupo.');
    return;
  }
  renderFinanceiro();showToast('Grupo excluído.');
}

// #10 selection
function toggleSelParcela(pid,cb){
  if(cb.checked)selParcelas.add(pid);else selParcelas.delete(pid);
  updateSelBar();
}
function toggleSelAll(cb){
  document.querySelectorAll('#finBody input[type=checkbox]').forEach(el=>{
    el.checked=cb.checked;
    const pid=toEntityId(el.dataset.pid);if(!pid)return;
    if(cb.checked)selParcelas.add(pid);else selParcelas.delete(pid);
  });
  updateSelBar();
}
function clearSel(){selParcelas.clear();document.querySelectorAll('#finBody input[type=checkbox],#selAll').forEach(el=>el.checked=false);updateSelBar();}
function updateSelBar(){
  const bar=document.getElementById('selBar');if(!bar)return;
  const count=selParcelas.size;
  if(count===0){bar.style.display='none';return;}
  const total=parcelas.filter(p=>selParcelas.has(p.id)).reduce((s,p)=>s+Number(p.valor),0);
  bar.style.display='flex';
  document.getElementById('selCount').textContent=`${count} parcela(s)`;
  document.getElementById('selTotal').textContent=`Total: ${fmt(total)}`;
}

// #6 & #7 recorrência preview
function openLancarModal(){
  const meta=getFinViewMeta();
  const isPagamento=finView==='pagamento';
  popCliente('lCliente');
  syncLancamentoEmpresaOptions();
  const activeCenters=getActiveCentrosCusto();
  const activePlans=getActivePlanosConta();
  if(isPagamento&&!activeCenters.length){alert('Cadastre ao menos um centro de custo ativo antes de lançar um pagamento.');goPage('centroscusto');return;}
  if(isPagamento&&!activePlans.length){alert('Cadastre ao menos um plano de conta ativo antes de lançar um pagamento.');goPage('planosconta');return;}
  document.getElementById('lTipoMov').value=finView;
  document.getElementById('lancarTitle').textContent=meta.launchTitle;
  document.getElementById('lancarSubtitle').textContent=meta.launchSubtitle;
  document.getElementById('lClienteGrp').style.display=isPagamento?'none':'';
  document.getElementById('lEmpresaGrp').style.display=isPagamento?'none':'';
  document.getElementById('lRefGrp').style.display=isPagamento?'':'none';
  document.getElementById('lCatGrp').style.display=isPagamento?'none':'';
  document.getElementById('lPlanoGrp').style.display=isPagamento?'':'none';
  document.getElementById('lCentroGrp').style.display=isPagamento?'':'none';
  const refInput=document.getElementById('lRefNome');
  if(refInput)refInput.placeholder=isPagamento?'Informe o fornecedor do pagamento':'';
  document.getElementById('lCliente').value='';
  document.getElementById('lRefNome').value='';
  if(isPagamento)syncFinancePaymentPlanOptions();
  else{
    document.getElementById('lCentroCusto').value='';
    document.getElementById('lCentroCustoNome').value='';
    document.getElementById('lPlanoConta').innerHTML='';
    syncLancamentoEmpresaOptions();
  }
  document.getElementById('lVenc').value=todayStr();
  document.getElementById('lValor').value='';
  document.getElementById('lObs').value='';
  document.getElementById('lRecorr').value='avulso';
  document.getElementById('lQtd').value='12';
  document.getElementById('lQtdGrp').style.display='none';
  document.getElementById('lPreviewGrp').style.display='none';
  document.getElementById('lancarModal').style.display='flex';
}
function previewRecorrencia(){
  const recorr=document.getElementById('lRecorr').value;
  const qtdGrp=document.getElementById('lQtdGrp');
  const prevGrp=document.getElementById('lPreviewGrp');
  if(recorr==='avulso'){qtdGrp.style.display='none';prevGrp.style.display='none';return;}
  qtdGrp.style.display='';
  const venc=document.getElementById('lVenc').value;
  const valor=parseFloat(document.getElementById('lValor').value)||0;
  const qtd=parseInt(document.getElementById('lQtd').value)||12;
  if(!venc||!valor){prevGrp.style.display='none';return;}
  const datas=gerarDatas(venc,recorr,qtd);
  prevGrp.style.display='';
  document.getElementById('lPreview').innerHTML=datas.map((d,i)=>`
    <div style="display:flex;justify-content:space-between;padding:5px 10px;border-bottom:1px solid var(--border);${i===0?'background:var(--blue-bg)':''}">
      <span style="font-size:12px;color:var(--muted)">${i+1}/${qtd}</span>
      <span style="font-size:12px">${fmtD(d)}</span>
      <span style="font-size:12px;font-weight:700">${fmt(valor)}</span>
    </div>`).join('');
}
function gerarDatas(inicio,recorr,qtd){
  const datas=[];const dt=new Date(inicio+'T12:00:00');
  for(let i=0;i<qtd;i++){
    datas.push(toLocalDateInputValue(dt));
    if(recorr==='semanal')dt.setDate(dt.getDate()+7);
    else if(recorr==='mensal')dt.setMonth(dt.getMonth()+1);
    else if(recorr==='anual')dt.setFullYear(dt.getFullYear()+1);
    else if(recorr==='diario')dt.setDate(dt.getDate()+1);
  }
  return datas;
}
async function saveLancamento(){
  const tipoMov=document.getElementById('lTipoMov').value==='pagamento'?'pagamento':'recebimento';
  const cid=toEntityId(document.getElementById('lCliente').value);
  const rateioEmpresa=getLancamentoEmpresaRateio();
  const referenciaNome=(document.getElementById('lRefNome').value||'').trim();
  const centroCustoId=Number(document.getElementById('lCentroCusto').value)||null;
  const planoContaId=Number(document.getElementById('lPlanoConta').value)||null;
  const planoConta=planosConta.find(item=>Number(item.id)===planoContaId)||null;
  const centroCusto=getCentroCustoById(planoConta?.centro_custo_id||centroCustoId);
  const valor=parseFloat(document.getElementById('lValor').value);
  if(tipoMov==='recebimento'&&(!cid||!valor)){alert('Cliente e valor obrigatórios.');return;}
  if(tipoMov==='recebimento'&&!rateioEmpresa.length){alert('Selecione ao menos uma empresa para o recebimento.');return;}
  if(tipoMov==='recebimento'&&rateioEmpresa.some(item=>item.valor<=0)){alert('Informe um valor maior que zero para cada empresa do rateio.');return;}
  if(tipoMov==='recebimento'&&!updateLancamentoEmpresaRateioTotal()){alert('O total do rateio precisa fechar com o valor do lançamento.');return;}
  if(tipoMov==='pagamento'&&(!referenciaNome||!valor)){alert('Fornecedor e valor obrigatórios.');return;}
  if(tipoMov==='pagamento'&&!planoConta){alert('Selecione o plano de conta do pagamento.');return;}
  if(tipoMov==='pagamento'&&!centroCusto){alert('O plano de conta selecionado não possui centro de custo válido.');return;}
  const recorr=document.getElementById('lRecorr').value;
  const qtd=recorr==='avulso'?1:parseInt(document.getElementById('lQtd').value)||1;
  const venc=document.getElementById('lVenc').value;
  const status=document.getElementById('lStatus').value;
  const forma=document.getElementById('lForma').value||null;
  const obs=document.getElementById('lObs').value;
  const datas=gerarDatas(venc,recorr,qtd);
  const grupo_id=qtd>1?Date.now():null;
  const categoria=document.getElementById('lCat').value;
  const toInsert=datas.flatMap((d,i)=>{
    if(tipoMov==='recebimento'){
      return rateioEmpresa.map(item=>({
        contrato_id:null,
        cliente_id:cid,
        empresa:item.nome,
        empresa_nomes:[item.nome],
        referencia_nome:null,
        tipo_movimento:tipoMov,
        centro_custo_id:null,
        centro_custo:null,
        plano_conta_id:null,
        categoria,
        num:i+1,total:qtd,vencimento:d,valor:item.valor,
        status,
        observacoes:obs,
        forma_pgto:forma,
        data_pagamento:status==='pago'?todayStr():null,
        valor_pago:status==='pago'?item.valor:null,
        is_entrada:false,grupo_id
      }));
    }
    return [{
      contrato_id:null,
      cliente_id:null,
      empresa:null,
      empresa_nomes:null,
      referencia_nome:referenciaNome,
      tipo_movimento:tipoMov,
      centro_custo_id:centroCusto?.id||null,
      plano_conta_id:planoConta?.id||null,
      categoria:planoConta?.nome||'',
      num:i+1,total:qtd,vencimento:d,valor,
      status,
      observacoes:obs,
      forma_pgto:forma,
      data_pagamento:status==='pago'?todayStr():null,
      valor_pago:status==='pago'?valor:null,
      is_entrada:false,grupo_id
    }];
  });
  try{
    const { error } = await sb.rpc('fn_criar_lancamentos_manuais', { p_lancamentos: toInsert });
    if(error)throw error;
    await loadAll();
  }catch(error){
    alert(error.message||'Não foi possível criar o lançamento.');
    return;
  }
  closeModal('lancarModal');renderFinanceiro();renderDashboard();showToast(toInsert.length>1?`${toInsert.length} lançamentos criados!`:'Lançado!');
}

// #3 expand/collapse timeline
function toggleTimeline(){
  const el=document.getElementById('finTimeline');
  const icon=document.getElementById('timelineToggleIcon');
  if(!el)return;
  const open=el.style.display!=='none';
  el.style.display=open?'none':'block';
  if(icon)icon.textContent=open?'▼ Expandir':'▲ Recolher';
  if(!open)renderFinTimeline();
}
function renderFinTimeline(){
  const filterValue=document.getElementById('finClientFilter')?.value||'';
  const meta=getFinViewMeta();
  let list=[...parcelas].filter(isCurrentFinViewParcela).sort((a,b)=>(a.vencimento||'').localeCompare(b.vencimento||''));
  if(filterValue){
    list=list.filter(p=>finView==='recebimento'?p.cliente_id===toEntityId(filterValue):getParcelaPartyName(p)===filterValue);
  }
  const groups={};list.forEach(p=>{const k=(p.vencimento||'9999-99').substring(0,7);if(!groups[k])groups[k]=[];groups[k].push(p);});
  const STATUS_BADGE2={pago:'badge-green',pago_parcial:'badge-blue',atrasado:'badge-red',pendente:'badge-yellow'};
  const STATUS_LABEL2={pago:'Pago',pago_parcial:'Parcial',atrasado:'Atrasado',pendente:'Pendente'};
  let html='';
  Object.keys(groups).sort().forEach(k=>{
    const gl=groups[k];const total=gl.reduce((s,p)=>s+getParcelaBookedValue(p),0);const rec=gl.filter(p=>p.status==='pago'||p.status==='pago_parcial').reduce((s,p)=>s+Number(p.valor_pago||0),0);
    const mn=new Date(k+'-01').toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
    html+=`<div style="margin-bottom:2px">
      <div style="display:flex;align-items:center;gap:12px;padding:10px 14px;background:var(--light);border-radius:8px;margin-bottom:2px;cursor:pointer" onclick="this.nextElementSibling.style.display=this.nextElementSibling.style.display==='none'?'block':'none'">
        <span style="font-weight:700;font-size:13px;text-transform:capitalize">📅 ${mn}</span>
        <span style="margin-left:auto;font-size:12px;color:var(--muted)">${gl.length} parcela(s)</span>
        <span class="badge badge-blue">${fmt(total)}</span>
        <span class="badge badge-green">${fmt(rec)}</span>
      </div>
      <div style="display:none;padding:0 8px">${gl.map(p=>{
        const partyName=getParcelaPartyName(p);const sb2=STATUS_BADGE2[p.status]||'badge-gray';
        return`<div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-bottom:1px solid var(--border)">
          <span class="badge ${sb2}" style="width:60px;text-align:center;font-size:10px">${STATUS_LABEL2[p.status]||p.status}</span>
          <span style="flex:1;font-size:13px;font-weight:600">${partyName}</span>
          <span style="font-size:12px;color:var(--muted)">${p.is_entrada?'Entrada':`${p.num}/${p.total}`}</span>
          <span style="font-family:'DM Mono',monospace;font-size:12px">${fmtD(p.vencimento)}</span>
          <span style="font-family:'DM Mono',monospace;font-size:13px;font-weight:700">${fmt(getParcelaDisplayValor(p))}</span>
          ${p.obs?`<span style="font-size:11px;color:var(--muted);max-width:100px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${p.obs}">${p.obs}</span>`:''}
          <button class="btn btn-ghost btn-xs" onclick="openEditParcela(${p.id})">✏️</button>
          <button class="btn btn-danger btn-xs" onclick="confirmarExclusaoParcela(${p.id})">✕</button>
        </div>`;
      }).join('')}</div>
    </div>`;
  });
  document.getElementById('finTimeline').innerHTML=html||`<div style="padding:20px;color:var(--muted);text-align:center">${meta.timelineEmpty}</div>`;
}

