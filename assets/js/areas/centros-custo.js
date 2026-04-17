// ══════════════════════════════════
// CENTROS DE CUSTO
// ══════════════════════════════════
function getActiveCentrosCusto(){
  return centrosCusto.filter(item=>item.ativo!==false).sort((a,b)=>String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR'));
}
function getCentroCustoById(id){
  return centrosCusto.find(item=>item.id===Number(id))||null;
}
function getCentroCustoNome(id){
  return getCentroCustoById(id)?.nome||'—';
}
function populateCentroCustoSelect(selectId,selectedId=''){
  const el=document.getElementById(selectId);if(!el)return;
  const options=getActiveCentrosCusto();
  el.innerHTML='<option value="">— Selecione —</option>'+options.map(item=>`<option value="${item.id}">${item.nome}</option>`).join('');
  const target=String(selectedId||'');
  el.value=options.some(item=>String(item.id)===target)?target:'';
}
function renderCentrosCusto(){
  const container=document.getElementById('centrosCustoList');
  if(!container)return;
  if(!centrosCusto.length){
    container.innerHTML='<div class="log-empty">Nenhum centro de custo cadastrado.</div>';
    return;
  }
  container.innerHTML=[...centrosCusto]
    .sort((a,b)=>String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR'))
    .map(item=>`
      <div class="produto-item">
        <div style="flex:1">
          <div style="font-weight:700;font-size:14px">${item.nome}</div>
          ${item.descricao?`<div style="font-size:12px;color:var(--muted);margin-top:2px">${item.descricao}</div>`:''}
        </div>
        <span class="badge ${item.ativo?'badge-green':'badge-gray'}">${item.ativo?'Ativo':'Inativo'}</span>
        <button class="btn btn-ghost btn-xs" onclick="editCentroCusto(${item.id})">✏️</button>
        <button class="btn btn-danger btn-xs" onclick="deleteCentroCusto(${item.id})">✕</button>
      </div>`).join('');
}
function openCentroCustoModal(reset=true){
  if(reset){
    ['ccId','ccNome','ccDesc'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
    document.getElementById('ccAtivo').value='true';
    document.getElementById('centroCustoModalTitle').textContent='Novo Centro de Custo';
  }
  document.getElementById('centroCustoModal').style.display='flex';
}
function editCentroCusto(id){
  const item=centrosCusto.find(entry=>entry.id===id);if(!item)return;
  document.getElementById('ccId').value=item.id;
  document.getElementById('ccNome').value=item.nome||'';
  document.getElementById('ccDesc').value=item.descricao||'';
  document.getElementById('ccAtivo').value=String(item.ativo!==false);
  document.getElementById('centroCustoModalTitle').textContent='Editar Centro de Custo';
  openCentroCustoModal(false);
}
async function saveCentroCusto(){
  const nome=(document.getElementById('ccNome').value||'').trim();
  if(!nome){alert('Nome do centro de custo é obrigatório.');return;}
  const id=Number(document.getElementById('ccId').value)||null;
  const obj={nome,descricao:document.getElementById('ccDesc').value||'',ativo:document.getElementById('ccAtivo').value==='true'};
  const duplicate=centrosCusto.find(item=>item.id!==id&&String(item.nome||'').trim().toLowerCase()===nome.toLowerCase());
  if(duplicate){alert('Já existe um centro de custo com esse nome.');return;}
  if(id){
    await sb.from('centros_custo').update(obj).eq('id',id);
    const index=centrosCusto.findIndex(item=>item.id===id);
    if(index>-1)centrosCusto[index]={...centrosCusto[index],...obj};
  }else{
    const {data}=await sb.from('centros_custo').insert(obj).select().single();
    centrosCusto.push(data);
  }
  closeModal('centroCustoModal');
  renderCentrosCusto();
  populateCentroCustoSelect('pcCentroCusto');
  syncFinancePaymentPlanOptions();
  showToast('Centro de custo salvo!');
}
async function deleteCentroCusto(id){
  const hasPlan=planosConta.some(item=>Number(item.centro_custo_id)===Number(id));
  if(hasPlan){alert('Existem planos de conta vinculados a este centro de custo. Remova ou altere esses planos antes de excluir.');return;}
  const hasLancamento=parcelas.some(item=>Number(item.centro_custo_id)===Number(id));
  if(hasLancamento){alert('Este centro de custo já está vinculado a lançamentos financeiros e não pode ser removido.');return;}
  if(!confirm('Remover centro de custo?'))return;
  await sb.from('centros_custo').delete().eq('id',id);
  centrosCusto=centrosCusto.filter(item=>item.id!==id);
  renderCentrosCusto();
  populateCentroCustoSelect('pcCentroCusto');
  syncFinancePaymentPlanOptions();
  showToast('Centro de custo removido.');
}
