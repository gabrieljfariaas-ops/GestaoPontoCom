// ══════════════════════════════════
// CONTRATOS
// ══════════════════════════════════
const CT_COLS=[
  {id:'cliente',label:'Cliente',def:true},
  {id:'empresas',label:'Empresas',def:true},
  {id:'categoria',label:'Categoria',def:true},
  {id:'especialistas',label:'Especialistas',def:true},
  {id:'valor',label:'Valor Total',def:true},
  {id:'entrada',label:'Entrada',def:true},
  {id:'parcelas',label:'Parcelas',def:true},
  {id:'inicio',label:'Início',def:true},
  {id:'fim',label:'Encerramento',def:true},
  {id:'status',label:'Status',def:true},
  {id:'progresso',label:'Progresso',def:true},
];
let ctColVis=null;
let ctDivisionSeed=null;
let ctPdfDraft=null;
let ctPdfViewerDataUrl='';

function escapeCtHtml(value){
  return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}

function normalizeCtLink(value){
  const raw=String(value||'').trim();
  if(!raw)return'';
  if(/^(https?:|mailto:)/i.test(raw))return raw;
  return`https://${raw.replace(/^\/+/,'')}`;
}

function formatCtFileSize(bytes){
  const size=Number(bytes)||0;
  if(size>=1024*1024)return`${(size/(1024*1024)).toFixed(2)} MB`;
  if(size>=1024)return`${Math.round(size/1024)} KB`;
  return`${size} B`;
}

function getCtPdfMeta(ct){
  return ct?.pdf_contrato&&ct.pdf_contrato.data_url?ct.pdf_contrato:null;
}

function openCtPdfViewer(dataUrl,fileName){
  if(!dataUrl){showToast('Nenhum PDF vinculado a este contrato.');return;}
  ctPdfViewerDataUrl=dataUrl;
  const frame=document.getElementById('ctPdfViewerFrame');
  const title=document.getElementById('ctPdfViewerTitle');
  const subtitle=document.getElementById('ctPdfViewerSubtitle');
  if(title)title.textContent=fileName||'Visualizador do Contrato';
  if(subtitle)subtitle.textContent='Confira o PDF sem sair do cadastro.';
  if(frame)frame.src=dataUrl;
  document.getElementById('ctPdfViewerModal').style.display='flex';
}

function closeCtPdfViewer(){
  ctPdfViewerDataUrl='';
  const frame=document.getElementById('ctPdfViewerFrame');
  if(frame)frame.src='';
  closeModal('ctPdfViewerModal');
}

function downloadCtPdfViewer(){
  if(!ctPdfViewerDataUrl){showToast('Nenhum PDF aberto no visualizador.');return;}
  window.open(ctPdfViewerDataUrl,'_blank','noopener');
}

function openCtLink(url){
  const target=normalizeCtLink(url);
  if(!target){showToast('Informe um link válido.');return;}
  window.open(target,'_blank','noopener');
}

function openCtPdfData(dataUrl){
  if(!dataUrl){showToast('Nenhum PDF vinculado a este contrato.');return;}
  openCtPdfViewer(dataUrl,ctPdfDraft?.nome||'Contrato.pdf');
}

function openCtDocLink(id){
  const ct=contratos.find(item=>item.id===id);
  if(!ct?.link_contrato){showToast('Nenhum link vinculado a este contrato.');return;}
  openCtLink(ct.link_contrato);
}

function openCtDocPdf(id){
  const ct=contratos.find(item=>item.id===id);
  if(!getCtPdfMeta(ct)){showToast('Nenhum PDF vinculado a este contrato.');return;}
  openCtPdfViewer(ct.pdf_contrato.data_url,ct.pdf_contrato.nome||'Contrato.pdf');
}

function clearCtPdfDraft(){
  ctPdfDraft=null;
  const input=document.getElementById('ctPdf');
  if(input)input.value='';
  renderCtDocPreview();
}

function renderCtDocPreview(){
  const host=document.getElementById('ctDocPreview');
  if(!host)return;
  const linkRaw=document.getElementById('ctLink')?.value||'';
  const link=normalizeCtLink(linkRaw);
  const items=[];
  if(link){
    items.push(`<div class="ct-doc-chip"><div class="ct-doc-chip-main"><div class="ct-doc-chip-icon">🔗</div><div class="ct-doc-chip-meta"><strong>Link do contrato</strong><span>${escapeCtHtml(link)}</span></div></div><div class="ct-doc-chip-actions"><button type="button" class="ct-doc-link-btn" onclick="openCtLink(document.getElementById('ctLink').value)">Abrir</button></div></div>`);
  }
  if(ctPdfDraft?.data_url){
    items.push(`<div class="ct-doc-chip"><div class="ct-doc-chip-main"><div class="ct-doc-chip-icon">📄</div><div class="ct-doc-chip-meta"><strong>${escapeCtHtml(ctPdfDraft.nome||'Contrato.pdf')}</strong><span>${escapeCtHtml(formatCtFileSize(ctPdfDraft.tamanho))}</span></div></div><div class="ct-doc-chip-actions"><button type="button" class="ct-doc-link-btn" onclick="openCtPdfViewer(ctPdfDraft?.data_url,ctPdfDraft?.nome||'Contrato.pdf')">Abrir</button><button type="button" class="ct-doc-remove-btn" onclick="clearCtPdfDraft()">✕</button></div></div>`);
  }
  host.innerHTML=items.length?items.join(''):'<div class="ct-doc-empty">Nenhum link ou PDF adicionado ainda.</div>';
}

function handleCtPdfChange(){
  const input=document.getElementById('ctPdf');
  const file=input?.files?.[0];
  if(!file){renderCtDocPreview();return;}
  const isPdf=file.type==='application/pdf'||/\.pdf$/i.test(file.name);
  if(!isPdf){
    if(input)input.value='';
    showToast('Selecione um arquivo PDF.');
    return;
  }
  const reader=new FileReader();
  reader.onload=event=>{
    ctPdfDraft={
      nome:file.name,
      tipo:file.type||'application/pdf',
      tamanho:file.size||0,
      data_url:String(event.target?.result||'')
    };
    renderCtDocPreview();
  };
  reader.readAsDataURL(file);
}

function renderContratoDocActions(ct){
  const hasLink=Boolean(ct?.link_contrato);
  const hasPdf=Boolean(getCtPdfMeta(ct));
  if(!hasLink&&!hasPdf)return'';
  return`<div class="ct-doc-inline-actions">${hasLink?`<button class="btn btn-ghost btn-xs" onclick="openCtDocLink(${ct.id})">🔗 Link</button>`:''}${hasPdf?`<button class="btn btn-ghost btn-xs" onclick="openCtDocPdf(${ct.id})">📄 PDF</button>`:''}</div>`;
}

function getCtCols(){
  if(!ctColVis){
    const saved=localStorage.getItem('gestaopro-contract-cols');
    if(saved){
      try{ctColVis=JSON.parse(saved);}catch{ctColVis=null;}
    }
    if(!ctColVis){ctColVis={};CT_COLS.forEach(c=>ctColVis[c.id]=c.def);}
    CT_COLS.forEach(c=>{if(typeof ctColVis[c.id]!=='boolean')ctColVis[c.id]=c.def;});
  }
  return ctColVis;
}
function persistCtCols(){localStorage.setItem('gestaopro-contract-cols',JSON.stringify(getCtCols()));}
function getSelectedCtCompanies(){return[...document.querySelectorAll('.ct-emp-cb:checked')].map(cb=>cb.value);}
function getSelectedCtSpecialists(){return[...document.querySelectorAll('.ct-esp-cb:checked')].map(cb=>parseInt(cb.value)).filter(Boolean);}
function collectCtDivisionInputs(){
  const rows=[...document.querySelectorAll('.ct-division-row')];
  if(!rows.length)return null;
  return rows.map(row=>{
    const espId=parseInt(row.dataset.espId);
    const empresas=[...row.querySelectorAll('.ct-division-input')].map(input=>({
      nome:input.dataset.company,
      tipo_id:parseInt(input.dataset.tipoId)||null,
      papel:input.dataset.role||'Responsavel',
      valor:parseFloat(input.value)||0
    }));
    return{esp_id:espId,valor:sumValues(empresas,empresa=>empresa.valor),empresas};
  }).filter(item=>item.esp_id);
}
function buildCtDivisionDraft(){
  const valor=parseFloat(document.getElementById('ctValor').value)||0;
  const clienteId=parseInt(document.getElementById('ctCliente').value)||null;
  const empresaNomes=getSelectedCtCompanies();
  const espIds=getSelectedCtSpecialists();
  if(!valor||!espIds.length)return[];
  const current=ctDivisionSeed||collectCtDivisionInputs();
  const base=getContratoDivisionData({
    cliente_id:clienteId,
    valor,
    esp_id:espIds[0]||null,
    esp_ids:espIds,
    empresa:empresaNomes[0]||null,
    empresas_sel:empresaNomes,
    esp_divs:current||undefined
  }).especialistas;
  const cliente=clientes.find(item=>item.id===clienteId);
  const empresasCliente=Array.isArray(cliente?.empresas)?cliente.empresas:[];
  return espIds.map(espId=>{
    const existing=base.find(item=>item.esp_id===espId);
    const empresas=empresaNomes.map(nome=>{
      const empBase=existing?.empresas.find(emp=>emp.nome===nome);
      const empCliente=empresasCliente.find(emp=>(typeof emp==='object'?emp.nome:emp)===nome);
      return{
        nome,
        tipo_id:empBase?.tipo_id||empCliente?.tipo_id||null,
        papel:empBase?.papel||(empCliente?.esp_id===espId?'Especialista':'Responsavel'),
        valor:Number(empBase?.valor)||0
      };
    });
    return{esp_id:espId,valor:sumValues(empresas,empresa=>empresa.valor),empresas};
  });
}
function distributeCtDivisionEvenly(){
  const valor=parseFloat(document.getElementById('ctValor').value)||0;
  const draft=buildCtDivisionDraft();
  if(!valor||!draft.length||!draft[0]?.empresas.length)return;
  const partsEsp=splitAmountEvenly(valor,draft.length);
  ctDivisionSeed=draft.map((item,index)=>{
    const base=splitAmountEvenly(partsEsp[index],item.empresas.length);
    return{esp_id:item.esp_id,valor:partsEsp[index],empresas:item.empresas.map((empresa,empIndex)=>({...empresa,valor:base[empIndex]||0}))};
  });
  renderCtDivisionEditor();
}
function clearCtDivisionValues(){
  const draft=buildCtDivisionDraft();
  ctDivisionSeed=draft.map(item=>({esp_id:item.esp_id,valor:0,empresas:item.empresas.map(emp=>({...emp,valor:0}))}));
  renderCtDivisionEditor();
}
function syncCtDivisionSummary(){
  const board=document.getElementById('ctEspDiv');
  const valor=parseFloat(document.getElementById('ctValor').value)||0;
  if(!board)return;
  const rows=[...board.querySelectorAll('.ct-division-row')];
  if(!rows.length)return;
  rows.forEach(row=>{
    const total=sumValues([...row.querySelectorAll('.ct-division-input')],input=>parseFloat(input.value)||0);
    const pct=valor?Math.round(total/valor*100):0;
    const target=row.querySelector('[data-row-total]');
    if(target)target.textContent=`${fmt(total)} · ${pct}%`;
  });
  const totalAlocado=sumValues(rows,row=>sumValues([...row.querySelectorAll('.ct-division-input')],input=>parseFloat(input.value)||0));
  const diferenca=Math.round((valor-totalAlocado)*100)/100;
  const ok=Math.abs(diferenca)<0.01;
  const summary=board.querySelector('.ct-division-summary');
  const allocated=board.querySelector('#ctDivisionAllocated');
  const note=board.querySelector('#ctDivisionNote');
  if(summary)summary.className=`ct-division-summary ${ok?'ok':'warn'}`;
  if(allocated)allocated.textContent=`${fmt(totalAlocado)} alocados`;
  if(note){
    const msg=ok?' · distribuição fechada':diferenca>0?` · falta ajustar ${fmt(diferenca)}`:` · excedeu ${fmt(Math.abs(diferenca))}`;
    note.textContent=`Total do contrato: ${fmt(valor)}${msg}`;
  }
}
function toggleCtColPicker(){
  const p=document.getElementById('ctColPicker');if(!p)return;
  if(p.style.display==='none'){
    const cols=getCtCols();
    document.getElementById('ctColOptions').innerHTML=CT_COLS.map(c=>`
      <label style="display:flex;align-items:center;gap:7px;padding:4px 0;font-size:12px;cursor:pointer">
        <input type="checkbox" ${cols[c.id]?'checked':''} onchange="setCtCol('${c.id}',this.checked)"> ${c.label}
      </label>`).join('');
    p.style.display='block';
  } else p.style.display='none';
}
function setCtCol(id,val){getCtCols()[id]=val;persistCtCols();renderContratos();}
document.addEventListener('click',e=>{
  const p=document.getElementById('ctColPicker');
  if(p&&p.style.display==='block'&&!p.contains(e.target)&&!e.target.closest('[onclick="toggleCtColPicker()"]'))p.style.display='none';
});

function renderContratoEspecialistas(ct){
  const divs=getContratoDivisionData(ct).especialistas;
  if(!divs.length)return'—';
  return divs.map(div=>{
    const esp=getEsp(div.esp_id);
    return`<div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">
      ${av(esp,20)}
      <div>
        <div style="font-size:11px">${esp.nome}</div>
        <div style="font-size:10px;color:var(--muted)">${fmt(div.valor)}${div.empresas.length?` · ${div.empresas.length} empresa(s)`:''}</div>
      </div>
    </div>`;
  }).join('');
}

function showContratoSubpage(pageId){
  document.querySelectorAll('.page').forEach(page=>page.classList.remove('active'));
  document.getElementById(pageId)?.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(item=>item.classList.remove('active'));
  document.getElementById('nav-contratos')?.classList.add('active');
}

function renderCtDivisionEditor(){
  const valor=parseFloat(document.getElementById('ctValor').value)||0;
  const espIds=getSelectedCtSpecialists();
  const empresaNomes=getSelectedCtCompanies();
  const area=document.getElementById('ctEspDivArea');
  const board=document.getElementById('ctEspDiv');
  if(!area||!board)return;
  if(!valor||!espIds.length){area.style.display='none';board.innerHTML='';return;}
  area.style.display='';
  if(!empresaNomes.length){
    board.innerHTML='<div class="ct-division-empty">Selecione pelo menos uma empresa para distribuir o valor entre os especialistas e ver a responsabilidade de cada um.</div>';
    return;
  }
  const draft=buildCtDivisionDraft();
  const totalAlocado=sumValues(draft,item=>sumValues(item.empresas,empresa=>empresa.valor));
  const diferenca=Math.round((valor-totalAlocado)*100)/100;
  const ok=Math.abs(diferenca)<0.01;
  const mensagem=ok?' · distribuição fechada':diferenca>0?` · falta ajustar ${fmt(diferenca)}`:` · excedeu ${fmt(Math.abs(diferenca))}`;
  board.innerHTML=`<div class="ct-division-summary ${ok?'ok':'warn'}">
      <div>
        <strong id="ctDivisionAllocated">${fmt(totalAlocado)} alocados</strong>
        <span id="ctDivisionNote">Total do contrato: ${fmt(valor)}${mensagem}</span>
      </div>
      <div class="ct-division-actions">
        <button type="button" class="btn btn-ghost btn-sm" onclick="distributeCtDivisionEvenly()">Distribuir igualmente</button>
        <button type="button" class="btn btn-ghost btn-sm" onclick="clearCtDivisionValues()">Limpar valores</button>
      </div>
    </div>
    <div class="ct-division-grid">${draft.map(item=>{
      const esp=getEsp(item.esp_id);
      const totalEsp=sumValues(item.empresas,empresa=>empresa.valor);
      const pct=valor?Math.round(totalEsp/valor*100):0;
      return`<div class="ct-division-row" data-esp-id="${item.esp_id}">
        <div class="ct-division-owner">
          ${av(esp,34)}
          <div class="ct-division-owner-meta">
            <strong>${esp.nome}</strong>
            <span>${esp.cargo||'Responsável do contrato'}</span>
            <div class="ct-division-total" data-row-total="${item.esp_id}">${fmt(totalEsp)} · ${pct}%</div>
          </div>
        </div>
        <div class="ct-division-company-grid">${item.empresas.map(emp=>`<div class="ct-division-company">
          <label>${emp.nome}</label>
          <input class="form-input ct-division-input" type="number" min="0" step="0.01" value="${Number(emp.valor)||0}" data-company="${emp.nome}" data-role="${emp.papel}" data-tipo-id="${emp.tipo_id||''}" oninput="ctDivisionSeed=null;syncCtDivisionSummary()">
          <div class="ct-division-company-meta"><span>${emp.papel}</span><span>${emp.tipo_id?getTipoProdutoNome(emp.tipo_id):'Sem tipo'}</span></div>
        </div>`).join('')}</div>
      </div>`;
    }).join('')}</div>`;
}

function renderContratosHero(list){
  const host=document.getElementById('ctHero');
  if(!host)return;
  const ativos=list.filter(ct=>ctStatus(ct)==='ativo');
  const expirando=list.filter(ct=>ctStatus(ct)==='expirando');
  const encerrados=list.filter(ct=>ctStatus(ct)==='encerrado');
  const total=sumValues(list,ct=>ct.valor);
  const totalEntrada=sumValues(list,ct=>ct.entrada||0);
  const ticket=list.length?total/list.length:0;
  const especialistasVinculados=new Set(list.flatMap(ct=>getContratoEspecialistaIds(ct))).size;
  host.innerHTML=`<div class="contracts-hero-main">
      <div>
        <div class="contracts-hero-kicker">Central de contratos</div>
        <div class="contracts-hero-title">${fmt(total)} em carteira ativa e histórica</div>
      </div>
      <div class="contracts-hero-text">Acompanhe responsáveis, empresas vinculadas, evolução financeira e prazos de encerramento em um painel mais direto.</div>
      <div class="contracts-hero-tags">
        <span class="contracts-hero-tag">${list.length} contratos no recorte</span>
        <span class="contracts-hero-tag">${especialistasVinculados} especialistas envolvidos</span>
        <span class="contracts-hero-tag">${fmt(totalEntrada)} em entradas previstas</span>
      </div>
    </div>
    <div class="contracts-hero-card"><div class="contracts-hero-label">Ativos</div><div class="contracts-hero-value">${ativos.length}</div><div class="contracts-hero-note">${fmt(sumValues(ativos,ct=>ct.valor))} distribuídos em contratos saudáveis.</div></div>
    <div class="contracts-hero-card"><div class="contracts-hero-label">Expirando</div><div class="contracts-hero-value">${expirando.length}</div><div class="contracts-hero-note">${expirando.length?`Próximo encerramento em ${Math.min(...expirando.map(ct=>Math.max(daysDiff(ct.fim),0)))} dia(s).`:'Nenhum contrato em janela crítica agora.'}</div></div>
    <div class="contracts-hero-card"><div class="contracts-hero-label">Ticket médio</div><div class="contracts-hero-value">${fmt(ticket)}</div><div class="contracts-hero-note">${encerrados.length} contrato(s) encerrado(s) e ${list.length-encerrados.length} ainda em acompanhamento.</div></div>`;
}

function toggleCtSection(name){
  const section=document.getElementById(`ctSection${name}`);
  if(!section)return;
  section.classList.toggle('open');
}

function openAllCtSections(){
  ['Vinculo','Financeiro','Prazo'].forEach(name=>document.getElementById(`ctSection${name}`)?.classList.add('open'));
}

function getCtPaymentSchedule(){
  const valor=parseFloat(document.getElementById('ctValor')?.value)||0;
  const entrada=parseFloat(document.getElementById('ctEntrada')?.value)||0;
  const parcelasCount=parseInt(document.getElementById('ctParcelas')?.value)||0;
  const inicio=document.getElementById('ctInicio')?.value||'';
  const entradaPgto=document.getElementById('ctEntradaPgto')?.value||'';
  if(!valor&&!entrada&&!parcelasCount)return[];
  const items=[];
  if(entrada>0){
    items.push({
      titulo:'Entrada',
      data:entradaPgto||inicio||'',
      valor:entrada,
      status:entradaPgto?'Pagamento informado':'Aguardando definição'
    });
  }
  if(inicio&&parcelasCount>0){
    const valorParcela=Math.round((((valor-entrada)||0)/parcelasCount)*100)/100;
    for(let index=0;index<parcelasCount;index++){
      const dt=new Date(inicio+'T12:00:00');
      dt.setMonth(dt.getMonth()+index+1);
      items.push({
        titulo:`Parcela ${index+1}/${parcelasCount}`,
        data:dt.toISOString().split('T')[0],
        valor:valorParcela,
        status:'Prevista'
      });
    }
  }
  return items;
}

function renderCtPaymentPreview(){
  const host=document.getElementById('ctPaymentPreview');
  if(!host)return;
  const schedule=getCtPaymentSchedule();
  if(!schedule.length){
    host.innerHTML='<div class="ct-payment-empty">Preencha valor, entrada, parcelas e datas para visualizar o cronograma.</div>';
    return;
  }
  host.innerHTML=schedule.map(item=>`<div class="ct-payment-row">
      <div>
        <strong>${item.titulo}</strong>
        <div class="ct-payment-meta"><span>${item.data?fmtD(item.data):'Sem data definida'}</span><span>${item.status}</span></div>
      </div>
      <div class="ct-payment-value">${fmt(item.valor)}</div>
    </div>`).join('');
}

async function syncContratoParcelas(ctId,obj){
  const existing=parcelas.filter(p=>Number(p.contrato_id)===Number(ctId));
  if(existing.length){
    const replace=confirm('Ja existem parcelas vinculadas a este contrato. Clique OK para substituir pelas novas parcelas ou Cancelar para manter as atuais.');
    if(!replace)return false;
  }
  const { error } = await sb.rpc('fn_gerar_parcelas_contrato', { p_contrato_id: Number(ctId) });
  if(error)throw error;
  await loadAll();
  return true;
}

function buildContratoDbPayload(obj){
  return {
    cliente_id: obj.cliente_id,
    categoria: obj.categoria || null,
    descricao: obj.descricao || null,
    valor: obj.valor,
    entrada: obj.entrada || 0,
    parcelas_qtd: obj.parc,
    inicio: obj.inicio,
    fim: obj.fim,
    duracao_meses: obj.dur_meses || null,
    link_contrato: obj.link_contrato || null,
    pdf_nome: obj.pdf_contrato?.nome || null,
    pdf_tipo: obj.pdf_contrato?.tipo || null,
    pdf_tamanho: obj.pdf_contrato?.tamanho || null,
    entrada_data_pagamento: obj.entrada_data_pagamento || null
  };
}

function isMissingSalvarContratoFunction(error){
  const raw=String(error?.message||error?.details||error?.hint||error||'').toLowerCase();
  return raw.includes('fn_salvar_contrato')&&(raw.includes('does not exist')||raw.includes('could not find the function'));
}

async function saveContratoViaRpc(id,obj){
  const payload=buildContratoDbPayload(obj);
  const { data, error } = await sb.rpc('fn_salvar_contrato', {
    p_contrato_id: id?Number(id):null,
    p_cliente_id: payload.cliente_id,
    p_categoria: payload.categoria,
    p_descricao: payload.descricao,
    p_valor: payload.valor,
    p_entrada: payload.entrada,
    p_parcelas_qtd: payload.parcelas_qtd,
    p_inicio: payload.inicio,
    p_fim: payload.fim,
    p_duracao_meses: payload.duracao_meses,
    p_link_contrato: payload.link_contrato,
    p_pdf_nome: payload.pdf_nome,
    p_pdf_tipo: payload.pdf_tipo,
    p_pdf_tamanho: payload.pdf_tamanho,
    p_entrada_data_pagamento: payload.entrada_data_pagamento,
    p_esp_divs: obj.esp_divs || []
  });
  if(error)throw error;
  return Number(data?.contrato_id)||null;
}

async function replaceContratoDivisionRows(ctId,divisao){
  const { data: existingRows, error: existingError } = await sb.from('contrato_especialistas').select('id').eq('contrato_id', Number(ctId));
  if(existingError)throw existingError;

  for(const row of existingRows||[]){
    const { error: deleteError } = await sb.from('contrato_especialistas').delete().eq('id', row.id);
    if(deleteError)throw deleteError;
  }

  for(const item of divisao){
    const especialistaPayload = {
      contrato_id: Number(ctId),
      especialista_id: Number(item.esp_id),
      valor: sumValues(item.empresas||[],empresa=>empresa.valor)
    };
    const { data: especialistaRow, error: especialistaError } = await sb.from('contrato_especialistas').insert(especialistaPayload).select().single();
    if(especialistaError)throw especialistaError;

    const empresas = (item.empresas||[]).map(empresa=>({
      contrato_especialista_id: especialistaRow.id,
      empresa_nome: empresa.nome,
      tipo_id: empresa.tipo_id || null,
      papel: empresa.papel || 'Especialista',
      valor: Number(empresa.valor || 0)
    }));

    for(const empresaPayload of empresas){
      const { error: empresaError } = await sb.from('contrato_divisoes').insert(empresaPayload);
      if(empresaError)throw empresaError;
    }
  }
}

function fillCtEmpresas(){
  const cid=parseInt(document.getElementById('ctCliente').value);
  const c=clientes.find(x=>x.id===cid);
  const emps=(c&&c.empresas)||[];
  // Multi-checkbox empresas
  document.getElementById('ctEmpresasCheck').innerHTML=emps.length
    ?`<div class="ct-check-grid">${emps.map(e=>{const nome=typeof e==='object'?e.nome:e;return`<label class="ct-check-item"><input type="checkbox" class="ct-emp-cb" value="${nome}" onchange="calcCtEspDiv()"> ${nome}</label>`;}).join('')}</div>`
    :'<span style="font-size:12px;color:var(--muted)">Sem empresas cadastradas para este cliente</span>';
  // Multi-checkbox especialistas
  document.getElementById('ctEspCheck').innerHTML=`<div class="ct-check-grid">${especialistas.map(e=>`
    <label class="ct-check-item">
      <input type="checkbox" class="ct-esp-cb" value="${e.id}" onchange="calcCtEspDiv()"> ${e.nome}
    </label>`).join('')}</div>`;
  calcCtEspDiv();
}

function calcCtFim(){
  const inicio=document.getElementById('ctInicio').value;
  const meses=parseInt(document.getElementById('ctDurMeses').value)||0;
  if(!inicio||!meses){document.getElementById('ctFim').value='';return;}
  const dt=new Date(inicio+'T12:00:00');dt.setMonth(dt.getMonth()+meses);
  document.getElementById('ctFim').value=dt.toISOString().split('T')[0];
}

function calcCtEspDiv(){
  renderCtDivisionEditor();
}

function renderContratos(){
  const f=document.getElementById('ctFilter')?.value||'';
  const cols=getCtCols();
  const list=contratos.filter(ct=>!f||ctStatus(ct)===f);
  renderContratosHero(list);

  let ths='<tr>';
  if(cols.cliente)ths+='<th data-col-key="cliente">Cliente</th>';
  if(cols.empresas)ths+='<th data-col-key="empresas">Empresas</th>';
  if(cols.categoria)ths+='<th data-col-key="categoria">Categoria</th>';
  if(cols.especialistas)ths+='<th data-col-key="especialistas">Especialistas</th>';
  if(cols.valor)ths+='<th data-col-key="valor">Valor</th>';
  if(cols.entrada)ths+='<th data-col-key="entrada">Entrada</th>';
  if(cols.parcelas)ths+='<th data-col-key="parcelas">Parcelas</th>';
  if(cols.inicio)ths+='<th data-col-key="inicio">Início</th>';
  if(cols.fim)ths+='<th data-col-key="fim">Fim</th>';
  if(cols.status)ths+='<th data-col-key="status">Status</th>';
  if(cols.progresso)ths+='<th data-col-key="progresso">Progresso</th>';
  ths+='<th data-col-key="acoes">Ações</th></tr>';
  const thead=document.getElementById('contratoThead');if(thead)thead.innerHTML=ths;

  document.getElementById('contratoBody').innerHTML=list.map(ct=>{
    const cl=getCl(ct.cliente_id);
    const st=ctStatus(ct),d=daysDiff(ct.fim);
    const pp=parcelas.filter(p=>p.contrato_id===ct.id&&!p.is_entrada);
    const pagas=pp.filter(p=>p.status==='pago'||p.status==='pago_parcial').length;
    const prog=ct.parc>0?Math.round(pagas/ct.parc*100):0;
    const empsArr=(ct.empresas_sel||[ct.empresa]).filter(Boolean);
    const totalEspecialistas=getContratoEspecialistaIds(ct).length;
    let row='<tr>';
    if(cols.cliente)row+=`<td class="contract-client-cell"><div class="contract-client-name">${cl.nome}</div><div class="contract-client-meta">${empsArr.length} empresa(s) · ${totalEspecialistas} especialista(s)</div>${renderContratoDocActions(ct)}</td>`;
    if(cols.empresas)row+=`<td>${empsArr.map(e=>`<span class="company-tag" style="font-size:10px;display:inline-block;margin:1px">🏢 ${e}</span>`).join('')||'—'}</td>`;
    if(cols.categoria)row+=`<td><span class="badge badge-purple" style="font-size:11px">${ct.categoria||'—'}</span><div style="font-size:11px;color:var(--muted);margin-top:6px">${ct.dur_meses||getMonthSpan(ct.inicio,ct.fim)||0} meses</div></td>`;
    if(cols.especialistas)row+=`<td style="min-width:210px">${renderContratoEspecialistas(ct)}</td>`;
    if(cols.valor)row+=`<td><div class="contract-value-stack"><div class="contract-value-main">${fmt(ct.valor)}</div><div class="contract-value-sub">${ct.esp_divs?.length?`Dividido em ${ct.esp_divs.length} responsável(is)`:'Sem divisão detalhada'}</div></div></td>`;
    if(cols.entrada)row+=`<td><div class="contract-value-stack"><div class="contract-value-main" style="font-size:12px">${ct.entrada>0?fmt(ct.entrada):'—'}</div><div class="contract-value-sub">${ct.entrada>0?`${Math.round((ct.entrada/ct.valor)*100)}% do total`:'Sem entrada prevista'}</div></div></td>`;
    if(cols.parcelas)row+=`<td style="font-size:12px;color:var(--muted)">${ct.parc}x ${fmt((ct.valor-(ct.entrada||0))/ct.parc)}</td>`;
    if(cols.inicio)row+=`<td style="font-family:'DM Mono',monospace;font-size:12px">${fmtD(ct.inicio)}</td>`;
    if(cols.fim)row+=`<td style="font-family:'DM Mono',monospace;font-size:12px">${fmtD(ct.fim)}</td>`;
    if(cols.status)row+=`<td><span class="contract-status-pill ${st}">${st==='expirando'?`⚠ ${d}d para encerrar`:st}</span></td>`;
    if(cols.progresso)row+=`<td style="min-width:90px"><div style="font-size:11px;color:var(--muted);margin-bottom:3px">${pagas}/${ct.parc} (${prog}%)</div><div class="progress-bar"><div class="progress-fill" style="width:${prog}%;background:${st==='encerrado'?'var(--muted)':st==='expirando'?'var(--yellow)':'var(--green)'}"></div></div></td>`;
    row+=`<td><div class="tbl-actions"><button class="btn btn-ghost btn-xs" onclick="editContrato(${ct.id})">✏️</button><button class="btn btn-danger btn-xs" onclick="deleteContrato(${ct.id})">✕</button></div></td></tr>`;
    return row;
  }).join('');
  refreshResizableTables();
}

function openContratoModal(reset=true){
  if(reset){
    ctDivisionSeed=null;
    ctPdfDraft=null;
    ['ctId','ctValor','ctDesc','ctVP','ctDurMeses','ctEntradaPgto','ctLink','ctPdf'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
    document.getElementById('ctEntrada').value=0;document.getElementById('ctParcelas').value='';
    document.getElementById('ctCliente').value='';
    document.getElementById('ctInicio').value=todayStr();document.getElementById('ctFim').value='';
    document.getElementById('ctCategoria').value='';
    document.getElementById('ctTitle').textContent='Novo Contrato';
    document.getElementById('ctEmpresasCheck').innerHTML='';
    document.getElementById('ctEspCheck').innerHTML='';
    document.getElementById('ctEspDivArea').style.display='none';
  }
  openAllCtSections();
  popCliente('ctCliente');fillCtEmpresas();
  renderCtPaymentPreview();
  renderCtDocPreview();
  document.getElementById('contratoModal').style.display='flex';
}

function editContrato(id){
  const ct=contratos.find(x=>x.id===id);if(!ct)return;
  ctDivisionSeed=ct.esp_divs||null;
  const entradaParcela=parcelas.find(p=>p.contrato_id===ct.id&&p.is_entrada);
  document.getElementById('ctId').value=ct.id;document.getElementById('ctTitle').textContent='Editar Contrato';
  document.getElementById('ctValor').value=ct.valor;document.getElementById('ctEntrada').value=ct.entrada||0;
  document.getElementById('ctEntradaPgto').value=ct.entrada_data_pagamento||entradaParcela?.data_pagamento||entradaParcela?.vencimento||'';
  document.getElementById('ctParcelas').value=ct.parc;document.getElementById('ctInicio').value=ct.inicio;
  document.getElementById('ctDurMeses').value=ct.dur_meses||getMonthSpan(ct.inicio,ct.fim);
  document.getElementById('ctFim').value=ct.fim;document.getElementById('ctDesc').value=ct.descricao||'';
  document.getElementById('ctLink').value=ct.link_contrato||'';
  ctPdfDraft=getCtPdfMeta(ct);
  openContratoModal(false);
  document.getElementById('ctCliente').value=ct.cliente_id;
  setTimeout(()=>{
    fillCtEmpresas();
    setTimeout(()=>{
      document.getElementById('ctCategoria').value=ct.categoria||'';
      const empsArr=ct.empresas_sel||[ct.empresa].filter(Boolean);
      document.querySelectorAll('.ct-emp-cb').forEach(cb=>{cb.checked=empsArr.includes(cb.value);});
      const espArr=ct.esp_ids||[ct.esp_id].filter(Boolean);
      document.querySelectorAll('.ct-esp-cb').forEach(cb=>{cb.checked=espArr.includes(parseInt(cb.value));});
      calcCtEspDiv();
    },60);
  },60);
  calcParcela();
  renderCtPaymentPreview();
  renderCtDocPreview();
}

async function saveContrato(){
  const cid=parseInt(document.getElementById('ctCliente').value);const valor=parseFloat(document.getElementById('ctValor').value);
  if(!cid||!valor){alert('Cliente e valor obrigatórios.');return;}
  const id=document.getElementById('ctId').value;
  const entrada=parseFloat(document.getElementById('ctEntrada').value)||0;
  const parc=parseInt(document.getElementById('ctParcelas').value)||1;
  const espIds=[...document.querySelectorAll('.ct-esp-cb:checked')].map(cb=>parseInt(cb.value));
  const emprSel=[...document.querySelectorAll('.ct-emp-cb:checked')].map(cb=>cb.value);
  const divisao=collectCtDivisionInputs()||getContratoDivisionData({cliente_id:cid,esp_id:espIds[0]||null,esp_ids:espIds,empresa:emprSel[0]||null,empresas_sel:emprSel,valor}).especialistas;
  const totalDividido=sumValues(divisao,item=>sumValues(item.empresas||[],empresa=>empresa.valor));
  if(espIds.length&&emprSel.length&&Math.abs(Math.round((valor-totalDividido)*100))>0){alert('A divisão manual entre especialistas e empresas precisa somar exatamente o valor total do contrato.');return;}
  const obj={
    cliente_id:cid,esp_id:espIds[0]||null,esp_ids:espIds,
    empresa:emprSel[0]||null,empresas_sel:emprSel,
    categoria:document.getElementById('ctCategoria').value,
    valor,entrada,parc,
    entrada_data_pagamento:document.getElementById('ctEntradaPgto').value||null,
    inicio:document.getElementById('ctInicio').value,
    dur_meses:parseInt(document.getElementById('ctDurMeses').value)||null,
    fim:document.getElementById('ctFim').value,
    descricao:document.getElementById('ctDesc').value,
    link_contrato:normalizeCtLink(document.getElementById('ctLink').value)||null,
    pdf_contrato:ctPdfDraft?.data_url?{...ctPdfDraft}:null,
    esp_div:divisao[0]?.valor||valor,
    esp_divs:divisao.map(item=>({...item,valor:sumValues(item.empresas||[],empresa=>empresa.valor)}))
  };
  const askFinanceiro=confirm('Deseja lancar ou atualizar as parcelas no Financeiro agora?');
  let ctId;
  try{
    try{
      ctId=await saveContratoViaRpc(id,obj);
    }catch(error){
      if(!isMissingSalvarContratoFunction(error))throw error;

      const payload = buildContratoDbPayload(obj);
      if(id){
        const { error: updateError } = await sb.from('contratos').update(payload).eq('id',parseInt(id));
        if(updateError)throw updateError;
        ctId=parseInt(id);
      } else {
        const { data:ct, error: insertError } = await sb.from('contratos').insert(payload).select().single();
        if(insertError)throw insertError;
        ctId=ct.id;
      }

      await replaceContratoDivisionRows(ctId,obj.esp_divs);
    }

    let parcelasAtualizadas=false;
    if(askFinanceiro)parcelasAtualizadas=await syncContratoParcelas(ctId,obj);
    else await loadAll();

    closeModal('contratoModal');
    renderContratos();
    renderFinanceiro();
    renderDashboard();
    showToast(parcelasAtualizadas?'Contrato salvo e parcelas atualizadas!':'Contrato salvo!');
  }catch(error){
    console.error('Falha ao salvar contrato', error);
    alert(error.message||'Não foi possível salvar o contrato.');
  }
}

async function deleteContrato(id){
  if(!confirm('Remover contrato e parcelas?'))return;
  await sb.from('contratos').delete().eq('id',id);
  contratos=contratos.filter(c=>c.id!==id);parcelas=parcelas.filter(p=>p.contrato_id!==id);
  renderContratos();renderFinanceiro();renderDashboard();showToast('Removido.');
}

