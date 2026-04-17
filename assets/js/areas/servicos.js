// ══════════════════════════════════
// SERVICOS
// ══════════════════════════════════
function renderServicos(){
  document.getElementById('servicosList').innerHTML=tiposProduto.length?tiposProduto.map(p=>`
    <div class="produto-item">
      <div style="flex:1">
        <div style="font-weight:700;font-size:14px">${p.nome}</div>
        ${p.descricao?`<div style="font-size:12px;color:var(--muted);margin-top:2px">${p.descricao}</div>`:''}
      </div>
      <span class="badge ${p.ativo?'badge-green':'badge-gray'}">${p.ativo?'Ativo':'Inativo'}</span>
      <button class="btn btn-ghost btn-xs" onclick="editServico(${p.id})">✏️</button>
      <button class="btn btn-danger btn-xs" onclick="deleteServico(${p.id})">✕</button>
    </div>`).join(''):'<div style="color:var(--muted);padding:20px;text-align:center">Nenhum serviço cadastrado.</div>';
}
function openServicoModal(reset=true){
  if(reset){['svcId','svcNome','svcDesc'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});document.getElementById('servicoModalTitle').textContent='Novo Serviço';document.getElementById('svcAtivo').value='true';}
  document.getElementById('servicoModal').style.display='flex';
}
function editServico(id){
  const p=tiposProduto.find(x=>x.id===id);if(!p)return;
  document.getElementById('svcId').value=p.id;document.getElementById('servicoModalTitle').textContent='Editar Serviço';
  document.getElementById('svcNome').value=p.nome;document.getElementById('svcDesc').value=p.descricao||'';document.getElementById('svcAtivo').value=String(p.ativo);
  openServicoModal(false);
}
async function saveServico(){
  const nome=document.getElementById('svcNome').value.trim();if(!nome){alert('Nome obrigatório.');return;}
  const id=document.getElementById('svcId').value;
  const obj={nome,descricao:document.getElementById('svcDesc').value,ativo:document.getElementById('svcAtivo').value==='true'};
  if(id){await sb.from('tipos_produto').update(obj).eq('id',parseInt(id));const i=tiposProduto.findIndex(x=>x.id===parseInt(id));tiposProduto[i]={...tiposProduto[i],...obj};}
  else{const{data}=await sb.from('tipos_produto').insert(obj).select().single();tiposProduto.push(data);}
  closeModal('servicoModal');renderServicos();showToast('Serviço salvo!');
}
async function deleteServico(id){
  if(!confirm('Remover serviço?'))return;
  await sb.from('tipos_produto').delete().eq('id',id);
  tiposProduto=tiposProduto.filter(p=>p.id!==id);renderServicos();showToast('Removido.');
}
function popServico(id){
  const el=document.getElementById(id);if(!el)return;
  el.innerHTML='<option value="">— Sem serviço —</option>'+tiposProduto.filter(p=>p.ativo).map(p=>`<option value="${p.id}">${p.nome}</option>`).join('');
}

