// ══════════════════════════════════
// ESPECIALISTAS
// ══════════════════════════════════
function buildEspecialistaCarteiraFallback(espId){
  const carteira=getEspecialistaCarteiraData(espId);
  const especialista=getEsp(espId);
  return{
    especialista_id:Number(espId),
    nome:especialista.nome,
    cor:especialista.cor,
    cargo:especialista.cargo,
    total_clientes:carteira.clientes.length,
    total_empresas:carteira.empresas.length,
    total_contratos:carteira.contratos.length,
    valor_carteira:carteira.totalContratos,
    clientes:carteira.clientes.map(item=>({
      cliente_id:Number(item.cliente.id),
      cliente_nome:item.cliente.nome,
      cliente_fase:item.cliente.fase,
      empresas:(item.empresas||[]).map(emp=>({
        nome:emp.nome,
        papel:emp.papel,
        tipo_id:emp.tipo_id||null,
        valor_empresa:item.contratos.reduce((sum,contrato)=>sum+sumValues((contrato.div.empresas||[]).filter(empresa=>empresa.nome===emp.nome),empresa=>empresa.valor),0)
      })),
      contratos:(item.contratos||[]).map(contrato=>({
        contrato_id:Number(contrato.ct.id),
        categoria:contrato.ct.categoria,
        inicio:contrato.ct.inicio,
        fim:contrato.ct.fim,
        valor:Number(contrato.div.valor||0)
      }))
    }))
  };
}

function buildEspecialistaResumoFallback(especialista){
  const carteira=buildEspecialistaCarteiraFallback(especialista.id);
  const preview=(carteira.clientes||[])
    .flatMap(item=>(item.empresas||[]).map(emp=>({nome:emp.nome,valor_empresa:Number(emp.valor_empresa||0)})))
    .sort((a,b)=>Number(b.valor_empresa||0)-Number(a.valor_empresa||0)||String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR'))
    .slice(0,3);
  return{
    id:Number(especialista.id),
    nome:especialista.nome,
    cor:especialista.cor,
    cargo:especialista.cargo,
    total_clientes:carteira.total_clientes,
    total_empresas:carteira.total_empresas,
    total_contratos:carteira.total_contratos,
    valor_carteira:carteira.valor_carteira,
    preview_empresas:preview
  };
}

function isMissingEspecialistaCarteiraFunction(error){
  const raw=`${error?.message||error?.details||error?.hint||''}`.toLowerCase();
  return(raw.includes('fn_especialistas_carteira_resumo')||raw.includes('fn_especialista_carteira'))&&(raw.includes('does not exist')||raw.includes('could not find the function'));
}

async function fetchEspecialistasCarteiraResumo(){
  try{
    const { data, error } = await sb.rpc('fn_especialistas_carteira_resumo');
    if(error)throw error;
    return Array.isArray(data)?data:[];
  }catch(error){
    if(!isMissingEspecialistaCarteiraFunction(error))console.error('Falha ao carregar resumo da carteira de especialistas', error);
    return especialistas.map(buildEspecialistaResumoFallback);
  }
}

async function fetchEspecialistaCarteiraDetalhe(espId){
  try{
    const { data, error } = await sb.rpc('fn_especialista_carteira', { p_especialista_id:Number(espId) });
    if(error)throw error;
    if(data&&typeof data==='object'&&Object.keys(data).length)return data;
  }catch(error){
    if(!isMissingEspecialistaCarteiraFunction(error))console.error('Falha ao carregar detalhe da carteira do especialista', error);
  }
  return buildEspecialistaCarteiraFallback(espId);
}

function getEspecialistaClientAssignments(espId){
  return clientes.map(cliente=>{
    const empresas=(cliente.empresas||[]).map(empresa=>{
      const nome=typeof empresa==='object'?empresa.nome:empresa;
      const espPrincipal=typeof empresa==='object'?Number(empresa.esp_id)||null:null;
      const espAuxiliar=typeof empresa==='object'?Number(empresa.aux_id)||null:null;
      let papel=null;
      if(espPrincipal===Number(espId))papel='Especialista';
      else if(espAuxiliar===Number(espId))papel='Auxiliar';
      else if(!papel&&typeof empresa!=='object'){
        if(Number(cliente.esp_id1)===Number(espId))papel='Especialista';
        else if(Number(cliente.esp_id2)===Number(espId))papel='Auxiliar';
      }
      if(!papel)return null;
      return{nome,papel,tipo_id:typeof empresa==='object'?empresa.tipo_id||null:null};
    }).filter(Boolean);
    if(!empresas.length)return null;
    return{cliente,empresas};
  }).filter(Boolean);
}

function getEspecialistaContratoAssignments(espId){
  return contratos.map(ct=>{
    const div=getContratoDivisionData(ct).especialistas.find(item=>Number(item.esp_id)===Number(espId));
    if(!div)return null;
    return{ct,cliente:getCl(ct.cliente_id),div};
  }).filter(Boolean);
}

function getEspecialistaCarteiraData(espId){
  const clientAssignments=getEspecialistaClientAssignments(espId);
  const contractAssignments=getEspecialistaContratoAssignments(espId);
  const contractMap=new Map(contractAssignments.map(item=>[Number(item.ct.id),item]));
  const clientMap=new Map();

  clientAssignments.forEach(item=>{
    clientMap.set(Number(item.cliente.id),{
      cliente:item.cliente,
      empresas:[...item.empresas],
      contratos:[]
    });
  });

  contractAssignments.forEach(item=>{
    const key=Number(item.cliente.id);
    if(!clientMap.has(key)){
      clientMap.set(key,{cliente:item.cliente,empresas:[],contratos:[]});
    }
    const entry=clientMap.get(key);
    entry.contratos.push(item);
    item.div.empresas.forEach(emp=>{
      const exists=entry.empresas.some(existing=>existing.nome===emp.nome&&existing.papel===emp.papel);
      if(!exists)entry.empresas.push({nome:emp.nome,papel:emp.papel||'Especialista',tipo_id:emp.tipo_id||null});
    });
  });

  const clientesList=[...clientMap.values()].sort((a,b)=>String(a.cliente.nome||'').localeCompare(String(b.cliente.nome||''),'pt-BR'));
  return{
    clientes:clientesList,
    contratos:contractAssignments,
    empresas:[...new Set(clientesList.flatMap(item=>item.empresas.map(emp=>`${item.cliente.id}:${emp.nome}`)))],
    totalContratos:contractAssignments.reduce((sum,item)=>sum+Number(item.div.valor||0),0),
    contractMap
  };
}

async function renderEspecialistas(){
  const resumoList=await fetchEspecialistasCarteiraResumo();
  const resumoMap=new Map(resumoList.map(item=>[Number(item.id),item]));
  document.getElementById('espGrid').innerHTML=especialistas.map(e=>{
    const resumo=resumoMap.get(Number(e.id))||buildEspecialistaResumoFallback(e);
    const clC=Number(resumo.total_clientes||0);
    const ctC=Number(resumo.total_contratos||0);
    const empC=Number(resumo.total_empresas||0);
    const tot=Number(resumo.valor_carteira||0);
    const preview=(resumo.preview_empresas||[]).map(emp=>`<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid var(--border);font-size:11px"><span style="color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${emp.nome}</span><strong style="color:var(--accent)">${Number(emp.valor_empresa||0)?fmt(emp.valor_empresa):'Sem contrato'}</strong></div>`).join('');
    return`<div style="background:white;border:1px solid var(--border);border-radius:14px;padding:20px;transition:all .2s" onmouseover="this.style.borderColor='var(--accent)'" onmouseout="this.style.borderColor='var(--border)'">
      <div style="display:flex;gap:14px;align-items:center;margin-bottom:16px">${av(e,48)}<div><div style="font-weight:800;font-size:15px">${e.nome}</div><div style="font-size:12px;color:var(--muted);margin-top:2px">${e.cargo||''}</div></div></div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:12px">
        <div style="background:var(--light);border-radius:8px;padding:10px;text-align:center"><div style="font-size:22px;font-weight:800">${clC}</div><div style="font-size:11px;color:var(--muted)">Clientes</div></div>
        <div style="background:var(--light);border-radius:8px;padding:10px;text-align:center"><div style="font-size:22px;font-weight:800">${ctC}</div><div style="font-size:11px;color:var(--muted)">Contratos</div></div>
        <div style="background:var(--light);border-radius:8px;padding:10px;text-align:center"><div style="font-size:22px;font-weight:800">${empC}</div><div style="font-size:11px;color:var(--muted)">Empresas</div></div>
      </div>
      <div style="background:var(--blue-bg);border-radius:8px;padding:8px;text-align:center;font-size:13px;font-weight:700;color:var(--accent);margin-bottom:12px">${fmt(tot)}</div>
      <div style="background:var(--light);border-radius:10px;padding:0 10px;margin-bottom:12px;min-height:48px">${preview||'<div style="padding:12px 0;font-size:11px;color:var(--muted);text-align:center">Sem empresas vinculadas na carteira.</div>'}</div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-ghost btn-sm" style="flex:1" onclick="viewEspClients(${e.id})">👥 Carteira</button>
        <button class="btn btn-ghost btn-sm" onclick="editEsp(${e.id})">✏️</button>
        <button class="btn btn-danger btn-sm" onclick="deleteEsp(${e.id})">✕</button>
      </div>
    </div>`;
  }).join('');
}
async function viewEspClients(espId){
  const e=getEsp(espId);
  const carteira=await fetchEspecialistaCarteiraDetalhe(espId);
  const clientesCarteira=Array.isArray(carteira?.clientes)?carteira.clientes:[];
  document.getElementById('espCliTitle').textContent=`${e.nome} — ${clientesCarteira.length} cliente(s)`;
  document.getElementById('espCliList').innerHTML=clientesCarteira.map(item=>{
    const contratosHtml=(item.contratos||[]).map(contrato=>`<div style="margin-top:8px;padding:8px 10px;background:white;border:1px solid var(--border);border-radius:10px">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:start">
        <div>
          <div style="font-size:12px;font-weight:700;color:var(--text)">${contrato.categoria||'Contrato'}</div>
          <div style="font-size:11px;color:var(--muted);margin-top:2px">Início ${fmtD(contrato.inicio)} · Encerramento ${fmtD(contrato.fim)}</div>
        </div>
        <strong style="font-size:11px;color:var(--accent);white-space:nowrap">${fmt(contrato.valor)}</strong>
      </div>
    </div>`).join('');
    const empTags=(item.empresas||[]).map(emp=>{
      const valorEmpresa=Number(emp.valor_empresa||0);
      return`<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;background:var(--light);border-radius:8px;padding:8px 10px"><div style="display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap"><span class="company-tag" style="font-size:10px;margin:0">🏢 ${emp.nome}</span><span class="badge ${emp.papel==='Auxiliar'?'badge-gray':'badge-blue'}" style="font-size:10px">${emp.papel}</span>${emp.tipo_id?`<span class="badge badge-purple" style="font-size:10px">${getTipoProdutoNome(emp.tipo_id)}</span>`:''}</div><strong style="font-size:11px;color:var(--accent);white-space:nowrap">${valorEmpresa?fmt(valorEmpresa):'Sem valor'}</strong></div>`;
    }).join('');
    return`<div style="display:flex;align-items:start;gap:12px;padding:12px 0;border-bottom:1px solid var(--border);cursor:pointer" onclick="closeModal('espCliModal');viewCliente(${item.cliente_id})">
      <span style="font-size:20px;margin-top:2px">👤</span>
      <div style="flex:1;min-width:0"><div style="font-weight:700">${item.cliente_nome}</div><div style="font-size:11px;color:var(--muted);margin-top:3px">${(item.contratos||[]).length} contrato(s) na base de contratos · ${(item.empresas||[]).length} empresa(s) vinculada(s)</div><div style="font-size:12px;font-weight:700;color:var(--accent);margin-top:5px">Total da carteira: ${fmt(sumValues(item.contratos||[],contrato=>contrato.valor))}</div>${empTags}${contratosHtml}</div>
      <div style="font-size:11px;color:var(--muted);white-space:nowrap">${PHASES[item.cliente_fase]||'—'}</div>
    </div>`;
  }).join('')||'<div style="color:var(--muted);padding:20px;text-align:center">Nenhum cliente vinculado na base atual.</div>';
  document.getElementById('espCliModal').style.display='flex';
}
function openEspModal(){['espId','espNome','espCargo'].forEach(id=>document.getElementById(id).value='');document.getElementById('espTitle').textContent='Novo Especialista';document.getElementById('espModal').style.display='flex';}
function editEsp(id){const e=especialistas.find(x=>x.id===id);if(!e)return;document.getElementById('espId').value=e.id;document.getElementById('espTitle').textContent='Editar';document.getElementById('espNome').value=e.nome;document.getElementById('espCargo').value=e.cargo||'';document.getElementById('espCor').value=e.cor;document.getElementById('espModal').style.display='flex';}
async function saveEsp(){
  const nome=document.getElementById('espNome').value.trim();if(!nome){alert('Nome obrigatório.');return;}
  const id=document.getElementById('espId').value;const obj={nome,cargo:document.getElementById('espCargo').value,cor:document.getElementById('espCor').value};
  if(id){await sb.from('especialistas').update(obj).eq('id',Number(id));const i=especialistas.findIndex(x=>Number(x.id)===Number(id));especialistas[i]={...especialistas[i],...obj};}
  else{const{data}=await sb.from('especialistas').insert(obj).select().single();especialistas.push(data);}
  closeModal('espModal');renderEspecialistas();showToast('Salvo!');
}
async function deleteEsp(id){if(!confirm('Remover especialista?'))return;await sb.from('especialistas').delete().eq('id',id);especialistas=especialistas.filter(e=>e.id!==id);renderEspecialistas();}

