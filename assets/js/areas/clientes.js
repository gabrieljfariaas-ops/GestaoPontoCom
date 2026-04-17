// ══════════════════════════════════
// CLIENTES
// ══════════════════════════════════
// Column config
const CLI_COLS=[
  {id:'nome',label:'Nome do Cliente',def:true},
  {id:'empresas',label:'Empresas',def:true},
  {id:'servicos',label:'Serviços',def:false},
  {id:'socios',label:'Sócios',def:false},
  {id:'contato',label:'Contato',def:true},
  {id:'cpf',label:'CPF/CNPJ',def:false},
  {id:'aniv',label:'Aniversário',def:true},
  {id:'especialistas',label:'Especialistas',def:true},
  {id:'fase',label:'Fase',def:true},
  {id:'status',label:'Status',def:true},
];
let cliColVis=null;
function getCliCols(){
  if(!cliColVis){
    const saved=localStorage.getItem('gestaopro-client-cols');
    if(saved){
      try{cliColVis=JSON.parse(saved);}catch{cliColVis=null;}
    }
    if(!cliColVis){cliColVis={};CLI_COLS.forEach(c=>cliColVis[c.id]=c.def);}
    CLI_COLS.forEach(c=>{if(typeof cliColVis[c.id]!=='boolean')cliColVis[c.id]=c.def;});
  }
  return cliColVis;
}
function persistCliCols(){localStorage.setItem('gestaopro-client-cols',JSON.stringify(getCliCols()));}
function toggleCliColPicker(){
  const p=document.getElementById('cliColPicker');
  if(!p)return;
  if(p.style.display==='none'){
    const cols=getCliCols();
    document.getElementById('cliColOptions').innerHTML=CLI_COLS.map(c=>`
      <label style="display:flex;align-items:center;gap:7px;padding:4px 0;font-size:12px;cursor:pointer">
        <input type="checkbox" ${cols[c.id]?'checked':''} onchange="setCliCol('${c.id}',this.checked)"> ${c.label}
      </label>`).join('');
    p.style.display='block';
  } else p.style.display='none';
}
function setCliCol(id,val){getCliCols()[id]=val;persistCliCols();renderClientes();}
document.addEventListener('click',e=>{
  const p=document.getElementById('cliColPicker');
  if(p&&p.style.display==='block'&&!p.contains(e.target)&&!e.target.closest('[onclick="toggleCliColPicker()"]'))p.style.display='none';
});

function getTipoProdutoNome(tipoId){
  const tipo=tiposProduto.find(t=>t.id===tipoId);
  return tipo?.nome||'Sem tipo';
}

function renderEmpresaCell(empresa){
  const nome=typeof empresa==='object'?empresa.nome:empresa;
  const tipoId=typeof empresa==='object'?empresa.tipo_id:null;
  return`<div style="padding:7px 0;border-bottom:1px solid var(--border)">
    <div style="font-size:12px;font-weight:700;color:var(--text)">${nome}</div>
    <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px">
      <span class="company-tag" style="margin:0">🏢 Empresa</span>
      <span class="badge badge-purple" style="font-size:10px">${getTipoProdutoNome(tipoId)}</span>
    </div>
  </div>`;
}

function renderServicoCell(empresa){
  const tipoId=typeof empresa==='object'?empresa.tipo_id:null;
  return`<div style="padding:7px 0;border-bottom:1px solid var(--border)"><span class="badge badge-purple" style="font-size:10px">${getTipoProdutoNome(tipoId)}</span></div>`;
}

function renderEspecialistaCell(empresa){
  const esp=empresa?.esp_id?getEsp(empresa.esp_id):null;
  const aux=empresa?.aux_id?getEsp(empresa.aux_id):null;
  if(!esp&&!aux)return'<div style="padding:7px 0;color:var(--muted);font-size:12px;border-bottom:1px solid var(--border)">—</div>';
  return`<div style="padding:7px 0;border-bottom:1px solid var(--border)">
    ${esp?`<div style="display:flex;align-items:center;gap:5px;margin-bottom:${aux?'4px':'0'}">${av(esp,18)}<span style="font-size:11px"><strong>Esp:</strong> ${esp.nome}</span></div>`:''}
    ${aux?`<div style="display:flex;align-items:center;gap:5px">${av(aux,18)}<span style="font-size:11px"><strong>Aux:</strong> ${aux.nome}</span></div>`:''}
  </div>`;
}

function renderClientes(){
  const q=(document.getElementById('clientSearch')?.value||'').toLowerCase();
  const cols=getCliCols();
  const list=clientes.filter(c=>{
    if(!q)return true;
    const empNames=(c.empresas||[]).map(e=>typeof e==='object'?e.nome:e).join(' ').toLowerCase();
    const serviceNames=(c.empresas||[]).map(e=>getTipoProdutoNome(e?.tipo_id)).join(' ').toLowerCase();
    const sociosNames=(c.socios||[]).map(s=>s.nome||'').join(' ').toLowerCase();
    return c.nome.toLowerCase().includes(q)||empNames.includes(q)||serviceNames.includes(q)||sociosNames.includes(q);
  });

  // Build header
  let ths='<tr>';
  if(cols.nome)ths+='<th data-col-key="nome">Nome do Cliente</th>';
  if(cols.empresas)ths+='<th data-col-key="empresas">Empresas</th>';
  if(cols.servicos)ths+='<th data-col-key="servicos">Serviços</th>';
  if(cols.socios)ths+='<th data-col-key="socios">Sócios</th>';
  if(cols.contato)ths+='<th data-col-key="contato">Contato</th>';
  if(cols.cpf)ths+='<th data-col-key="cpf">CPF/CNPJ</th>';
  if(cols.aniv)ths+='<th data-col-key="aniv">Aniversário</th>';
  if(cols.especialistas)ths+='<th data-col-key="especialistas">Especialistas</th>';
  if(cols.fase)ths+='<th data-col-key="fase">Fase</th>';
  if(cols.status)ths+='<th data-col-key="status">Status</th>';
  ths+='<th data-col-key="acoes">Ações</th></tr>';
  const thead=document.getElementById('clientThead');if(thead)thead.innerHTML=ths;

  document.getElementById('clientBody').innerHTML=list.map(c=>{
    const isT=isBirthToday(c.aniv),isM=isBirthMonth(c.aniv);
    const emps=(c.empresas||[]);
    const socios=(c.socios||[]);
    let row='<tr>';
    if(cols.nome)row+=`<td style="min-width:180px"><div style="font-weight:800;color:var(--text)">${c.nome}${isT?' 🎉':isM?' 🎂':''}</div><div style="font-size:11px;color:var(--muted);margin-top:4px">${emps.length} empresa(s) vinculada(s)</div></td>`;
    if(cols.empresas)row+=`<td style="min-width:210px">${emps.length?emps.map(e=>renderEmpresaCell(e)).join(''):'—'}</td>`;
    if(cols.servicos)row+=`<td style="min-width:150px">${emps.length?emps.map(e=>renderServicoCell(e)).join(''):'—'}</td>`;
    if(cols.socios)row+=`<td style="font-size:12px">${socios.map(s=>`<div>${s.nome}${s.participacao?` <span style="color:var(--muted)">(${s.participacao}%)</span>`:''}</div>`).join('')||'—'}</td>`;
    if(cols.contato)row+=`<td style="color:var(--muted);font-size:12px">${c.tel||'—'}<br>${c.email||''}</td>`;
    if(cols.cpf)row+=`<td style="font-size:12px;color:var(--muted)">${c.cpf||'—'}</td>`;
    if(cols.aniv)row+=`<td style="font-family:'DM Mono',monospace;font-size:12px">${c.aniv?fmtD(c.aniv):'—'}</td>`;
    if(cols.especialistas)row+=`<td style="min-width:190px">${emps.length?emps.map(e=>renderEspecialistaCell(e)).join(''):'—'}</td>`;
    if(cols.fase)row+=`<td><span class="badge badge-blue" style="font-size:11px">${PHASES[c.fase]||'—'}</span></td>`;
    if(cols.status)row+=`<td><span class="badge ${c.status==='ativo'?'badge-green':c.status==='prospecto'?'badge-yellow':'badge-gray'}">${c.status}</span></td>`;
    row+=`<td><div class="tbl-actions">
      <button class="btn btn-ghost btn-xs" onclick="viewCliente(${c.id})">👁</button>
      <button class="btn btn-ghost btn-xs" onclick="editCliente(${c.id})">✏️</button>
      <button class="btn btn-danger btn-xs" onclick="deleteCliente(${c.id})">✕</button>
    </div></td></tr>`;
    return row;
  }).join('');
  refreshResizableTables();
}

function buildEspOptions(withEmpty=true){return(withEmpty?'<option value="">— Nenhum —</option>':'')+especialistas.map(e=>`<option value="${e.id}">${e.nome}</option>`).join('');}
function buildTipoOptions(sel=''){
  return'<option value="">— Selecione —</option>'+tiposProduto.filter(t=>t.ativo).map(t=>`<option value="${t.id}" ${t.id==sel?'selected':''}>${t.nome}</option>`).join('');
}
function addEmpresaRow(nome='',espId='',auxId='',tipoId=''){
  const container=document.getElementById('empresasContainer');
  const div=document.createElement('div');
  div.className='empresa-row';
  div.style.cssText='background:var(--light);border:1.5px solid var(--border);border-radius:10px;padding:12px 14px;display:grid;grid-template-columns:1.4fr 1fr 1fr 1fr auto;gap:10px;align-items:end';
  div.innerHTML=`
    <div class="form-group"><label class="form-label">Nome da Empresa *</label><input class="form-input empresa-nome" placeholder="Ex: Alpha Ltda" value="${nome}"></div>
    <div class="form-group"><label class="form-label">Tipo de Serviço</label><select class="form-select empresa-tipo">${buildTipoOptions(tipoId)}</select></div>
    <div class="form-group"><label class="form-label">Especialista</label><select class="form-select empresa-esp">${buildEspOptions()}</select></div>
    <div class="form-group"><label class="form-label">Auxiliar</label><select class="form-select empresa-aux">${buildEspOptions()}</select></div>
    <button type="button" class="btn btn-danger btn-sm" onclick="this.closest('.empresa-row').remove()" style="margin-bottom:1px">✕</button>`;
  container.appendChild(div);
  if(espId) div.querySelector('.empresa-esp').value=espId;
  if(auxId) div.querySelector('.empresa-aux').value=auxId;
}

// Sócios
function addSocioRow(nome='',cpf='',participacao='',aniv=''){
  const container=document.getElementById('sociosContainer');
  const div=document.createElement('div');
  div.className='socio-row';
  div.style.cssText='background:var(--light);border:1.5px solid var(--border);border-radius:10px;padding:12px 14px;display:grid;grid-template-columns:1.5fr 1fr 80px 1fr auto;gap:10px;align-items:end';
  div.innerHTML=`
    <div class="form-group"><label class="form-label">Nome do Sócio *</label><input class="form-input socio-nome" placeholder="Nome completo" value="${nome}"></div>
    <div class="form-group"><label class="form-label">CPF</label><input class="form-input socio-cpf" placeholder="000.000.000-00" value="${cpf}"></div>
    <div class="form-group"><label class="form-label">Part. (%)</label><input class="form-input socio-part" type="number" min="0" max="100" placeholder="50" value="${participacao}"></div>
    <div class="form-group"><label class="form-label">Aniversário</label><input class="form-input socio-aniv" type="date" value="${aniv}"></div>
    <button type="button" class="btn btn-danger btn-sm" onclick="this.closest('.socio-row').remove()" style="margin-bottom:1px">✕</button>`;
  container.appendChild(div);
}

// Tab switching
function switchClientTab(tab){
  ['dados','empresas','socios'].forEach(t=>{
    document.getElementById('tab'+t.charAt(0).toUpperCase()+t.slice(1)).classList.toggle('active',t===tab);
    document.getElementById('tab'+t.charAt(0).toUpperCase()+t.slice(1)+'Content').style.display=t===tab?'block':'none';
  });
}
function openClientModal(reset=true){
  if(reset){
    ['cId','cNome','cTel','cEmail','cEnd','cObs','cCpf','cProfissao'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
    document.getElementById('cAniv').value='';
    document.getElementById('clientModalTitle').textContent='Novo Cliente';
    document.getElementById('empresasContainer').innerHTML='';
    document.getElementById('sociosContainer').innerHTML='';
    addEmpresaRow();
    switchClientTab('dados');
  }
  popServico('cTipoProduto');
  document.getElementById('clientModal').style.display='flex';
}
function editCliente(id){
  const c=clientes.find(x=>x.id===id);if(!c)return;
  document.getElementById('cId').value=c.id;document.getElementById('clientModalTitle').textContent='Editar Cliente';
  document.getElementById('cNome').value=c.nome;document.getElementById('cTel').value=c.tel||'';document.getElementById('cEmail').value=c.email||'';
  document.getElementById('cAniv').value=c.aniv||'';document.getElementById('cEnd').value=c.endereco||'';document.getElementById('cObs').value=c.obs||'';
  document.getElementById('cFase').value=c.fase||0;document.getElementById('cStatus').value=c.status||'ativo';
  if(document.getElementById('cCpf'))document.getElementById('cCpf').value=c.cpf||'';
  if(document.getElementById('cProfissao'))document.getElementById('cProfissao').value=c.profissao||'';
  document.getElementById('empresasContainer').innerHTML='';
  const emps=c.empresas||[];
  if(emps.length===0){addEmpresaRow();}
  else{emps.forEach(emp=>addEmpresaRow(emp.nome||emp,emp.esp_id||'',emp.aux_id||'',emp.tipo_id||''));}
  document.getElementById('sociosContainer').innerHTML='';
  (c.socios||[]).forEach(s=>addSocioRow(s.nome||'',s.cpf||'',s.participacao||'',s.aniv||''));
  openClientModal(false);
}

function buildClienteDbPayload(obj){
  return {
    nome: obj.nome,
    telefone: obj.tel || null,
    email: obj.email || null,
    cpf_cnpj: obj.cpf || null,
    profissao: obj.profissao || null,
    aniversario: obj.aniv || null,
    endereco: obj.endereco || null,
    observacoes: obj.obs || null,
    esp_id1: obj.esp_id1 || null,
    esp_id2: obj.esp_id2 || null,
    status: obj.status || 'ativo',
    fase: Number(obj.fase) || 0
  };
}

async function replaceClienteEmpresasRows(clienteId, empresasData){
  const clienteIdNumber = Number(clienteId);
  const { error: deleteError } = await sb.from('empresas').delete().eq('cliente_id', clienteIdNumber);
  if(deleteError)throw deleteError;
  if(!empresasData.length)return;
  const rows = empresasData.map((empresa, index)=>(
    {
      cliente_id: clienteIdNumber,
      nome: empresa.nome,
      tipo_id: empresa.tipo_id || null,
      esp_id: empresa.esp_id || null,
      aux_id: empresa.aux_id || null,
      ordem: index
    }
  ));
  const { error: insertError } = await sb.from('empresas').insert(rows);
  if(insertError)throw insertError;
}

async function replaceClienteSociosRows(clienteId, sociosData){
  const clienteIdNumber = Number(clienteId);
  const { error: deleteError } = await sb.from('socios').delete().eq('cliente_id', clienteIdNumber);
  if(deleteError)throw deleteError;
  if(!sociosData.length)return;
  const rows = sociosData.map(socio=>(
    {
      cliente_id: clienteIdNumber,
      nome: socio.nome,
      cpf: socio.cpf || null,
      participacao: socio.participacao || null,
      aniversario: socio.aniv || null
    }
  ));
  const { error: insertError } = await sb.from('socios').insert(rows);
  if(insertError)throw insertError;
}

async function saveCliente(){
  const nome=document.getElementById('cNome').value.trim();if(!nome){alert('Nome obrigatório.');return;}
  const id=document.getElementById('cId').value;
  const empresas=[...document.querySelectorAll('#empresasContainer .empresa-row')].map(row=>({
    nome:row.querySelector('.empresa-nome').value.trim(),
    tipo_id:Number(row.querySelector('.empresa-tipo')?.value)||null,
    esp_id:Number(row.querySelector('.empresa-esp').value)||null,
    aux_id:Number(row.querySelector('.empresa-aux').value)||null
  })).filter(e=>e.nome);
  const socios=[...document.querySelectorAll('#sociosContainer .socio-row')].map(row=>({
    nome:row.querySelector('.socio-nome').value.trim(),
    cpf:row.querySelector('.socio-cpf').value.trim(),
    participacao:parseFloat(row.querySelector('.socio-part').value)||null,
    aniv:row.querySelector('.socio-aniv').value||null
  })).filter(s=>s.nome);
  const esp_id1=empresas[0]?.esp_id||null;
  const esp_id2=empresas[0]?.aux_id||null;
  const obj={nome,tel:document.getElementById('cTel').value,email:document.getElementById('cEmail').value,
    cpf:document.getElementById('cCpf')?.value||null,profissao:document.getElementById('cProfissao')?.value||null,
    aniv:document.getElementById('cAniv').value||null,endereco:document.getElementById('cEnd').value,
    obs:document.getElementById('cObs').value,empresas,socios,esp_id1,esp_id2,
    status:document.getElementById('cStatus').value,fase:parseInt(document.getElementById('cFase').value)||0};
  const payload = buildClienteDbPayload(obj);
  try{
    let clienteId = Number(id);
    if(clienteId){
      const { error } = await sb.from('clientes').update(payload).eq('id', clienteId);
      if(error)throw error;
    }else{
      const { data, error } = await sb.from('clientes').insert(payload).select('id').single();
      if(error)throw error;
      clienteId = Number(data.id);
    }

    await replaceClienteEmpresasRows(clienteId, empresas);
    await replaceClienteSociosRows(clienteId, socios);
    await loadAll();
  }catch(error){
    alert(error.message||'Não foi possível salvar o cliente.');
    return;
  }
  closeModal('clientModal');renderClientes();renderEspecialistas();renderDashboard();showToast('Cliente salvo!');
}
async function deleteCliente(id){
  if(!confirm('Remover cliente e todos os dados vinculados?'))return;
  try{
    const { error } = await sb.rpc('fn_deletar_cliente', { p_cliente_id: Number(id) });
    if(error)throw error;
    await loadAll();
  }catch(error){
    alert(error.message||'Não foi possível remover o cliente.');
    return;
  }
  renderClientes();renderEspecialistas();renderDashboard();showToast('Removido.');
}
function viewCliente(id){
  const c=clientes.find(x=>x.id===id);if(!c)return;
  const e1=getEsp(c.esp_id1),e2=c.esp_id2?getEsp(c.esp_id2):null;
  const cts=contratos.filter(ct=>ct.cliente_id===id);
  const parcsC=parcelas.filter(p=>p.cliente_id===id&&!p.is_entrada);
  const rec=parcsC.filter(p=>p.status==='pago').reduce((s,p)=>s+Number(p.valor),0);
  const fat=parcsC.reduce((s,p)=>s+Number(p.valor),0);
  const atras=parcsC.filter(p=>p.status==='atrasado');
  document.getElementById('detailContent').innerHTML=`
    <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:20px">
      <div><h2 style="font-size:22px;font-weight:800">${c.nome} ${isBirthToday(c.aniv)?'🎉':isBirthMonth(c.aniv)?'🎂':''}</h2>
      <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
        <span class="badge ${c.status==='ativo'?'badge-green':c.status==='prospecto'?'badge-yellow':'badge-gray'}">${c.status}</span>
        <span class="badge badge-blue">${PHASES[c.fase]||'—'}</span>
        ${(c.empresas||[]).map(e=>`<span class="company-tag">🏢 ${typeof e==='object'?e.nome:e}</span>`).join('')}
      </div></div>
      <button class="btn btn-ghost btn-sm" onclick="closeModal('detailModal')">✕</button>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:20px">
      <div style="background:var(--light);border-radius:10px;padding:12px"><div class="form-label">📞 Tel</div><div style="font-weight:600;margin-top:3px">${c.tel||'—'}</div></div>
      <div style="background:var(--light);border-radius:10px;padding:12px"><div class="form-label">✉️ E-mail</div><div style="font-weight:600;margin-top:3px">${c.email||'—'}</div></div>
      <div style="background:var(--light);border-radius:10px;padding:12px"><div class="form-label">🎂 Aniv.</div><div style="font-weight:600;margin-top:3px">${c.aniv?fmtD(c.aniv):'—'}</div></div>
      <div style="background:var(--light);border-radius:10px;padding:12px;grid-column:1/-1"><div class="form-label">📍 Endereço</div><div style="font-weight:600;margin-top:3px">${c.endereco||'—'}</div></div>
    </div>
    <div style="background:var(--light);border-radius:12px;padding:16px;margin-bottom:16px">
      <div class="card-title" style="margin-bottom:12px">🗺️ Fase da Consultoria</div>
      <div class="phase-track">${PHASES.map((ph,i)=>`<div class="phase-step ${i<c.fase?'done':i===c.fase?'active':''}"><div class="phase-dot">${i<c.fase?'✓':i+1}</div><div class="phase-label">${ph}</div></div>`).join('')}</div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:16px">
      <div style="background:var(--green-bg);border-radius:10px;padding:12px;text-align:center"><div class="form-label">Recebido</div><div style="font-size:16px;font-weight:800;color:var(--green)">${fmt(rec)}</div></div>
      <div style="background:var(--blue-bg);border-radius:10px;padding:12px;text-align:center"><div class="form-label">Faturado</div><div style="font-size:16px;font-weight:800;color:var(--accent)">${fmt(fat)}</div></div>
      <div style="background:${atras.length?'var(--red-bg)':'var(--yellow-bg)'};border-radius:10px;padding:12px;text-align:center"><div class="form-label">Atraso</div><div style="font-size:16px;font-weight:800;color:${atras.length?'var(--red)':'var(--yellow)'}">${atras.length}p</div></div>
    </div>
    ${cts.map(ct=>{const st=ctStatus(ct);const d=daysDiff(ct.fim);const pp=parcelas.filter(p=>p.contrato_id===ct.id&&!p.is_entrada);const pagas=pp.filter(p=>p.status==='pago').length;const prog=ct.parc>0?Math.round(pagas/ct.parc*100):0;return`<div style="border:1px solid var(--border);border-radius:10px;padding:14px;margin-bottom:10px"><div style="display:flex;justify-content:space-between;margin-bottom:10px"><div><div style="font-weight:700">${ct.categoria}</div><div style="font-size:12px;color:var(--muted)">${ct.descricao||''}</div></div><span class="badge ${st==='ativo'?'badge-green':st==='expirando'?'badge-yellow':'badge-gray'}">${st==='expirando'?`⚠ ${d}d`:st}</span></div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;font-size:12px;margin-bottom:10px"><div><div class="form-label">Total</div><div style="font-weight:600">${fmt(ct.valor)}</div></div><div><div class="form-label">Entrada</div><div style="font-weight:600">${ct.entrada>0?fmt(ct.entrada):'—'}</div></div><div><div class="form-label">Parcelas</div><div style="font-weight:600">${ct.parc}x ${fmt((ct.valor-ct.entrada)/ct.parc)}</div></div><div><div class="form-label">Pagas</div><div style="font-weight:600">${pagas}/${ct.parc}</div></div></div><div class="progress-bar"><div class="progress-fill" style="width:${prog}%;background:${st==='encerrado'?'var(--muted)':st==='expirando'?'var(--yellow)':'var(--green)'}"></div></div></div>`;}).join('')}
    <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px">
      <button class="btn btn-ghost" onclick="closeModal('detailModal')">Fechar</button>
      <button class="btn btn-primary" onclick="closeModal('detailModal');editCliente(${id})">✏️ Editar</button>
    </div>`;
  document.getElementById('detailModal').style.display='flex';
}

