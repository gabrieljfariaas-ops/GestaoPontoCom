// NOTIFICAÇÕES
// ══════════════════════════════════
let notificacoes=[];
function getVisibleNotificacoes(){
  if(!currentUser)return notificacoes.filter(n=>!n.target_user_id);
  return notificacoes.filter(n=>!n.target_user_id||n.target_user_id===currentUser.id);
}
function addNotif(msg,unread=true,targetUserIds=null){
  const agora=new Date();
  const hora=`${agora.getHours().toString().padStart(2,'0')}:${agora.getMinutes().toString().padStart(2,'0')}`;
  const targets=Array.isArray(targetUserIds)?[...new Set(targetUserIds.filter(Boolean))]:targetUserIds?[targetUserIds]:[null];
  targets.forEach(targetUserId=>{
    notificacoes.unshift({msg,hora,unread,target_user_id:targetUserId||null});
  });
  renderNotif();
}
function renderNotif(){
  const visible=getVisibleNotificacoes();
  const unread=visible.filter(n=>n.unread).length;
  const dot=document.getElementById('bellDot');
  if(dot)dot.style.display=unread>0?'block':'none';
  const lista=document.getElementById('notifList');
  if(!lista)return;
  lista.innerHTML=visible.length?visible.map(n=>`
    <div style="display:flex;gap:10px;align-items:flex-start;padding:9px 14px;border-bottom:1px solid var(--border)">
      <div style="width:7px;height:7px;border-radius:50%;margin-top:5px;flex-shrink:0;background:${n.unread?'var(--accent)':'var(--border2)'}"></div>
      <div style="flex:1"><div style="font-size:12px;color:${n.unread?'var(--text)':'var(--muted)'}">${n.msg}</div>
      <div style="font-size:10px;color:var(--muted);margin-top:2px">${n.hora}</div></div>
    </div>`).join(''):'<div style="padding:16px;text-align:center;font-size:12px;color:var(--muted)">Nenhuma notificação.</div>';
}
function toggleNotifPanel(){
  const p=document.getElementById('notifPanel');
  if(!p)return;
  p.style.display=p.style.display==='none'?'block':'none';
}
function markAllRead(){
  if(!currentUser){notificacoes=notificacoes.map(n=>({...n,unread:false}));renderNotif();return;}
  notificacoes=notificacoes.map(n=>(!n.target_user_id||n.target_user_id===currentUser.id)?({...n,unread:false}):n);
  renderNotif();
}
document.addEventListener('click',e=>{
  const panel=document.getElementById('notifPanel');
  if(panel&&panel.style.display==='block'&&!panel.contains(e.target)&&!e.target.closest('[onclick="toggleNotifPanel()"]'))panel.style.display='none';
});

