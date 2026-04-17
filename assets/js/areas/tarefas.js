// ══════════════════════════════════
// TAREFAS
// ══════════════════════════════════
const STATUS_LABEL={pendente:'Pendente',em_andamento:'Em andamento',pendente_cliente:'Pend. cliente',pendente_responsavel:'Pend. responsável',concluida:'Concluída'};
const STATUS_BADGE={pendente:'badge-yellow',em_andamento:'badge-blue',pendente_cliente:'badge-purple',pendente_responsavel:'badge-gray',concluida:'badge-green'};
const PRIO_LABEL={alta:'Alta',media:'Média',baixa:'Baixa'};
const PRIO_CLASS={alta:'prio-alta',media:'prio-media',baixa:'prio-baixa'};
const TF_WEEKDAYS=[
  {value:1,label:'SEG',name:'Segunda-feira'},
  {value:2,label:'TER',name:'Terça-feira'},
  {value:3,label:'QUA',name:'Quarta-feira'},
  {value:4,label:'QUI',name:'Quinta-feira'},
  {value:5,label:'SEX',name:'Sexta-feira'},
  {value:6,label:'SAB',name:'Sábado'},
  {value:0,label:'DOM',name:'Domingo'}
];

let tfActiveResp=null;
let tfHistoryOpen={};
let tfReportGeneratedAt=null;
let comentariosData={};
let viewerImagens=[];
let viewerIdx=0;
let commentDraftFiles=[];
let mentionState={start:-1,end:-1};
let taskModalHistoryOpen=false;
let tfViewMode='kanban';
let tfDraggingTaskId=null;

const TF_KANBAN_COLUMNS=[
  {key:'pendente',label:'Pendente',empty:'Nada pendente.'},
  {key:'em_andamento',label:'Em andamento',empty:'Nenhuma tarefa em andamento.'},
  {key:'pendente_cliente',label:'Pend. cliente',empty:'Nenhuma dependência de cliente.'},
  {key:'pendente_responsavel',label:'Pend. responsável',empty:'Nenhuma dependência interna.'},
  {key:'concluida',label:'Concluídas',empty:'Nada concluído no período.'}
];

function canCurrentUserViewAllTasks(){
  return currentUser?.perfil==='admin'||currentUser?.perfil==='gestor';
}

function getCurrentUserTaskEspecialistaId(){
  return Number(currentUser?.especialista_id)||null;
}

function canCurrentUserAccessTask(task){
  if(!task)return false;
  if(canCurrentUserViewAllTasks())return true;
  const especialistaId=getCurrentUserTaskEspecialistaId();
  if(!especialistaId)return false;
  return Number(task.responsavel_id)===especialistaId;
}

function getVisibleTarefas(){
  return tarefas.filter(task=>canCurrentUserAccessTask(task));
}

function findVisibleTaskById(taskId){
  return getVisibleTarefas().find(task=>Number(task.id)===Number(taskId))||null;
}

function getTaskSidebarEspecialistas(){
  if(canCurrentUserViewAllTasks())return especialistas;
  const especialistaId=getCurrentUserTaskEspecialistaId();
  return especialistaId?especialistas.filter(item=>Number(item.id)===especialistaId):[];
}

function escapeTaskHtml(value=''){
  return String(value)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#39;');
}

function formatTaskDateLabel(dateStr){
  if(!dateStr)return'—';
  const date=new Date(dateStr+'T12:00:00');
  const weekday=formatDateInAppTimezone(date,{weekday:'long'});
  return`${fmtD(dateStr)} [${weekday.charAt(0).toUpperCase()+weekday.slice(1)}]`;
}

function formatDateTimeLabel(value){
  return formatDateTimeInAppTimezone(value);
}

function getClientCompanyNames(clienteId){
  const cliente=getCl(clienteId);
  return(cliente.empresas||[]).map(emp=>typeof emp==='object'?emp.nome:emp).filter(Boolean);
}

function getTaskCompanyNames(task){
  if(Array.isArray(task?.empresa_nomes))return[...new Set(task.empresa_nomes.filter(Boolean))];
  if(task?.empresa)return[task.empresa].filter(Boolean);
  return getClientCompanyNames(task?.cliente_id);
}

function getTaskComments(task){
  if(Array.isArray(comentariosData[task?.id]))return comentariosData[task.id];
  return Array.isArray(task?.comentarios)?task.comentarios:[];
}

function getTaskCommentsCount(task){
  return getTaskComments(task).length;
}

function normalizeTaskCommentColor(color){
  return /^#[0-9a-f]{6}$/i.test(String(color||''))?color:'#2563eb';
}

function isMissingTaskEmpresasTableError(error){
  return isMissingSupabaseRelationError(error,'tarefa_empresas');
}

async function replaceTarefaEmpresasRows(taskId, companyNames=[]){
  const tarefaId=Number(taskId);
  const names=[...new Set((companyNames||[]).filter(Boolean))];
  try{
    const { error: deleteError } = await sb.from('tarefa_empresas').delete().eq('tarefa_id', tarefaId);
    if(deleteError){
      if(isMissingTaskEmpresasTableError(deleteError))return false;
      throw deleteError;
    }
    if(!names.length)return true;
    const rows=names.map((empresaNome,index)=>({ tarefa_id:tarefaId, empresa_nome:empresaNome, ordem:index }));
    const { error: insertError } = await sb.from('tarefa_empresas').insert(rows);
    if(insertError){
      if(isMissingTaskEmpresasTableError(insertError))return false;
      throw insertError;
    }
    return true;
  }catch(error){
    if(isMissingTaskEmpresasTableError(error))return false;
    throw error;
  }
}

async function insertTarefaEmpresasRows(taskIds=[], companyNames=[]){
  const names=[...new Set((companyNames||[]).filter(Boolean))];
  const ids=(taskIds||[]).map(id=>Number(id)).filter(Boolean);
  if(!ids.length||!names.length)return true;
  const rows=ids.flatMap(tarefaId=>names.map((empresaNome,index)=>({ tarefa_id:tarefaId, empresa_nome:empresaNome, ordem:index })));
  try{
    const { error } = await sb.from('tarefa_empresas').insert(rows);
    if(error){
      if(isMissingTaskEmpresasTableError(error))return false;
      throw error;
    }
    return true;
  }catch(error){
    if(isMissingTaskEmpresasTableError(error))return false;
    throw error;
  }
}

function getTaskExecutionDays(task){
  if(!task?.data_conclusao)return null;
  const start=task?.criado_em?.substring(0,10)||task?.previsao_conclusao||task?.data_conclusao;
  if(!start)return null;
  const diff=Math.round((new Date(task.data_conclusao+'T12:00:00')-new Date(start+'T12:00:00'))/864e5);
  return Math.max(diff+1,1);
}

function getMentionCandidates(){
  const all=[...especialistas.map(e=>e.nome),...usuarios.map(u=>u.nome)].filter(Boolean);
  return[...new Set(all)];
}

function escapeRegExp(value=''){
  return String(value).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
}

function getUserByMentionName(name=''){
  const normalized=name.trim().toLowerCase();
  if(!normalized)return null;
  const directUser=usuarios.find(user=>user.nome?.trim().toLowerCase()===normalized);
  if(directUser)return directUser;
  const especialista=especialistas.find(item=>item.nome?.trim().toLowerCase()===normalized);
  if(!especialista)return null;
  return usuarios.find(user=>user.especialista_id===especialista.id)||null;
}

function extractMentionNames(text=''){
  return getMentionCandidates().filter(name=>new RegExp(`(^|\\s)@${escapeRegExp(name)}(?=\\s|$|[.,;:!?])`,'i').test(text));
}

function getTaskNotificationUserIdsByEspecialista(especialistaId){
  if(!especialistaId)return[];
  return usuarios.filter(user=>user.especialista_id===especialistaId).map(user=>user.id);
}

function renderMentionedText(text=''){
  return escapeTaskHtml(text).replace(/@([\wÀ-ÿ]+(?:\s+[\wÀ-ÿ]+)*)/g,'<span class="comment-mention">@$1</span>').replace(/\n/g,'<br>');
}

function getFilteredTarefasList(opts={}){
  const byStatus=document.getElementById('tfStatus')?.value||'';
  const byPrio=document.getElementById('tfPrio')?.value||'';
  const[tfFrom,tfTo]=getTfRange();
  const respId=opts.responsavelId!==undefined?opts.responsavelId:tfActiveResp;
  return getVisibleTarefas().filter(task=>{
    if(respId&&task.responsavel_id!==respId)return false;
    if(byStatus&&task.status!==byStatus)return false;
    if(byPrio&&task.prioridade!==byPrio)return false;
    const dt=taskDueDate(task);
    if(dt&&tfFrom&&dt<tfFrom)return false;
    if(dt&&tfTo&&dt>tfTo)return false;
    return true;
  });
}

function clearTfFilters(){
  ['tfStatus','tfPrio'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  renderTarefas();
}

function setTfViewMode(mode){
  tfViewMode=mode==='agenda'?'agenda':'kanban';
  document.getElementById('tfViewAgendaBtn')?.classList.toggle('active',tfViewMode==='agenda');
  document.getElementById('tfViewKanbanBtn')?.classList.toggle('active',tfViewMode==='kanban');
  const subtitle=document.getElementById('tarefasPageSubtitle');
  if(subtitle)subtitle.textContent=tfViewMode==='kanban'?'Board operacional por status e responsável':'Agenda operacional por prazo e responsável';
  renderTarefas();
}

function syncTaskViewLayout(){
  const main=document.getElementById('tarefasMainView');
  const sidebar=document.getElementById('tfRespSidebar');
  const container=document.getElementById('tarefasContainer');
  if(main){
    main.style.display='grid';
    main.style.gridTemplateColumns=tfViewMode==='kanban'?'1fr':'220px 1fr';
    main.style.gap='16px';
    main.style.alignItems='start';
  }
  if(sidebar){
    sidebar.classList.toggle('is-kanban',tfViewMode==='kanban');
  }
  if(container){
    container.classList.toggle('is-kanban',tfViewMode==='kanban');
  }
}

function renderTaskSidebar(){
  const sidebar=document.getElementById('tfRespSidebar');
  if(!sidebar)return;
  if(tfViewMode==='kanban'){
    const allTasks=getVisibleTarefas();
    const allOpen=allTasks.filter(task=>task.status!=='concluida').length;
    const allChip=canCurrentUserViewAllTasks()?`<button class="tf-resp-chip ${tfActiveResp===null?'active':''}" onclick="setTfResp(${null})">
      <span class="tf-resp-chip-title">Todos</span>
      <span class="tf-resp-chip-meta">${allTasks.length} tarefas · ${allOpen} em aberto</span>
    </button>`:'';
    const rows=getTaskSidebarEspecialistas().map(e=>{
      const mine=getVisibleTarefas().filter(task=>task.responsavel_id===e.id);
      const abertasResp=mine.filter(task=>task.status!=='concluida').length;
      return`<button class="tf-resp-chip ${tfActiveResp===e.id?'active':''}" onclick="setTfResp(${e.id})">
        <span class="tf-resp-chip-avatar">${av(e,30)}</span>
        <span class="tf-resp-chip-copy">
          <span class="tf-resp-chip-title">${e.nome}</span>
          <span class="tf-resp-chip-meta">${mine.length} tarefas · ${abertasResp} em aberto</span>
        </span>
      </button>`;
    }).join('');
    sidebar.innerHTML=`<div class="tf-resp-strip-wrap"><div class="tf-resp-strip-head">Responsáveis</div><div class="tf-resp-strip">${allChip}${rows}</div></div>`;
    return;
  }
  const rows=getTaskSidebarEspecialistas().map(e=>{
    const mine=getVisibleTarefas().filter(task=>task.responsavel_id===e.id);
    const abertasResp=mine.filter(task=>task.status!=='concluida').length;
    return`<div class="tf-resp-item ${tfActiveResp===e.id?'active':''}" onclick="setTfResp(${e.id})">
      ${av(e,26)}
      <div style="flex:1;min-width:0">
        <div style="font-size:12px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${e.nome}</div>
        <div style="font-size:11px;color:var(--muted)">${mine.length} tarefas</div>
      </div>
      ${abertasResp>0?`<span style="background:var(--blue-bg);color:var(--accent);font-size:10px;font-weight:700;padding:1px 6px;border-radius:10px">${abertasResp}</span>`:''}
    </div>`;
  }).join('');
  sidebar.innerHTML=`<div class="tf-resp-header">Responsáveis</div>${rows}`;
}

function renderAgendaTasksView(abertas,concluidas){
  const byDay={};
  abertas.forEach(task=>{
    const key=taskDueDate(task)||'Sem data';
    if(!byDay[key])byDay[key]=[];
    byDay[key].push(task);
  });

  const days=Object.keys(byDay).sort();
  let html='';
  days.forEach(day=>{
    const label=day==='Sem data'?'Sem data':formatTaskDateLabel(day);
    const tasks=byDay[day];
    html+=`<div class="tf-day-sep"><span>${label}</span><span class="tf-day-count">${tasks.length}</span></div>`;
    html+=tasks.map(task=>taskCardHtml(task)).join('');
  });

  if(concluidas.length){
    html+=`<div class="concluidas-toggle" onclick="toggleDone()">
      <span>✅ Concluídas (${concluidas.length})</span>
      <span id="doneIcon" style="margin-left:auto">▼</span>
    </div>
    <div id="doneTasks" style="display:none">${concluidas.map(task=>taskCardHtml(task)).join('')}</div>`;
  }

  return html;
}

function renderKanbanTasksView(list){
  const abertas=list.filter(task=>task.status!=='concluida');
  const atrasadas=abertas.filter(task=>taskDueDate(task)&&taskDueDate(task)<todayStr()).length;
  const previstasHoje=abertas.filter(task=>taskDueDate(task)===todayStr()).length;
  const semPrazo=abertas.filter(task=>!taskDueDate(task)).length;
  const summary=`<div class="tf-kanban-summary">
      <div class="tf-kanban-stat tf-kanban-stat-primary"><strong>${list.length}</strong><span>Total filtrado</span><small>${abertas.length} em aberto</small></div>
      <div class="tf-kanban-stat"><strong>${atrasadas}</strong><span>Atrasadas</span><small>Precisam de ação imediata</small></div>
      <div class="tf-kanban-stat"><strong>${previstasHoje}</strong><span>Para hoje</span><small>Vencimento no dia atual</small></div>
      <div class="tf-kanban-stat"><strong>${semPrazo}</strong><span>Sem prazo</span><small>Demandas sem data definida</small></div>
    </div>`;
  const board=`<div class="tf-kanban-board">${TF_KANBAN_COLUMNS.map(column=>{
      const tasks=list.filter(task=>task.status===column.key).sort((a,b)=>(taskDueDate(a)||'9999-99-99').localeCompare(taskDueDate(b)||'9999-99-99'));
      return`<section class="tf-kanban-column ${column.key==='concluida'?'is-done':''} is-${column.key}">
        <div class="tf-kanban-column-head">
          <div>
            <div class="tf-kanban-column-title">${column.label}</div>
            <div class="tf-kanban-column-sub">${tasks.length} tarefa(s)</div>
          </div>
          <span class="tf-kanban-column-count">${tasks.length}</span>
        </div>
        <div class="tf-kanban-column-body" data-status="${column.key}" ondragover="handleKanbanDragOver(event)" ondragenter="handleKanbanDragEnter(event)" ondragleave="handleKanbanDragLeave(event)" ondrop="handleKanbanDrop(event,'${column.key}')">
          ${tasks.length?tasks.map(task=>kanbanTaskCardHtml(task)).join(''):`<div class="tf-kanban-empty">${column.empty}</div>`}
        </div>
      </section>`;
    }).join('')}</div>`;
  return summary+board;
}

function renderTarefas(){
  if(!canCurrentUserViewAllTasks())tfActiveResp=getCurrentUserTaskEspecialistaId();
  syncTaskViewLayout();
  const list=getFilteredTarefasList();
  const abertas=list.filter(task=>task.status!=='concluida');
  const concluidas=list.filter(task=>task.status==='concluida');
  renderTaskSidebar();
  const html=tfViewMode==='kanban'?renderKanbanTasksView(list):renderAgendaTasksView(abertas,concluidas);
  document.getElementById('tarefasContainer').innerHTML=html||`<div style="text-align:center;padding:32px;color:var(--muted);background:white;border:1px solid var(--border);border-radius:14px">${tfActiveResp?'Nenhuma tarefa para este responsável.':'Nenhuma tarefa encontrada.'}</div>`;
}

function setTfResp(id){
  if(!canCurrentUserViewAllTasks()){
    tfActiveResp=getCurrentUserTaskEspecialistaId();
    renderTarefas();
    return;
  }
  tfActiveResp=tfActiveResp===id?null:id;
  renderTarefas();
}

function renderTaskHistoryHtml(task){
  const historico=Array.isArray(task?.historico)?task.historico:[];
  if(!historico.length)return'';
  return historico.map(item=>`<div class="task-history-item"><strong>${escapeTaskHtml(item.autor)}</strong> [${escapeTaskHtml(item.dataHora?formatDateTimeLabel(item.dataHora):'—')}] alterou a data prevista de conclusão da data ${escapeTaskHtml(item.de?formatTaskDateLabel(item.de):'—')} para a data ${escapeTaskHtml(item.para?formatTaskDateLabel(item.para):'—')}.</div>`).join('');
}

function buildTaskActionButtons(task,commentsCount){
  return `<button class="btn btn-ghost btn-xs" title="Comentários${commentsCount>0?' ('+commentsCount+')':''}" onclick="openComentarios(${task.id})" style="position:relative">💬${commentsCount>0?`<span style="position:absolute;top:-4px;right:-4px;background:var(--accent);color:white;font-size:8px;border-radius:8px;padding:0 4px;font-weight:700">${commentsCount}</span>`:''}</button>
      <button class="btn btn-ghost btn-xs" title="Replicar" onclick="replicarTarefa(${task.id})">↻</button>
      <button class="btn btn-ghost btn-xs" onclick="editTarefa(${task.id})">✏️</button>
      <button class="btn btn-danger btn-xs" onclick="deleteTarefa(${task.id})">✕</button>`;
}

function clearKanbanDropTargets(){
  document.querySelectorAll('.tf-kanban-column-body.is-drop-target').forEach(el=>el.classList.remove('is-drop-target'));
  document.querySelectorAll('.tf-kanban-card.is-dragging').forEach(el=>el.classList.remove('is-dragging'));
}

function handleKanbanDragStart(event,taskId){
  tfDraggingTaskId=Number(taskId)||null;
  event.dataTransfer.effectAllowed='move';
  event.dataTransfer.setData('text/plain',String(taskId));
  event.currentTarget.classList.add('is-dragging');
}

function handleKanbanDragEnd(){
  tfDraggingTaskId=null;
  clearKanbanDropTargets();
}

function handleKanbanDragOver(event){
  event.preventDefault();
  event.dataTransfer.dropEffect='move';
}

function handleKanbanDragEnter(event){
  event.preventDefault();
  event.currentTarget.classList.add('is-drop-target');
}

function handleKanbanDragLeave(event){
  if(event.currentTarget.contains(event.relatedTarget))return;
  event.currentTarget.classList.remove('is-drop-target');
}

async function handleKanbanDrop(event,status){
  event.preventDefault();
  event.currentTarget.classList.remove('is-drop-target');
  const taskId=Number(event.dataTransfer.getData('text/plain')||tfDraggingTaskId)||null;
  if(!taskId)return;
  await updateTaskStatus(taskId,status,{showFeedback:true});
  handleKanbanDragEnd();
}

async function updateTaskStatus(taskId,status,opts={}){
  const task=findVisibleTaskById(taskId);
  if(!task)return;
  const nextStatus=status||'pendente';
  if(task.status===nextStatus)return;
  const companyNames=getTaskCompanyNames(task);
  const patch={
    status:nextStatus,
    data_conclusao:nextStatus==='concluida'?(task.data_conclusao||todayStr()):null,
    updated_at:new Date().toISOString()
  };
  const { error } = await sb.from('tarefas').update(patch).eq('id',taskId);
  if(error){
    alert(error.message||'Não foi possível atualizar a tarefa.');
    return;
  }
  await loadAll();
  const reloaded=tarefas.find(item=>Number(item.id)===Number(taskId));
  if(reloaded&&companyNames.length)reloaded.empresa_nomes=[...companyNames];
  renderTarefas();
  if(document.getElementById('tarefasReportView')?.style.display==='block')generateTarefasReport();
  if(opts.showFeedback)showToast(`Status alterado para ${STATUS_LABEL[nextStatus]||nextStatus}.`);
}

function taskCardHtml(task){
  const cliente=getCl(task.cliente_id);
  const done=task.status==='concluida';
  const prioClass=PRIO_CLASS[task.prioridade]||'prio-media';
  const prioLabel=PRIO_LABEL[task.prioridade]||'Média';
  const companyNames=getTaskCompanyNames(task);
  const commentsCount=getTaskCommentsCount(task);
  const executionDays=getTaskExecutionDays(task);
  return`<div class="task-card ${done?'concluida':''}" style="margin-bottom:8px;padding:10px 12px">
    <div class="task-prio ${task.prioridade||'media'}"></div>
    <div class="task-check ${done?'done':''}" onclick="toggleTarefaDone(${task.id})">${done?'✓':''}</div>
    <div class="task-body">
      <div class="task-company-line">
        <span class="task-owner-pill">👤 ${escapeTaskHtml(cliente?.nome||'Sem cliente')}</span>
        ${companyNames.length?companyNames.map(nome=>`<span class="task-company-pill">🏢 ${escapeTaskHtml(nome)}</span>`).join(''):`<span class="task-owner-pill">Sem empresa vinculada</span>`}
      </div>
      <div class="task-title">${escapeTaskHtml(task.titulo)}</div>
      <div class="task-meta">
        ${!done&&task.previsao_conclusao?`<span class="task-meta-item">📅 ${formatTaskDateLabel(task.previsao_conclusao)}</span>`:''}
        <span class="badge ${STATUS_BADGE[task.status]||'badge-gray'}" style="font-size:10px;padding:1px 6px">${STATUS_LABEL[task.status]||task.status}</span>
        <span class="task-prio-badge ${prioClass}">${prioLabel}</span>
      </div>
      ${done?`<div class="task-completed-meta">
        <span class="task-date-pill">Previsão: ${task.previsao_conclusao?formatTaskDateLabel(task.previsao_conclusao):'—'}</span>
        <span class="task-date-pill">Concluída: ${task.data_conclusao?formatTaskDateLabel(task.data_conclusao):'—'}</span>
        <span class="task-date-pill">Realizada em ${executionDays||0} dia(s)</span>
      </div>`:''}
    </div>
    <div class="task-actions" style="opacity:1">
      ${buildTaskActionButtons(task,commentsCount)}
    </div>
  </div>`;
}

function kanbanTaskCardHtml(task){
  const cliente=getCl(task.cliente_id);
  const done=task.status==='concluida';
  const prioClass=PRIO_CLASS[task.prioridade]||'prio-media';
  const prioLabel=PRIO_LABEL[task.prioridade]||'Média';
  const companyNames=getTaskCompanyNames(task);
  const commentsCount=getTaskCommentsCount(task);
  const executionDays=getTaskExecutionDays(task);
  const responsavel=task.responsavel_id?getEsp(task.responsavel_id):null;
  const dueDate=task.previsao_conclusao?formatTaskDateLabel(task.previsao_conclusao):'Sem prazo';
  return `<article class="tf-kanban-card ${done?'concluida':''}" draggable="true" ondragstart="handleKanbanDragStart(event,${task.id})" ondragend="handleKanbanDragEnd()">
    <div class="tf-kanban-card-accent ${task.prioridade||'media'}"></div>
    <div class="tf-kanban-card-drag" title="Arraste para mudar o status">
      <span></span><span></span><span></span>
    </div>
    <div class="tf-kanban-card-top">
      <div class="tf-kanban-card-pills">
        <span class="task-owner-pill">👤 ${escapeTaskHtml(cliente.nome)}</span>
        ${companyNames.length?companyNames.map(nome=>`<span class="task-company-pill">🏢 ${escapeTaskHtml(nome)}</span>`).join(''):`<span class="task-owner-pill">Sem empresa vinculada</span>`}
      </div>
      <div class="tf-kanban-card-check">
        <div class="task-check ${done?'done':''}" onclick="toggleTarefaDone(${task.id})">${done?'✓':''}</div>
      </div>
    </div>
    <div class="tf-kanban-card-title">${escapeTaskHtml(task.titulo)}</div>
    <div class="tf-kanban-card-meta">
      <span class="task-meta-item">📅 ${dueDate}</span>
      <span class="badge ${STATUS_BADGE[task.status]||'badge-gray'}">${STATUS_LABEL[task.status]||task.status}</span>
      <span class="task-prio-badge ${prioClass}">${prioLabel}</span>
      ${done?`<span class="task-date-pill">${executionDays||0} dia(s)</span>`:''}
    </div>
    <div class="tf-kanban-card-foot">
      <div class="tf-kanban-card-resp">${responsavel?`${av(responsavel,24)}<span>${responsavel.nome}</span>`:'<span>Sem responsável</span>'}</div>
      <div class="task-actions tf-kanban-actions">${buildTaskActionButtons(task,commentsCount)}</div>
    </div>
  </article>`;
}

function renderTaskModalHistory(task){
  const wrap=document.getElementById('tfHistoricoWrap');
  const content=document.getElementById('tfHistoricoContent');
  const icon=document.getElementById('tfHistoricoIcon');
  if(!wrap||!content||!icon)return;
  const historicoHtml=renderTaskHistoryHtml(task);
  if(!task||!historicoHtml){
    wrap.style.display='none';
    content.innerHTML='';
    icon.textContent='▼';
    taskModalHistoryOpen=false;
    return;
  }
  wrap.style.display='block';
  content.innerHTML=historicoHtml;
  content.style.display=taskModalHistoryOpen?'block':'none';
  icon.textContent=taskModalHistoryOpen?'▲':'▼';
}

function toggleTaskModalHistory(){
  taskModalHistoryOpen=!taskModalHistoryOpen;
  const content=document.getElementById('tfHistoricoContent');
  const icon=document.getElementById('tfHistoricoIcon');
  if(content)content.style.display=taskModalHistoryOpen?'block':'none';
  if(icon)icon.textContent=taskModalHistoryOpen?'▲':'▼';
}

function openTarefasReportView(){
  const main=document.getElementById('tarefasMainView');
  const report=document.getElementById('tarefasReportView');
  if(main)main.style.display='none';
  if(report)report.style.display='block';
  populateTarefasReportEspecialistas();
  generateTarefasReport();
}

function backToTarefasList(){
  const main=document.getElementById('tarefasMainView');
  const report=document.getElementById('tarefasReportView');
  if(main)main.style.display='grid';
  if(report)report.style.display='none';
}

function populateTarefasReportEspecialistas(){
  const select=document.getElementById('tfReportEspecialista');
  if(!select)return;
  const current=select.value;
  const visibleEspecialistas=getTaskSidebarEspecialistas();
  const allOption=canCurrentUserViewAllTasks()?'<option value="">Todos os especialistas</option>':'';
  select.innerHTML=allOption+visibleEspecialistas.map(e=>`<option value="${e.id}">${e.nome}</option>`).join('');
  if(!canCurrentUserViewAllTasks()){
    select.value=String(getCurrentUserTaskEspecialistaId()||'');
    return;
  }
  if(current&&visibleEspecialistas.some(e=>String(e.id)===current))select.value=current;
}

function generateTarefasReport(){
  const host=document.getElementById('tarefasReportContent');
  if(!host)return;
  const respId=parseInt(document.getElementById('tfReportEspecialista')?.value)||null;
  const list=getFilteredTarefasList({responsavelId:respId});
  tfReportGeneratedAt=new Date().toISOString();
  if(!list.length){
    host.innerHTML='<div class="tarefa-report-empty">Nenhuma tarefa encontrada com os filtros selecionados.</div>';
    return;
  }
  const abertas=list.filter(task=>task.status!=='concluida').length;
  const concluidas=list.filter(task=>task.status==='concluida').length;
  const atrasadas=list.filter(task=>task.status!=='concluida'&&taskDueDate(task)&&taskDueDate(task)<todayStr()).length;
  const previstasHoje=list.filter(task=>taskDueDate(task)===todayStr()).length;
  const rows=list.slice().sort((a,b)=>(taskDueDate(a)||'9999').localeCompare(taskDueDate(b)||'9999')).map(task=>{
    const companies=getTaskCompanyNames(task).join(', ')||'—';
    const responsavel=task.responsavel_id?getEsp(task.responsavel_id).nome:'—';
    return`<div class="tarefa-report-row">
      <div><strong style="display:block;color:var(--text)">${escapeTaskHtml(task.titulo)}</strong><span style="display:block;font-size:11px;color:var(--muted);margin-top:3px">${escapeTaskHtml(companies)}</span></div>
      <div>${escapeTaskHtml(responsavel)}</div>
      <div>${taskDueDate(task)?formatTaskDateLabel(taskDueDate(task)):'—'}</div>
      <div>${task.data_conclusao?formatTaskDateLabel(task.data_conclusao):'—'}</div>
      <div><span class="badge ${STATUS_BADGE[task.status]||'badge-gray'}">${STATUS_LABEL[task.status]||task.status}</span></div>
    </div>`;
  }).join('');
  const autor=currentUser?.nome||'Sistema';
  host.innerHTML=`<div class="tarefa-report-summary">
      <div class="tarefa-report-stat"><strong>${list.length}</strong><span>Total no relatório</span></div>
      <div class="tarefa-report-stat"><strong>${abertas}</strong><span>Em aberto</span></div>
      <div class="tarefa-report-stat"><strong>${concluidas}</strong><span>Concluídas</span></div>
      <div class="tarefa-report-stat"><strong>${atrasadas}</strong><span>Atrasadas</span></div>
    </div>
    <div class="tarefa-report-summary" style="grid-template-columns:repeat(2,minmax(0,1fr))">
      <div class="tarefa-report-stat"><strong>${previstasHoje}</strong><span>Previstas para hoje</span></div>
      <div class="tarefa-report-stat"><strong>${respId?escapeTaskHtml(getEsp(respId).nome):'Todos'}</strong><span>Especialista filtrado</span></div>
    </div>
    <div class="tarefa-report-table">
      <div class="tarefa-report-head"><div>Tarefa / Empresas</div><div>Especialista</div><div>Previsão</div><div>Concluída</div><div>Status</div></div>
      ${rows}
    </div>
    <div class="tarefa-report-footer">Gerado por ${escapeTaskHtml(autor)} em ${formatDateTimeLabel(tfReportGeneratedAt)}</div>`;
}

function syncTaskCompanyOptions(selectedNames=[]){
  const host=document.getElementById('tfEmpresaCheck');
  if(!host)return;
  const clientId=parseInt(document.getElementById('tfCliente')?.value)||null;
  if(!clientId){host.innerHTML='<span style="font-size:12px;color:var(--muted)">Selecione um cliente para escolher as empresas.</span>';return;}
  const companyNames=getClientCompanyNames(clientId);
  if(!companyNames.length){host.innerHTML='<span style="font-size:12px;color:var(--muted)">Esse cliente não possui empresas cadastradas.</span>';return;}
  host.innerHTML=companyNames.map(nome=>{
    const checked=selectedNames.includes(nome);
    return`<label class="tf-company-chip ${checked?'active':''}">
      <input type="checkbox" class="tf-company-input" value="${escapeTaskHtml(nome)}" ${checked?'checked':''} onchange="toggleTaskCompanyChip(this)">
      ${escapeTaskHtml(nome)}
    </label>`;
  }).join('');
}

function toggleTaskCompanyChip(input){
  input.closest('.tf-company-chip')?.classList.toggle('active',input.checked);
}

function getSelectedTaskCompanies(){
  return[...document.querySelectorAll('.tf-company-input:checked')].map(input=>input.value);
}

function replicarTarefa(id){
  const task=findVisibleTaskById(id);if(!task)return;
  const baseDate=task.previsao_conclusao||todayStr();
  const baseWeekday=new Date(baseDate+'T12:00:00').getDay();
  document.getElementById('rpTaskId').value=task.id;
  document.getElementById('rpMode').value='diario';
  document.getElementById('rpBaseDate').value=baseDate;
  document.getElementById('rpUntil').value=addDaysTo(baseDate,30);
  document.getElementById('rpEvery').value='1';
  document.getElementById('rpUnit').value='day';
  document.getElementById('rpWeekdays').innerHTML=TF_WEEKDAYS.map(day=>`<button type="button" class="tf-weekday-chip ${day.value===baseWeekday?'active':''}" data-day="${day.value}" onclick="toggleReplicaWeekday(${day.value})">${day.label}</button>`).join('');
  syncReplicacaoMode();
  document.getElementById('replicarModal').style.display='flex';
}

function getSelectedReplicaWeekdays(){
  return[...document.querySelectorAll('#rpWeekdays .tf-weekday-chip.active')].map(el=>parseInt(el.dataset.day));
}

function toggleReplicaWeekday(day){
  const el=document.querySelector(`#rpWeekdays .tf-weekday-chip[data-day="${day}"]`);
  if(!el)return;
  el.classList.toggle('active');
  syncReplicacaoHints();
}

function syncReplicacaoMode(){
  const mode=document.getElementById('rpMode')?.value;
  const unit=document.getElementById('rpUnit')?.value;
  const everyGroup=document.getElementById('rpEveryGroup');
  const unitGroup=document.getElementById('rpUnitGroup');
  const weekdaysGroup=document.getElementById('rpWeekdaysGroup');
  if(everyGroup)everyGroup.style.display=mode==='custom'?'':'none';
  if(unitGroup)unitGroup.style.display=mode==='custom'?'':'none';
  const showWeekdays=mode==='semanal'||mode==='dias_uteis'||(mode==='custom'&&unit==='week');
  if(weekdaysGroup)weekdaysGroup.style.display=showWeekdays?'':'none';
  if(mode==='dias_uteis'){
    document.querySelectorAll('#rpWeekdays .tf-weekday-chip').forEach(el=>{
      el.classList.toggle('active',[1,2,3,4,5].includes(parseInt(el.dataset.day)));
    });
  }
  syncReplicacaoHints();
}

function syncReplicacaoHints(){
  const hint=document.getElementById('rpHint');
  if(!hint)return;
  const mode=document.getElementById('rpMode')?.value;
  const base=document.getElementById('rpBaseDate')?.value;
  const until=document.getElementById('rpUntil')?.value;
  const every=parseInt(document.getElementById('rpEvery')?.value)||1;
  const unit=document.getElementById('rpUnit')?.value;
  const weekdays=getSelectedReplicaWeekdays().map(day=>TF_WEEKDAYS.find(item=>item.value===day)?.name).filter(Boolean);
  if(mode==='diario')hint.textContent=`A tarefa será replicada todos os dias após ${base?formatTaskDateLabel(base):'a data base'} até ${until?formatTaskDateLabel(until):'a data final'}.`;
  else if(mode==='semanal')hint.textContent=`A tarefa será replicada semanalmente em: ${weekdays.join(', ')||'mesmo dia da tarefa'} até ${until?formatTaskDateLabel(until):'a data final'}.`;
  else if(mode==='mensal')hint.textContent=`A tarefa será replicada mensalmente, sempre na data base (${base?fmtD(base):'—'}), até ${until?formatTaskDateLabel(until):'a data final'}.`;
  else if(mode==='anual')hint.textContent=`A tarefa será replicada anualmente, sempre na mesma data base, até ${until?formatTaskDateLabel(until):'a data final'}.`;
  else if(mode==='dias_uteis')hint.textContent=`A tarefa será replicada em todos os dias úteis (segunda a sexta-feira) até ${until?formatTaskDateLabel(until):'a data final'}.`;
  else hint.textContent=`A tarefa será replicada a cada ${every} ${unit==='day'?'dia(s)':unit==='week'?'semana(s)':unit==='month'?'mês(es)':'ano(s)'}${weekdays.length?` em ${weekdays.join(', ')}`:''} até ${until?formatTaskDateLabel(until):'a data final'}.`;
}

function startOfWeek(date){
  const copy=new Date(date);
  const day=copy.getDay();
  const diff=day===0?-6:1-day;
  copy.setDate(copy.getDate()+diff);
  copy.setHours(12,0,0,0);
  return copy;
}

function addMonthsPreserveDay(date,n){
  const copy=new Date(date);
  const desiredDay=copy.getDate();
  copy.setDate(1);
  copy.setMonth(copy.getMonth()+n);
  const maxDay=new Date(copy.getFullYear(),copy.getMonth()+1,0).getDate();
  copy.setDate(Math.min(desiredDay,maxDay));
  copy.setHours(12,0,0,0);
  return copy;
}

function addYearsPreserveDay(date,n){
  const copy=new Date(date);
  const desiredMonth=copy.getMonth();
  const desiredDay=copy.getDate();
  copy.setDate(1);
  copy.setFullYear(copy.getFullYear()+n,desiredMonth,1);
  const maxDay=new Date(copy.getFullYear(),desiredMonth+1,0).getDate();
  copy.setDate(Math.min(desiredDay,maxDay));
  copy.setHours(12,0,0,0);
  return copy;
}

function buildReplicationDates(baseDateStr,untilDateStr,mode,every,unit,weekdays){
  const result=[];
  const base=new Date(baseDateStr+'T12:00:00');
  const until=new Date(untilDateStr+'T12:00:00');
  if(!(until>base))return result;
  const safeWeekdays=weekdays.length?weekdays:[base.getDay()];
  if(mode==='diario'||mode==='dias_uteis'||mode==='semanal'||(mode==='custom'&&unit==='week')){
    for(let cursor=new Date(base);cursor<=until;cursor.setDate(cursor.getDate()+1)){
      if(cursor<=base)continue;
      const current=new Date(cursor);
      const day=current.getDay();
      if(mode==='dias_uteis'&&!([1,2,3,4,5].includes(day)))continue;
      if(mode==='semanal'&&!safeWeekdays.includes(day))continue;
      if(mode==='custom'&&unit==='week'){
        const diffWeeks=Math.floor((startOfWeek(current)-startOfWeek(base))/604800000);
        if(diffWeeks%Math.max(every,1)!==0||!safeWeekdays.includes(day))continue;
      }
      result.push(current.toISOString().split('T')[0]);
      if(result.length>=240)break;
    }
    return[...new Set(result)];
  }
  if(mode==='mensal'||(mode==='custom'&&unit==='month')){
    let index=1;
    while(result.length<240){
      const dt=addMonthsPreserveDay(base,(mode==='mensal'?1:Math.max(every,1))*index);
      if(dt>until)break;
      result.push(dt.toISOString().split('T')[0]);
      index++;
    }
    return result;
  }
  if(mode==='anual'||(mode==='custom'&&unit==='year')){
    let index=1;
    while(result.length<240){
      const dt=addYearsPreserveDay(base,(mode==='anual'?1:Math.max(every,1))*index);
      if(dt>until)break;
      result.push(dt.toISOString().split('T')[0]);
      index++;
    }
    return result;
  }
  if(mode==='custom'&&unit==='day'){
    let cursor=new Date(base);
    while(result.length<240){
      cursor.setDate(cursor.getDate()+Math.max(every,1));
      if(cursor>until)break;
      result.push(cursor.toISOString().split('T')[0]);
    }
  }
  return result;
}

async function confirmarReplicacaoTarefa(){
  const taskId=parseInt(document.getElementById('rpTaskId').value)||null;
  const task=findVisibleTaskById(taskId);
  if(!task)return;
  const mode=document.getElementById('rpMode').value;
  const baseDate=document.getElementById('rpBaseDate').value||task.previsao_conclusao||todayStr();
  const untilDate=document.getElementById('rpUntil').value;
  const every=parseInt(document.getElementById('rpEvery').value)||1;
  const unit=document.getElementById('rpUnit').value;
  const weekdays=getSelectedReplicaWeekdays();
  if(!untilDate){alert('Informe até quando deseja replicar.');return;}
  const dates=buildReplicationDates(baseDate,untilDate,mode,every,unit,weekdays);
  if(!dates.length){alert('Nenhuma data foi gerada com as regras escolhidas.');return;}
  const nowIso=new Date().toISOString();
  const companyNames=getTaskCompanyNames(task);
  const rows=dates.map(date=>({
    titulo:task.titulo,
    descricao:task.descricao||null,
    cliente_id:task.cliente_id||null,
    responsavel_id:task.responsavel_id||null,
    prioridade:task.prioridade||'media',
    status:'pendente',
    previsao_conclusao:date,
    data_conclusao:null,
    criado_em:nowIso,
    updated_at:nowIso
  }));
  try{
    const { data, error } = await sb.from('tarefas').insert(rows).select('id');
    if(error)throw error;
    await insertTarefaEmpresasRows((data||[]).map(item=>item.id), companyNames);
    await loadAll();
  }catch(error){
    alert(error.message||'Não foi possível replicar a tarefa.');
    return;
  }
  closeModal('replicarModal');
  renderTarefas();
  showToast(`${dates.length} replicação(ões) criadas!`);
}

// ══════════════════════════════════
// FILTRO DE PERÍODO DE TAREFAS
// ══════════════════════════════════
let tfPeriod='mes';
function setTfPeriod(p,el){
  tfPeriod=p;
  document.querySelectorAll('#page-tarefas [data-tf-period]').forEach(chip=>chip.classList.remove('active'));
  el.classList.add('active');
  const picker=document.getElementById('tfCustomPicker');
  if(picker)picker.style.display=p==='custom'?'flex':'none';
  if(p!=='custom'){
    renderTarefas();
    if(document.getElementById('tarefasReportView')?.style.display==='block')generateTarefasReport();
  }
}
function getTfRange(){
  const now=getAppTodayDate();
  if(tfPeriod==='hoje'){const d=todayStr();return[d,d];}
  if(tfPeriod==='semana'){const d=new Date(now);d.setDate(d.getDate()-d.getDay());const e=new Date(d);e.setDate(e.getDate()+6);return[d.toISOString().split('T')[0],e.toISOString().split('T')[0]];}
  if(tfPeriod==='mes'){const f=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-01`;const lD=new Date(now.getFullYear(),now.getMonth()+1,0);return[f,lD.toISOString().split('T')[0]];}
  if(tfPeriod==='custom'){return[document.getElementById('tfFrom')?.value||'2020-01-01',document.getElementById('tfTo')?.value||'2030-12-31'];}
  return['2020-01-01','2030-12-31'];
}

// ══════════════════════════════════
// COMENTÁRIOS E IMAGENS
// ══════════════════════════════════
function ensureComentariosStore(taskId){
  if(Array.isArray(comentariosData[taskId]))return;
  const task=tarefas.find(item=>Number(item.id)===Number(taskId));
  comentariosData[taskId]=Array.isArray(task?.comentarios)?task.comentarios.map(comment=>({
    ...comment,
    imagens:Array.isArray(comment.imagens)?[...comment.imagens]:[]
  })):[];
}

function resetCommentDraft(){
  commentDraftFiles=[];
  mentionState={start:-1,end:-1};
  const text=document.getElementById('cmTexto');
  const input=document.getElementById('cmImagens');
  const preview=document.getElementById('cmImagePreview');
  const mentions=document.getElementById('cmMentionBox');
  const count=document.getElementById('cmFileCount');
  if(text)text.value='';
  if(input)input.value='';
  if(preview){preview.innerHTML='';preview.style.display='none';}
  if(mentions){mentions.innerHTML='';mentions.style.display='none';}
  if(count)count.textContent='';
}

function openComentarios(taskId){
  const task=findVisibleTaskById(taskId);if(!task)return;
  const cliente=getCl(task.cliente_id);
  ensureComentariosStore(taskId);
  document.getElementById('cmTarefaTitulo').textContent=task.titulo;
  document.getElementById('cmClienteNome').textContent=[cliente?.nome||'Sem cliente',...getTaskCompanyNames(task)].filter(Boolean).join(' · ');
  document.getElementById('cmTarefaId').value=taskId;
  resetCommentDraft();
  renderComentarios(taskId);
  document.getElementById('comentariosModal').style.display='flex';
}

function renderComentarios(taskId){
  const lista=comentariosData[taskId]||[];
  const html=lista.length?lista.map(comment=>{
    const imgsHtml=comment.imagens&&comment.imagens.length?`<div style="display:flex;gap:10px;margin-top:10px;flex-wrap:wrap">${comment.imagens.map((img,index)=>`<div onclick="abrirViewer(${taskId},${index})" style="width:120px;height:96px;border-radius:10px;background:#f1f5f9;border:1px solid var(--border);display:flex;align-items:center;justify-content:center;cursor:pointer;overflow:hidden">${img.startsWith('data:')?`<img src="${img}" style="width:100%;height:100%;object-fit:cover">`:'<span style="font-size:18px">🖼️</span>'}</div>`).join('')}</div>`:'';
    return`<div style="display:flex;gap:12px;margin-bottom:14px">
      <div style="width:30px;height:30px;border-radius:50%;background:${comment.cor||'var(--accent)'};display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:white;flex-shrink:0">${comment.autor.split(' ').map(w=>w[0]).slice(0,2).join('')}</div>
      <div style="flex:1;background:var(--light);border:1px solid var(--border);border-radius:0 12px 12px 12px;padding:10px 12px">
        <div style="display:flex;align-items:baseline;gap:8px;margin-bottom:5px;flex-wrap:wrap">
          <span style="font-size:12px;font-weight:700;color:var(--text)">${escapeTaskHtml(comment.autor)}</span>
          <span style="font-size:11px;color:var(--muted)">${escapeTaskHtml(comment.hora?formatDateTimeLabel(comment.hora):'—')}</span>
        </div>
        <div style="font-size:13px;color:var(--text);line-height:1.6">${renderMentionedText(comment.texto)}</div>
        ${imgsHtml}
      </div>
    </div>`;
  }).join(''):'<div style="text-align:center;padding:28px;color:var(--muted);font-size:13px">Nenhum comentário ainda.</div>';
  const list=document.getElementById('cmLista');
  if(list){
    list.innerHTML=html;
    list.scrollTop=list.scrollHeight;
  }
}

function previewCommentImages(){
  const input=document.getElementById('cmImagens');
  const preview=document.getElementById('cmImagePreview');
  const count=document.getElementById('cmFileCount');
  commentDraftFiles=input?.files?Array.from(input.files):[];
  if(count)count.textContent=commentDraftFiles.length?`${commentDraftFiles.length} arquivo(s) selecionado(s)`:'';
  if(!preview)return;
  if(!commentDraftFiles.length){preview.innerHTML='';preview.style.display='none';return;}
  Promise.all(commentDraftFiles.map(file=>new Promise(resolve=>{
    const reader=new FileReader();
    reader.onload=e=>resolve(String(e.target.result||''));
    reader.readAsDataURL(file);
  }))).then(images=>{
    preview.innerHTML=images.map((src,index)=>`<div class="comment-image-thumb"><img src="${src}" alt="Prévia"><button type="button" onclick="removeCommentImage(${index})">✕</button></div>`).join('');
    preview.style.display='flex';
  });
}

function removeCommentImage(index){
  commentDraftFiles=commentDraftFiles.filter((_,i)=>i!==index);
  const count=document.getElementById('cmFileCount');
  if(count)count.textContent=commentDraftFiles.length?`${commentDraftFiles.length} arquivo(s) selecionado(s)`:'';
  const preview=document.getElementById('cmImagePreview');
  if(!preview)return;
  if(!commentDraftFiles.length){preview.innerHTML='';preview.style.display='none';return;}
  Promise.all(commentDraftFiles.map(file=>new Promise(resolve=>{
    const reader=new FileReader();
    reader.onload=e=>resolve(String(e.target.result||''));
    reader.readAsDataURL(file);
  }))).then(images=>{
    preview.innerHTML=images.map((src,i)=>`<div class="comment-image-thumb"><img src="${src}" alt="Prévia"><button type="button" onclick="removeCommentImage(${i})">✕</button></div>`).join('');
    preview.style.display='flex';
  });
}

function handleCommentInput(){
  const textarea=document.getElementById('cmTexto');
  const box=document.getElementById('cmMentionBox');
  if(!textarea||!box)return;
  const cursor=textarea.selectionStart;
  const before=textarea.value.slice(0,cursor);
  const atIndex=before.lastIndexOf('@');
  if(atIndex<0||(atIndex>0&&!/\s/.test(before.charAt(atIndex-1)))){box.style.display='none';box.innerHTML='';return;}
  const query=before.slice(atIndex+1);
  if(query.includes('\n')){box.style.display='none';box.innerHTML='';return;}
  const matches=getMentionCandidates().filter(name=>name.toLowerCase().includes(query.toLowerCase())).slice(0,6);
  if(!matches.length){box.style.display='none';box.innerHTML='';return;}
  mentionState={start:atIndex,end:cursor};
  box.innerHTML=matches.map(name=>`<button type="button" class="comment-mention-suggestion" onclick="insertMention('${escapeTaskHtml(name).replace(/'/g,'&#39;')}')">@${escapeTaskHtml(name)}</button>`).join('');
  box.style.display='flex';
}

function insertMention(name){
  const textarea=document.getElementById('cmTexto');
  const box=document.getElementById('cmMentionBox');
  if(!textarea||mentionState.start<0)return;
  const safeName=name.replace(/&#39;/g,"'");
  const current=textarea.value;
  textarea.value=`${current.slice(0,mentionState.start)}@${safeName} ${current.slice(mentionState.end)}`;
  textarea.focus();
  textarea.selectionStart=textarea.selectionEnd=mentionState.start+safeName.length+2;
  mentionState={start:-1,end:-1};
  if(box){box.style.display='none';box.innerHTML='';}
}

async function enviarComentario(){
  const taskId=parseInt(document.getElementById('cmTarefaId').value)||null;
  const task=findVisibleTaskById(taskId);
  const texto=document.getElementById('cmTexto').value.trim();
  if(!taskId||(!texto&&!commentDraftFiles.length)){showToast('Digite algo ou anexe uma imagem.');return;}
  if(!task){showToast('Você não tem acesso a esta tarefa.');return;}
  const imagens=await Promise.all(commentDraftFiles.map(file=>new Promise(resolve=>{
    const reader=new FileReader();
    reader.onload=e=>resolve(String(e.target.result||''));
    reader.readAsDataURL(file);
  })));
  try{
    const { data: comentario, error: comentarioError } = await sb.from('tarefa_comentarios').insert({
      tarefa_id: Number(taskId),
      autor_nome: currentUser?.nome||'Sistema',
      autor_cor: normalizeTaskCommentColor(currentUser?.cor),
      texto: texto||'[Imagem anexada]'
    }).select('id').single();
    if(comentarioError)throw comentarioError;

    if(imagens.length){
      const rows=imagens.map((url,index)=>({ comentario_id:Number(comentario.id), url, ordem:index }));
      const { error: imagensError } = await sb.from('tarefa_comentario_imagens').insert(rows);
      if(imagensError)throw imagensError;
    }

    delete comentariosData[taskId];
    await loadAll();
    ensureComentariosStore(taskId);
  }catch(error){
    alert(error.message||'Não foi possível enviar o comentário.');
    return;
  }
  const mentionedUsers=[...new Set(extractMentionNames(texto).map(name=>getUserByMentionName(name)).filter(Boolean).map(user=>user.id))].filter(userId=>userId!==currentUser?.id);
  if(mentionedUsers.length){
    addNotif(`${currentUser?.nome||'Sistema'} mencionou você em: ${task?.titulo||'tarefa'}`,true,mentionedUsers);
  }
  addNotif(`Você comentou em: ${task?.titulo||'tarefa'}`,false,currentUser?.id||null);
  resetCommentDraft();
  renderComentarios(taskId);
}

function abrirViewer(taskId,idx){
  viewerImagens=(comentariosData[taskId]||[]).flatMap(comment=>comment.imagens||[]);
  viewerIdx=idx;
  renderViewer();
  document.getElementById('imageViewer').style.display='flex';
}
function renderViewer(){
  const img=viewerImagens[viewerIdx];
  document.getElementById('viewerImg').src=img||'';
  document.getElementById('viewerCounter').textContent=`${viewerIdx+1} / ${viewerImagens.length}`;
}
function viewerNav(dir){viewerIdx=(viewerIdx+dir+viewerImagens.length)%viewerImagens.length;renderViewer();}

// ══════════════════════════════════
function toggleDone(){
  const el=document.getElementById('doneTasks');
  const icon=document.getElementById('doneIcon');
  if(!el)return;
  const open=el.style.display!=='none';
  el.style.display=open?'none':'block';
  if(icon)icon.textContent=open?'▼':'▲';
}

function openTarefaModal(reset=true){
  if(reset){
    ['tfId','tfTitulo','tfDesc','tfPrevisao','tfConclusao'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
    document.getElementById('tarefaModalTitle').textContent='Nova Tarefa';
    document.getElementById('tfPrioridade').value='media';
    document.getElementById('tfStatusModal').value='pendente';
    taskModalHistoryOpen=false;
  }
  popCliente('tfCliente');
  popEsp('tfResponsavel',true);
  if(reset)syncTaskCompanyOptions([]);
  renderTaskModalHistory(null);
  document.getElementById('tarefaModal').style.display='flex';
}
function editTarefa(id){
  const task=findVisibleTaskById(id);if(!task)return;
  openTarefaModal(false);
  document.getElementById('tfId').value=task.id;
  document.getElementById('tarefaModalTitle').textContent='Editar Tarefa';
  document.getElementById('tfTitulo').value=task.titulo;
  document.getElementById('tfDesc').value=task.descricao||'';
  document.getElementById('tfPrevisao').value=task.previsao_conclusao||'';
  document.getElementById('tfConclusao').value=task.data_conclusao||'';
  document.getElementById('tfPrioridade').value=task.prioridade||'media';
  document.getElementById('tfStatusModal').value=task.status||'pendente';
  document.getElementById('tfCliente').value=task.cliente_id||'';
  document.getElementById('tfResponsavel').value=task.responsavel_id||'';
  syncTaskCompanyOptions(getTaskCompanyNames(task));
  taskModalHistoryOpen=true;
  renderTaskModalHistory(task);
}
async function saveTarefa(){
  const titulo=document.getElementById('tfTitulo').value.trim();if(!titulo){alert('Título obrigatório.');return;}
  const id=document.getElementById('tfId').value;
  const status=document.getElementById('tfStatusModal').value;
  const conclusaoInformada=document.getElementById('tfConclusao').value||null;
  const taskId=id?parseInt(id):null;
  const previousTask=taskId?tarefas.find(x=>x.id===taskId):null;
  if(taskId&&!canCurrentUserAccessTask(previousTask)){alert('Você não tem acesso para editar esta tarefa.');return;}
  const selectedCompanies=getSelectedTaskCompanies();
  const obj={
    titulo,
    descricao:document.getElementById('tfDesc').value,
    cliente_id:parseInt(document.getElementById('tfCliente').value)||null,
    empresa_nomes:selectedCompanies,
    responsavel_id:parseInt(document.getElementById('tfResponsavel').value)||null,
    prioridade:document.getElementById('tfPrioridade').value,
    status,
    previsao_conclusao:document.getElementById('tfPrevisao').value||null,
    data_conclusao:status==='concluida'?(conclusaoInformada||todayStr()):null,
    updated_at:new Date().toISOString(),
  };
  const payload={
    titulo:obj.titulo,
    descricao:obj.descricao||null,
    cliente_id:obj.cliente_id||null,
    responsavel_id:obj.responsavel_id||null,
    prioridade:obj.prioridade,
    status:obj.status,
    previsao_conclusao:obj.previsao_conclusao||null,
    data_conclusao:obj.data_conclusao||null,
    updated_at:obj.updated_at
  };
  let savedTaskId=taskId;
  try{
    if(id){
      const { error } = await sb.from('tarefas').update(payload).eq('id',taskId);
      if(error)throw error;
      if((previousTask?.previsao_conclusao||null)!==(obj.previsao_conclusao||null)){
        const { error: historyError } = await sb.from('tarefa_historico').insert({
          tarefa_id:Number(taskId),
          campo:'previsao_conclusao',
          valor_anterior:previousTask?.previsao_conclusao||null,
          valor_novo:obj.previsao_conclusao||null,
          autor_nome:currentUser?.nome||'Sistema'
        });
        if(historyError)throw historyError;
      }
    } else {
      payload.criado_em=new Date().toISOString();
      const { data, error } = await sb.from('tarefas').insert(payload).select('id').single();
      if(error)throw error;
      savedTaskId=Number(data.id);
    }

    await replaceTarefaEmpresasRows(savedTaskId, selectedCompanies);
    await loadAll();
    const reloaded=tarefas.find(item=>Number(item.id)===Number(savedTaskId));
    if(reloaded&&selectedCompanies.length)reloaded.empresa_nomes=[...selectedCompanies];
  }catch(error){
    alert(error.message||'Não foi possível salvar a tarefa.');
    return;
  }
  closeModal('tarefaModal');
  renderTarefas();
  if(document.getElementById('tarefasReportView')?.style.display==='block')generateTarefasReport();
  showToast('Tarefa salva!');
  const shouldNotifyAssigned=obj.responsavel_id&&currentUser&&(!previousTask||Number(previousTask.responsavel_id)!==Number(obj.responsavel_id));
  if(shouldNotifyAssigned){
    const e=getEsp(obj.responsavel_id);
    const targetUserIds=getTaskNotificationUserIdsByEspecialista(obj.responsavel_id).filter(userId=>userId!==currentUser.id);
    const notifMsg=previousTask?`${currentUser?.nome||'Sistema'} atribuiu a tarefa para você: ${titulo}`:`Nova tarefa atribuída para você: ${titulo}`;
    if(e&&e.nome&&targetUserIds.length)addNotif(notifMsg,true,targetUserIds);
  }
}
async function toggleTarefaDone(id){
  const task=findVisibleTaskById(id);if(!task)return;
  const done=task.status!=='concluida';
  await updateTaskStatus(id,done?'concluida':'pendente');
  showToast(done?'Tarefa concluída! ✅':'Reaberta.');
}
async function deleteTarefa(id){
  const task=findVisibleTaskById(id);
  if(!task){alert('Você não tem acesso para remover esta tarefa.');return;}
  if(!confirm('Remover tarefa?'))return;
  const { error } = await sb.from('tarefas').delete().eq('id',id);
  if(error){
    alert(error.message||'Não foi possível remover a tarefa.');
    return;
  }
  await loadAll();
  delete comentariosData[id];
  renderTarefas();
  if(document.getElementById('tarefasReportView')?.style.display==='block')generateTarefasReport();
  showToast('Removida.');
}

