// ══════════════════════════════════
// INIT
// ══════════════════════════════════
let sessionGuardRunning=false;

async function forceLoggedOutState(message='Sua sessao nao e mais valida. Entre novamente.'){
  currentUser=null;
  if(typeof profileImageDraft!=='undefined')profileImageDraft='';
  if(typeof profileImageRemoved!=='undefined')profileImageRemoved=false;
  if(typeof pendingFirst!=='undefined')pendingFirst=null;
  await sb.auth.signOut();
  document.getElementById('app').style.display='none';
  document.getElementById('loginScreen').style.display='flex';
  const err=document.getElementById('loginErr');
  if(err){
    err.textContent=message;
    err.style.display='block';
  }
  if(typeof resetFirstLogin==='function')resetFirstLogin();
}

async function guardCurrentSession(options={}){
  if(sessionGuardRunning)return false;
  sessionGuardRunning=true;
  try{
    const sessionUser=await fetchCurrentSessionUser();
    if(!sessionUser){
      if(options.silent) return false;
      await forceLoggedOutState('Seu acesso foi removido ou a sessao expirou. Entre novamente.');
      return false;
    }
    currentUser=sessionUser;
    return true;
  }catch(error){
    console.error('Falha ao validar sessao atual', error);
    if(!options.silent){
      await forceLoggedOutState('Nao foi possivel validar sua sessao atual. Entre novamente.');
    }
    return false;
  }finally{
    sessionGuardRunning=false;
  }
}

async function init(){
  setMsg('Conectando ao Supabase...');
  try{
    const hasActiveSession = await guardCurrentSession({ silent:true });
    if(hasActiveSession && currentUser){
      await loadAll();
      currentUser = usuarios.find(user=>user.id===currentUser.id) || currentUser;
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
    }else{
      document.getElementById('loginScreen').style.display='flex';
    }
  }catch(error){
    console.error('Falha ao inicializar o app', error);
    document.getElementById('loginScreen').style.display='flex';
    const err=document.getElementById('loginErr');
    if(err){
      err.textContent='Não foi possível conectar ao Supabase. Revise as migrations e o usuário admin.';
      err.style.display='block';
    }
  }finally{
    document.getElementById('loadingScreen').classList.add('hide');
    setTimeout(()=>{document.getElementById('loadingScreen').style.display='none';},400);
  }
}
function setMsg(m){document.getElementById('loadingMsg').textContent=m;}
async function loadAll(){ await loadAppData(); }

window.addEventListener('focus',()=>{
  if(document.getElementById('app').style.display==='none')return;
  guardCurrentSession();
});

document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState!=='visible')return;
  if(document.getElementById('app').style.display==='none')return;
  guardCurrentSession();
});

init();

