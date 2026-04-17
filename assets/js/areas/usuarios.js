// ══════════════════════════════════
// USUÁRIOS
// ══════════════════════════════════
const isAdmin=()=>currentUser?.perfil==='admin';
function getPermissionSections(){
  const mainItems=NAV_ITEMS.filter(item=>ALL_PERMS.includes(item.id));
  const groupSections=NAV_GROUPS.map(group=>({
    id:group.id,
    title:group.label,
    subtitle:'Subpáginas',
    items:group.children.filter(item=>ALL_PERMS.includes(item.id))
  })).filter(section=>section.items.length);
  return[
    {id:'main',title:'Páginas principais',subtitle:'Acesso direto',items:mainItems},
    ...groupSections
  ].filter(section=>section.items.length);
}
function getPermLabel(permId){
  const navItem=[...NAV_ITEMS,...NAV_GROUPS.flatMap(group=>group.children)].find(item=>item.id===permId);
  return navItem?.label||PERM_LABELS[permId]||permId;
}
function hasPermSelected(permId){
  return document.getElementById('perm_'+permId)?.classList.contains('on');
}
function setPermState(permId,isOn){
  const el=document.getElementById('perm_'+permId);
  if(!el)return;
  el.classList.toggle('on',isOn);
  const check=el.querySelector('.perm-check');
  if(check)check.textContent=isOn?'✓':'';
}
function getSectionPermIds(sectionId){
  return getPermissionSections().find(section=>section.id===sectionId)?.items.map(item=>item.id)||[];
}
function togglePermSection(sectionId){
  const permIds=getSectionPermIds(sectionId);
  if(!permIds.length)return;
  const shouldEnable=permIds.some(permId=>!hasPermSelected(permId));
  permIds.forEach(permId=>setPermState(permId,shouldEnable));
}
function formatUserPerms(perms=[]){
  return ALL_PERMS.filter(perm=>perms.includes(perm)).map(getPermLabel).join(', ');
}
function getUserEspecialistaNome(especialistaId){
  if(!especialistaId)return '—';
  return getEsp(especialistaId).nome||'—';
}
function buildEspecialistaOptions(selectedId=''){
  const selectedValue=selectedId?String(selectedId):'';
  return '<option value="">— Nenhum —</option>'+especialistas.map(e=>`<option value="${e.id}" ${String(e.id)===selectedValue?'selected':''}>${e.nome}</option>`).join('');
}
function populateUserEspecialistaSelect(selectedId=''){
  const select=document.getElementById('uEspecialista');
  if(!select)return;
  select.innerHTML=buildEspecialistaOptions(selectedId);
}
function renderUsuarios(){
  document.getElementById('userBody').innerHTML=usuarios.map(u=>`<tr>
    <td style="font-weight:600">${u.nome}${u.id===currentUser.id?` <span class="badge badge-blue" style="font-size:10px">Você</span>`:''}</td>
    <td style="font-family:'DM Mono',monospace;font-size:12px">${u.email||u.usuario||'—'}</td>
    <td><span class="badge ${u.perfil==='admin'?'badge-purple':u.perfil==='gestor'?'badge-blue':'badge-gray'}">${u.perfil}</span></td>
    <td style="font-size:12px;color:var(--text2)">${getUserEspecialistaNome(u.especialista_id)}</td>
    <td><span class="badge badge-gray">Supabase Auth</span></td>
    <td style="font-size:11px;color:var(--muted);max-width:180px">${formatUserPerms(u.perms||[])}</td>
    <td><span class="badge ${u.first_login?'badge-yellow':'badge-green'}">${u.first_login?'1º acesso':'Ativo'}</span></td>
    <td>${isAdmin()?`<div class="tbl-actions"><button class="btn btn-ghost btn-xs" onclick="editUser(${u.id})">✏️</button>${u.id!==currentUser.id?`<button class="btn btn-danger btn-xs" onclick="deleteUser(${u.id})">✕</button>`:''}</div>`:''}</td>
  </tr>`).join('');
  refreshResizableTables();
}
function buildPermUI(perms){return getPermissionSections().map(section=>`<section class="perm-section"><button class="perm-section-head" type="button" onclick="togglePermSection('${section.id}')"><div><strong>${section.title}</strong><span>${section.subtitle}</span></div><small>${section.items.length} item(ns)</small></button><div class="perm-grid">${section.items.map(item=>{const on=perms.includes(item.id);return`<div class="perm-item ${on?'on':''}" id="perm_${item.id}" onclick="togglePerm('${item.id}')"><div class="perm-check">${on?'✓':''}</div><div><span class="perm-label">${item.label}</span><small class="perm-meta">${section.subtitle}</small></div></div>`;}).join('')}</div></section>`).join('');}
function togglePerm(p){setPermState(p,!hasPermSelected(p));}
function getSelPerms(){return ALL_PERMS.filter(p=>document.getElementById('perm_'+p)?.classList.contains('on'));}
function updatePermUI(){const pf=document.getElementById('uPerfil').value;document.getElementById('permGrid').innerHTML=buildPermUI(DEF_PERMS[pf]||[]);}

function getUsersAdminUnavailableMessage(){
  return 'A gestão segura de usuários depende da Edge Function admin-users. Publique a função no Supabase antes de usar esta tela.';
}

function isMissingAdminUsersFunction(status,payload,message=''){
  const raw=`${message} ${payload?.error||payload?.message||''}`.toLowerCase();
  return status===404||raw.includes('admin-users')&&(raw.includes('not found')||raw.includes('failed to send a request to the edge function'));
}

async function invokeAdminUsers(action,payload={}){
  const { data: sessionData } = await sb.auth.getSession();
  const accessToken=sessionData?.session?.access_token;
  if(!accessToken)throw new Error('Sessão expirada. Entre novamente no sistema.');
  const response=await fetch(`${SUPABASE_URL}/functions/v1/admin-users`,{
    method:'POST',
    headers:{
      'Content-Type':'application/json',
      'apikey':SUPABASE_PUBLISHABLE_KEY,
      'Authorization':`Bearer ${accessToken}`
    },
    body:JSON.stringify({ action, ...payload })
  });
  let data=null;
  try{
    data=await response.json();
  }catch(parseError){}
  if(!response.ok){
    if(isMissingAdminUsersFunction(response.status,data,response.statusText))throw new Error(getUsersAdminUnavailableMessage());
    throw new Error(data?.error||data?.message||`Falha ao comunicar com a gestão de usuários (${response.status}).`);
  }
  if(data?.error)throw new Error(data.error);
  return data;
}

function resetUserForm(){
  document.getElementById('uId').value='';
  document.getElementById('uNome').value='';
  document.getElementById('uUser').value='';
  document.getElementById('uPass').value='';
  document.getElementById('uPerfil').value='especialista';
  document.getElementById('uFirst').value='sim';
  document.getElementById('userTitle').textContent='Novo Usuário';
  document.getElementById('userModalSubtitle').textContent='Crie o acesso no Supabase Auth e vincule as permissões internas.';
  document.getElementById('uPassLabel').textContent='Senha temporária *';
  populateUserEspecialistaSelect('');
  document.getElementById('permGrid').innerHTML=buildPermUI(DEF_PERMS.especialista||[]);
}

function openUserModal(){
  if(!isAdmin())return;
  resetUserForm();
  document.getElementById('userModal').style.display='flex';
}

function editUser(id){
  if(!isAdmin())return;
  const user=usuarios.find(item=>Number(item.id)===Number(id));
  if(!user)return;
  document.getElementById('uId').value=String(user.id);
  document.getElementById('uNome').value=user.nome||'';
  document.getElementById('uUser').value=user.email||user.usuario||'';
  document.getElementById('uPass').value='';
  document.getElementById('uPerfil').value=user.perfil||'especialista';
  document.getElementById('uFirst').value=user.first_login?'sim':'nao';
  document.getElementById('userTitle').textContent='Editar Usuário';
  document.getElementById('userModalSubtitle').textContent='Atualize o cadastro interno e, se quiser, redefina a senha do Supabase Auth.';
  document.getElementById('uPassLabel').textContent='Nova senha';
  populateUserEspecialistaSelect(user.especialista_id||'');
  document.getElementById('permGrid').innerHTML=buildPermUI(user.perms||DEF_PERMS[user.perfil]||[]);
  document.getElementById('userModal').style.display='flex';
}

async function saveUser(){
  const id=Number(document.getElementById('uId').value)||null;
  const isEditingCurrentUser=id&&Number(id)===Number(currentUser?.id);
  const nome=document.getElementById('uNome').value.trim();
  const email=document.getElementById('uUser').value.trim().toLowerCase();
  const senha=document.getElementById('uPass').value;
  const perfil=document.getElementById('uPerfil').value;
  const especialistaIdRaw=toEntityId(document.getElementById('uEspecialista').value);
  const especialistaId=especialistaIdRaw&&especialistaIdRaw>0?especialistaIdRaw:null;
  const firstLogin=document.getElementById('uFirst').value==='sim';
  const perms=getSelPerms();
  if(!nome){alert('Nome é obrigatório.');return;}
  if(!email){alert('E-mail é obrigatório.');return;}
  if(!id&&senha.length<6){alert('Informe uma senha temporária com pelo menos 6 caracteres.');return;}
  if(id&&senha&&senha.length<6){alert('Se informar nova senha, ela deve ter pelo menos 6 caracteres.');return;}
  try{
    await invokeAdminUsers(id?'update':'create', {
      userId:id,
      nome,
      email,
      password:senha||null,
      perfil,
      especialista_id:especialistaId,
      first_login:firstLogin,
      perms
    });
    await loadAll();
  }catch(error){
    alert(error.message||'Não foi possível salvar o usuário.');
    return;
  }
  currentUser=usuarios.find(user=>user.id===currentUser?.id)||currentUser;
  refreshCurrentUserUI();
  closeModal('userModal');
  if(isEditingCurrentUser){
    const activePage=refreshNavigationForCurrentUser();
    if(!activePage){
      if(typeof forceLoggedOutState==='function'){
        await forceLoggedOutState('Seu acesso foi atualizado e não há nenhuma página liberada para este usuário. Entre em contato com um administrador.');
      }
      return;
    }
  }else{
    renderUsuarios();
  }
  showToast(id?'Usuário atualizado!':'Usuário criado!');
}

async function deleteUser(id){
  if(!isAdmin())return;
  if(Number(id)===Number(currentUser?.id)){alert('Você não pode excluir o próprio usuário.');return;}
  if(!confirm('Excluir este usuário do Supabase Auth e do sistema?'))return;
  try{
    await invokeAdminUsers('delete', { userId:Number(id) });
    await loadAll();
  }catch(error){
    alert(error.message||'Não foi possível excluir o usuário.');
    return;
  }
  renderUsuarios();
  showToast('Usuário removido.');
}

