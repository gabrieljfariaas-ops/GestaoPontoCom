// ══════════════════════════════════
// AUTH
// ══════════════════════════════════
let profileImageDraft='';
let profileImageRemoved=false;

function getUserInitials(user){
  return(user?.nome||'?').split(' ').map(word=>word[0]).slice(0,2).join('').toUpperCase();
}

function applyUserAvatar(element,user,fallbackColor){
  if(!element)return;
  const imageUrl=user?.foto_url||'';
  element.textContent=imageUrl?'':getUserInitials(user);
  element.style.background=user?.cor||fallbackColor||'rgba(255,255,255,.2)';
  element.style.backgroundImage=imageUrl?`url(${imageUrl})`:'none';
  element.classList.toggle('has-image',Boolean(imageUrl));
}

function refreshCurrentUserUI(){
  if(!currentUser)return;
  const sbName=document.getElementById('sbName');
  const sbRole=document.getElementById('sbRole');
  const nm2=document.getElementById('sbName2');
  if(sbName)sbName.textContent=currentUser.nome;
  if(sbRole)sbRole.textContent=currentUser.perfil;
  if(nm2)nm2.textContent=currentUser.nome;
  applyUserAvatar(document.getElementById('sbAv'),currentUser,'rgba(255,255,255,.2)');
  applyUserAvatar(document.getElementById('sbAv2'),currentUser,'rgba(255,255,255,.3)');
}

function renderProfileAvatarPreview(){
  const preview=document.getElementById('profileAvatarPreview');
  if(!preview||!currentUser)return;
  const imageUrl=profileImageRemoved?'':(profileImageDraft||currentUser.foto_url||'');
  preview.textContent=imageUrl?'':getUserInitials(currentUser);
  preview.style.backgroundImage=imageUrl?`url(${imageUrl})`:'none';
  preview.classList.toggle('has-image',Boolean(imageUrl));
}

function previewProfileImage(){
  const input=document.getElementById('profileImage');
  const file=input?.files?.[0];
  if(!file){renderProfileAvatarPreview();return;}
  if(!file.type.startsWith('image/')){showToast('Selecione uma imagem válida.');input.value='';return;}
  profileImageRemoved=false;
  const reader=new FileReader();
  reader.onload=event=>{
    profileImageDraft=String(event.target?.result||'');
    renderProfileAvatarPreview();
  };
  reader.readAsDataURL(file);
}

function removeProfileImage(){
  profileImageDraft='';
  profileImageRemoved=true;
  const input=document.getElementById('profileImage');
  if(input)input.value='';
  renderProfileAvatarPreview();
}

function openProfileModal(){
  if(!currentUser)return;
  profileImageDraft=currentUser.foto_url||'';
  profileImageRemoved=false;
  document.getElementById('profileUserId').value=currentUser.id;
  document.getElementById('profileNome').value=currentUser.nome||'';
  document.getElementById('profileUsuario').value=currentUser.email||currentUser.usuario||'';
  document.getElementById('profileUsuario').readOnly=true;
  document.getElementById('profileSenha').value='';
  document.getElementById('profileSenhaConfirm').value='';
  const input=document.getElementById('profileImage');
  if(input)input.value='';
  renderProfileAvatarPreview();
  document.getElementById('profileModal').style.display='flex';
}

async function saveProfile(){
  if(!currentUser)return;
  const nome=document.getElementById('profileNome').value.trim();
  const senha=document.getElementById('profileSenha').value;
  const senhaConfirm=document.getElementById('profileSenhaConfirm').value;
  if(!nome){alert('Nome é obrigatório.');return;}
  if(senha||senhaConfirm){
    if(senha.length<6){alert('A nova senha deve ter pelo menos 6 caracteres.');return;}
    if(senha!==senhaConfirm){alert('As senhas não conferem.');return;}
  }
  const payload={
    nome,
    foto_url:profileImageRemoved?null:(profileImageDraft||currentUser.foto_url||null)
  };
  if(senha){
    const { error: passwordError } = await sb.auth.updateUser({ password: senha });
    if(passwordError){alert(passwordError.message);return;}
  }
  const { error } = await sb.from('usuarios').update(payload).eq('id',currentUser.id);
  if(error){alert(error.message);return;}
  Object.assign(currentUser,payload);
  const index=usuarios.findIndex(user=>user.id===currentUser.id);
  if(index>=0)usuarios[index]={...usuarios[index],...payload};
  refreshCurrentUserUI();
  if(typeof renderUsuarios==='function')renderUsuarios();
  if(typeof renderDashboard==='function'&&document.getElementById('page-dashboard')?.classList.contains('active'))renderDashboard();
  closeModal('profileModal');
  showToast('Perfil atualizado!');
}

function applySidebarState(){
  const app=document.getElementById('app');
  if(!app)return;
  const shouldCollapse=window.innerWidth>760&&sidebarCollapsed;
  app.classList.toggle('sidebar-collapsed',shouldCollapse);
  const toggle=document.getElementById('sidebarToggle');
  if(toggle){
    const label=shouldCollapse?'Expandir menu':'Recolher menu';
    toggle.setAttribute('title',label);
    toggle.setAttribute('aria-label',label);
  }
}
function toggleSidebar(){
  if(window.innerWidth<=760)return;
  sidebarCollapsed=!sidebarCollapsed;
  localStorage.setItem('gestaopro-sidebar-collapsed',sidebarCollapsed?'1':'0');
  applySidebarState();
}
function loadSidebarState(){
  sidebarCollapsed=localStorage.getItem('gestaopro-sidebar-collapsed')==='1';
  applySidebarState();
}
function resetFirstLogin(){pendingFirst=null;document.getElementById('firstBadge').style.display='none';document.getElementById('newPassArea').style.display='none';document.getElementById('loginBtn').textContent='Entrar';document.getElementById('loginErr').style.display='none';}
async function doLogin(){
  const u=document.getElementById('loginUser').value.trim().toLowerCase();
  const p=document.getElementById('loginPass').value;
  if(!u||!p){showErr('Informe e-mail e senha.');return;}
  const { error: loginError } = await sb.auth.signInWithPassword({ email:u, password:p });
  if(loginError){showErr('E-mail ou senha incorretos.');return;}

  try{
    await loadAll();
    const found = await fetchCurrentSessionUser();
    if(!found){
      showErr('Seu usuário autenticado não está vinculado à tabela usuarios.');
      await sb.auth.signOut();
      return;
    }
    currentUser=usuarios.find(user=>user.id===found.id)||found;
    syncCurrentUserCache(currentUser);
  }catch(error){
    console.error('Falha ao carregar dados após login', error);
    showErr(error.message||'Não foi possível carregar os dados do sistema.');
    await sb.auth.signOut();
    return;
  }

  if(currentUser.first_login&&!pendingFirst){
    pendingFirst=currentUser;
    document.getElementById('firstBadge').style.display='block';
    document.getElementById('newPassArea').style.display='block';
    document.getElementById('loginBtn').textContent='Definir senha e entrar';
    showErr('Primeiro acesso detectado. Defina a nova senha para continuar.');
    return;
  }

  if(pendingFirst){
    const np=document.getElementById('newPass').value;
    const cp=document.getElementById('confPass').value;
    if(np){
      if(np.length<6){showErr('Mínimo 6 caracteres.');return;}
      if(np!==cp){showErr('Senhas não conferem.');return;}
      const { error: passwordError } = await sb.auth.updateUser({ password: np });
      if(passwordError){showErr(passwordError.message);return;}
      await sb.from('usuarios').update({first_login:false}).eq('id',currentUser.id);
      currentUser.first_login=false;
      syncCurrentUserCache(currentUser);
      pendingFirst=null;
    }
  }
  await sb.from('access_log').insert({
    user_id:currentUser.id,
    especialista_id:currentUser.especialista_id||null,
    nome_usuario:currentUser.nome,
    perfil:currentUser.perfil,
    acessado_em:new Date().toISOString()
  });
  document.getElementById('loginScreen').style.display='none';
  document.getElementById('app').style.display='block';
  const targetPage=refreshNavigationForCurrentUser('dashboard');
  if(!targetPage){
    await forceLoggedOutState('Seu usuário não possui nenhuma página liberada. Entre em contato com um administrador.');
    return;
  }
  loadSidebarState();
  refreshCurrentUserUI();
  renderNotif();
}
function showErr(m){const el=document.getElementById('loginErr');el.textContent=m;el.style.display='block';}
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&document.getElementById('loginScreen').style.display!=='none')doLogin();});
async function doLogout(){
  await sb.auth.signOut();
  currentUser=null;
  profileImageDraft='';
  profileImageRemoved=false;
  document.getElementById('app').style.display='none';
  document.getElementById('loginScreen').style.display='flex';
  document.getElementById('loginUser').value='';
  document.getElementById('loginPass').value='';
  resetFirstLogin();
}

