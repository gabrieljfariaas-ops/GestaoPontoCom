// ══════════════════════════════════
// LOG
// ══════════════════════════════════
let logPeriod='hoje';

function setLogPeriod(period,el){
  logPeriod=period;
  document.querySelectorAll('#page-log .filter-chip').forEach(chip=>chip.classList.remove('active'));
  el.classList.add('active');
  const picker=document.getElementById('logCustomPicker');
  if(picker)picker.style.display=period==='custom'?'flex':'none';
  if(period!=='custom')renderLog();
}

function getLogRange(){
  const now=getAppTodayDate();
  if(logPeriod==='hoje'){const d=todayStr();return[d,d];}
  if(logPeriod==='semana'){
    const start=new Date(now);
    start.setDate(start.getDate()-start.getDay());
    const end=new Date(start);
    end.setDate(end.getDate()+6);
    return[toLocalDateInputValue(start),toLocalDateInputValue(end)];
  }
  if(logPeriod==='mes'){
    const from=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-01`;
    const end=new Date(now.getFullYear(),now.getMonth()+1,0);
    return[from,toLocalDateInputValue(end)];
  }
  if(logPeriod==='custom')return[document.getElementById('logFrom')?.value||'2020-01-01',document.getElementById('logTo')?.value||'2030-12-31'];
  return['2020-01-01','2030-12-31'];
}

function getLogDisplayDate(value){
  if(!value)return 'Sem data';
  const date=new Date(value);
  if(Number.isNaN(date.getTime()))return 'Sem data';
  return formatDateInAppTimezone(date,{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'});
}

function getLogDateKey(value){
  if(!value)return '';
  const date=new Date(value);
  if(Number.isNaN(date.getTime()))return '';
  return date.toISOString().split('T')[0];
}

function getLogTime(value){
  if(!value)return 'Sem horário';
  const date=new Date(value);
  if(Number.isNaN(date.getTime()))return 'Sem horário';
  return`${date.getHours().toString().padStart(2,'0')}:${date.getMinutes().toString().padStart(2,'0')}`;
}

function buildLogUserOptions(selectedValue=''){
  const current=String(selectedValue||'');
  return'<option value="">Todos os usuários</option>'+usuarios.map(user=>`<option value="${user.id}" ${String(user.id)===current?'selected':''}>${user.nome}</option>`).join('');
}

function buildLogEspecialistaOptions(selectedValue=''){
  const current=String(selectedValue||'');
  return'<option value="">Todos os especialistas</option>'+especialistas.map(item=>`<option value="${item.id}" ${String(item.id)===current?'selected':''}>${item.nome}</option>`).join('');
}

function ensureLogFilters(){
  const userFilter=document.getElementById('logUserFilter');
  const especialistaFilter=document.getElementById('logEspecialistaFilter');
  if(userFilter&&!userFilter.innerHTML)userFilter.innerHTML=buildLogUserOptions();
  if(especialistaFilter&&!especialistaFilter.innerHTML)especialistaFilter.innerHTML=buildLogEspecialistaOptions();
}

function buildLogHtmlFromGroups(groups=[]){
  return groups.map(group=>`<div class="log-date-group">
      <div class="log-date-head">
        <div class="log-date-title">${group.data?getLogDisplayDate(group.data):'Sem data registrada'}</div>
        <div class="log-date-meta">${Number(group.total_dia||0)} acesso(s) no dia</div>
      </div>
      ${(group.usuarios||[]).map(user=>`<div class="log-user-card">
        <div class="log-user-head">
          <div>
            <div class="log-user-name">${user.nome_usuario||'Usuário não identificado'}</div>
            <div class="log-user-sub">${user.perfil||'—'} · ${user.especialista_id?`Especialista: ${user.especialista_nome||'—'}`:'Sem especialista vinculado'}</div>
          </div>
          <span class="badge badge-blue">${Number(user.acessos_count||0)} acesso(s)</span>
        </div>
        <div class="log-access-list">
          ${(user.acessos||[]).map(access=>`<span class="log-access-pill">🕓 ${access.hora||getLogTime(access.acessado_em)}</span>`).join('')}
        </div>
      </div>`).join('')}
    </div>`).join('');
}

function isMissingLogResumoFunction(error){
  const raw=`${error?.message||error?.details||error?.hint||''}`.toLowerCase();
  return raw.includes('fn_log_acessos_resumo')&&(raw.includes('does not exist')||raw.includes('could not find the function'));
}

async function fetchLegacyLogRows(userId,especialistaId,from,to){
  let query=sb
    .from('access_log')
    .select('id,user_id,especialista_id,nome_usuario,perfil,acessado_em');

  if(userId)query=query.eq('user_id',userId);
  if(especialistaId)query=query.eq('especialista_id',especialistaId);
  if(from)query=query.gte('acessado_em',`${from}T00:00:00`);
  if(to)query=query.lte('acessado_em',`${to}T23:59:59.999`);

  const { data, error } = await query.order('acessado_em',{ascending:false});
  if(error)throw error;

  const logs=(data||[])
    .map(item=>{
      const usuario=item.user_id?usuarios.find(user=>user.id===item.user_id):usuarios.find(user=>user.nome===item.nome_usuario);
      const espId=item.especialista_id||usuario?.especialista_id||null;
      const especialista=espId?getEsp(espId):null;
      return{
        ...item,
        user_id:usuario?.id||item.user_id||null,
        nome_usuario:usuario?.nome||item.nome_usuario||'Usuário não identificado',
        perfil:usuario?.perfil||item.perfil||'—',
        especialista_id:espId,
        especialista_nome:especialista?.nome||'—',
        acessado_em:item.acessado_em||null
      };
    })
    .sort((a,b)=>(b.acessado_em||'').localeCompare(a.acessado_em||''));

  const byDate={};
  logs.forEach(item=>{
    const key=getLogDateKey(item.acessado_em)||'sem-data';
    if(!byDate[key])byDate[key]=[];
    byDate[key].push(item);
  });

  return{
    total:logs.length,
    datas:Object.keys(byDate).sort((a,b)=>b.localeCompare(a)).map(dateKey=>{
      const items=byDate[dateKey];
      const byUser={};
      items.forEach(item=>{
        const userKey=String(item.user_id||item.nome_usuario);
        if(!byUser[userKey])byUser[userKey]=[];
        byUser[userKey].push(item);
      });
      return{
        data:dateKey==='sem-data'?null:dateKey,
        total_dia:items.length,
        usuarios:Object.keys(byUser).map(userKey=>{
          const accesses=byUser[userKey];
          const user=accesses[0];
          return{
            user_id:user.user_id,
            nome_usuario:user.nome_usuario,
            perfil:user.perfil,
            especialista_id:user.especialista_id,
            especialista_nome:user.especialista_nome,
            acessos_count:accesses.length,
            acessos:accesses.map(access=>({
              id:access.id,
              acessado_em:access.acessado_em,
              hora:getLogTime(access.acessado_em)
            }))
          };
        })
      };
    })
  };
}

async function renderLog(){
  ensureLogFilters();
  const userId=parseInt(document.getElementById('logUserFilter')?.value)||null;
  const especialistaId=parseInt(document.getElementById('logEspecialistaFilter')?.value)||null;
  const[from,to]=getLogRange();
  const host=document.getElementById('logList');
  const summary=document.getElementById('logSummary');
  let payload=null;
  try{
    const { data, error } = await sb.rpc('fn_log_acessos_resumo', {
      p_de:from,
      p_ate:to,
      p_user_id:userId,
      p_especialista_id:especialistaId
    });
    if(error)throw error;
    payload=data||{total:0,datas:[]};
  }catch(error){
    if(!isMissingLogResumoFunction(error))console.error('Falha ao carregar resumo do log de acessos', error);
    try{
      payload=await fetchLegacyLogRows(userId,especialistaId,from,to);
    }catch(legacyError){
      console.error('Falha ao carregar log de acessos', legacyError);
      if(summary)summary.textContent='0 acesso(s) encontrado(s)';
      if(host)host.innerHTML='<div class="log-empty">Não foi possível carregar o log de acessos.</div>';
      return;
    }
  }

  if(summary)summary.textContent=`${Number(payload?.total||0)} acesso(s) encontrado(s)`;
  if(!host)return;
  if(!Number(payload?.total||0)){
    host.innerHTML='<div class="log-empty">Nenhum acesso encontrado com os filtros selecionados.</div>';
    return;
  }
  host.innerHTML=buildLogHtmlFromGroups(payload.datas||[]);
}

