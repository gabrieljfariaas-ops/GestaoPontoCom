// ══════════════════════════════════
// PLANOS DE CONTA
// ══════════════════════════════════
function getActivePlanosConta(){
  return planosConta.filter(item=>item.ativo!==false);
}
function getPlanosContaCentros(){
  return getActiveCentrosCusto();
}
function getPlanosContaByCentro(centroCusto){
  return getActivePlanosConta()
    .filter(item=>String(item.centro_custo_id||'')===String(centroCusto||''))
    .sort((a,b)=>String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR'));
}
function syncFinancePaymentPlanOptions(selectedPlanoId=''){
  const centroEl=document.getElementById('lCentroCusto');
  const centroNomeEl=document.getElementById('lCentroCustoNome');
  const planoEl=document.getElementById('lPlanoConta');
  if(!centroEl||!centroNomeEl||!planoEl)return;
  const planos=getActivePlanosConta().sort((a,b)=>String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR'));
  const currentPlanoId=String(selectedPlanoId||planoEl.value||'');
  planoEl.innerHTML='<option value="">— Selecione —</option>'+planos.map(item=>`<option value="${item.id}">${item.nome}</option>`).join('');
  planoEl.value=planos.some(item=>String(item.id)===currentPlanoId)?currentPlanoId:'';
  const planoSelecionado=planos.find(item=>String(item.id)===String(planoEl.value))||null;
  const centro=getCentroCustoById(planoSelecionado?.centro_custo_id);
  centroEl.value=centro?.id||'';
  centroNomeEl.value=centro?.nome||'';
}
function renderPlanosConta(){
  const container=document.getElementById('planosContaList');
  if(!container)return;
  if(!planosConta.length){
    container.innerHTML='<div class="log-empty">Nenhum plano de conta cadastrado.</div>';
    return;
  }
  const groups={};
  [...planosConta]
    .sort((a,b)=>getCentroCustoNome(a.centro_custo_id).localeCompare(getCentroCustoNome(b.centro_custo_id),'pt-BR')||String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR'))
    .forEach(item=>{
      const key=getCentroCustoNome(item.centro_custo_id);
      if(!groups[key])groups[key]=[];
      groups[key].push(item);
    });
  container.innerHTML=Object.entries(groups).map(([centro,itens])=>`
    <div class="task-client-group">
      <div class="task-client-header" style="cursor:default;background:#f8fbfd;border:1px solid #e7eef5">
        <span class="task-client-name">${centro}</span>
        <span class="task-client-count">${itens.length} plano(s)</span>
      </div>
      ${itens.map(item=>`
        <div class="produto-item" style="margin-bottom:10px">
          <div style="flex:1;min-width:0">
            <div style="font-weight:700;font-size:14px">${item.nome}</div>
            ${item.descricao?`<div style="font-size:12px;color:var(--muted);margin-top:3px">${item.descricao}</div>`:''}
          </div>
          <span class="badge ${item.ativo?'badge-green':'badge-gray'}">${item.ativo?'Ativo':'Inativo'}</span>
          <button class="btn btn-ghost btn-xs" onclick="editPlanoConta(${item.id})">✏️</button>
          <button class="btn btn-danger btn-xs" onclick="deletePlanoConta(${item.id})">✕</button>
        </div>`).join('')}
    </div>`).join('');
}
function openPlanoContaModal(reset=true,selectedCentroId=''){
  populateCentroCustoSelect('pcCentroCusto',selectedCentroId);
  if(reset){
    ['pcId','pcNome','pcDesc'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
    document.getElementById('pcCentroCusto').value='';
    document.getElementById('pcAtivo').value='true';
    document.getElementById('planoContaModalTitle').textContent='Novo Plano de Conta';
  }
  document.getElementById('planoContaModal').style.display='flex';
}
function editPlanoConta(id){
  const item=planosConta.find(entry=>entry.id===id);if(!item)return;
  document.getElementById('pcId').value=item.id;
  document.getElementById('pcNome').value=item.nome||'';
  document.getElementById('pcDesc').value=item.descricao||'';
  document.getElementById('pcAtivo').value=String(item.ativo!==false);
  document.getElementById('planoContaModalTitle').textContent='Editar Plano de Conta';
  openPlanoContaModal(false,item.centro_custo_id||'');
}
async function savePlanoConta(){
  const centroCustoId=Number(document.getElementById('pcCentroCusto').value)||null;
  const nome=(document.getElementById('pcNome').value||'').trim();
  if(!getActiveCentrosCusto().length){alert('Cadastre um centro de custo antes de criar o plano de conta.');goPage('centroscusto');return;}
  if(!centroCustoId||!nome){alert('Centro de custos e plano de conta são obrigatórios.');return;}
  const id=Number(document.getElementById('pcId').value)||null;
  const obj={
    centro_custo_id:centroCustoId,
    nome,
    descricao:document.getElementById('pcDesc').value||'',
    ativo:document.getElementById('pcAtivo').value==='true'
  };
  const duplicate=planosConta.find(item=>Number(item.id)!==Number(id)&&Number(item.centro_custo_id)===centroCustoId&&String(item.nome||'').trim().toLowerCase()===nome.toLowerCase());
  if(duplicate){alert('Já existe um plano de conta com esse nome dentro deste centro de custos.');return;}
  if(id){
    await sb.from('planos_conta').update(obj).eq('id',id);
    const index=planosConta.findIndex(item=>Number(item.id)===Number(id));
    if(index>-1)planosConta[index]={...planosConta[index],...obj};
  }else{
    const {data}=await sb.from('planos_conta').insert(obj).select().single();
    planosConta.push(data);
  }
  closeModal('planoContaModal');
  renderPlanosConta();
  if(document.getElementById('lTipoMov')?.value==='pagamento')syncFinancePaymentPlanOptions();
  showToast('Plano de conta salvo!');
}
async function deletePlanoConta(id){
  const linked=parcelas.some(item=>item.plano_conta_id===id);
  if(linked){alert('Este plano já está vinculado a pagamentos e não pode ser removido.');return;}
  if(!confirm('Remover plano de conta?'))return;
  await sb.from('planos_conta').delete().eq('id',id);
  planosConta=planosConta.filter(item=>item.id!==id);
  renderPlanosConta();
  syncFinancePaymentPlanOptions();
  showToast('Plano de conta removido.');
}
