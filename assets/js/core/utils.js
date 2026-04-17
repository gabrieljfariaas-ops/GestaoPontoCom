// ══════════════════════════════════
// UTILS
// ══════════════════════════════════
const fmt=v=>'R$ '+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2});
const fmtD=d=>{if(!d)return'—';const[y,m,dd]=d.split('-');return`${dd}/${m}/${y}`;};
const APP_TIMEZONE='America/Sao_Paulo';
function getAppDateParts(value=new Date()){
  const safeDate=value instanceof Date?value:new Date(value);
  const parts=new Intl.DateTimeFormat('en-CA',{
    timeZone:APP_TIMEZONE,
    year:'numeric',
    month:'2-digit',
    day:'2-digit',
    hour:'2-digit',
    minute:'2-digit',
    second:'2-digit',
    hourCycle:'h23'
  }).formatToParts(safeDate).reduce((acc,part)=>{
    if(part.type!=='literal')acc[part.type]=part.value;
    return acc;
  },{});
  return{
    year:Number(parts.year),
    month:Number(parts.month),
    day:Number(parts.day),
    hour:Number(parts.hour),
    minute:Number(parts.minute),
    second:Number(parts.second)
  };
}
function getAppTodayDate(){
  const parts=getAppDateParts(new Date());
  return new Date(parts.year,parts.month-1,parts.day,12,0,0,0);
}
function toLocalDateInputValue(date=new Date()){
  const {year,month,day}=getAppDateParts(date);
  return`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
}
const todayStr=()=>toLocalDateInputValue(new Date());
function formatDateTimeInAppTimezone(value){
  if(!value)return'—';
  const {year,month,day,hour,minute}=getAppDateParts(value);
  return`${String(day).padStart(2,'0')}/${String(month).padStart(2,'0')}/${year} ${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`;
}
function formatDateInAppTimezone(value,options={}){
  const safeDate=value instanceof Date?value:new Date(value);
  return new Intl.DateTimeFormat('pt-BR',{timeZone:APP_TIMEZONE,...options}).format(safeDate);
}
const daysDiff=d=>{const t=getAppTodayDate();t.setHours(0,0,0,0);const e=new Date(d+'T12:00:00');e.setHours(0,0,0,0);return Math.round((e-t)/864e5);};
const getEsp=id=>especialistas.find(e=>e.id===id)||{nome:'—',cor:'#999',cargo:''};
const getCl=id=>clientes.find(c=>c.id===id)||{nome:'—'};
const getParcelaTipo=p=>p?.tipo_movimento==='pagamento'?'pagamento':'recebimento';
const isRecebimentoParcela=p=>getParcelaTipo(p)==='recebimento';
const getParcelaPartyName=p=>p?.referencia_nome||getCl(p?.cliente_id).nome||'—';
const av=(e,s=28)=>{const i=(e.nome||'?').split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();return`<div style="width:${s}px;height:${s}px;border-radius:${s*.3}px;background:${e.cor||'#999'};display:inline-flex;align-items:center;justify-content:center;font-size:${s*.38}px;font-weight:800;color:white;flex-shrink:0">${i}</div>`;};
function closeModal(id){document.getElementById(id).style.display='none';}
function toggleVis(id){const el=document.getElementById(id);el.type=el.type==='password'?'text':'password';}
const CONTRACT_EXPIRING_DAYS=10;
function ctStatus(ct){const d=daysDiff(ct.fim);if(d<0)return'encerrado';if(d<=CONTRACT_EXPIRING_DAYS)return'expirando';return'ativo';}
const isBirthMonth=a=>a&&getAppDateParts(new Date()).month===parseInt(a.split('-')[1]);
const isBirthToday=a=>{if(!a)return false;const n=getAppDateParts(new Date());const[,m,d]=a.split('-');return parseInt(m)===n.month&&parseInt(d)===n.day;};
function calcParcela(){const v=parseFloat(document.getElementById('ctValor').value)||0;const e=parseFloat(document.getElementById('ctEntrada').value)||0;const p=parseInt(document.getElementById('ctParcelas').value)||1;document.getElementById('ctVP').value=p>0?fmt((v-e)/p):'';}
function showToast(msg='Salvo!'){const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2500);}
function sumValues(list,getter){return list.reduce((total,item)=>total+Number(getter(item)||0),0);}
function splitAmountEvenly(total,count){
  const safeCount=Math.max(Number(count)||0,0);
  if(!safeCount)return[];
  const cents=Math.round((Number(total)||0)*100);
  const base=Math.floor(cents/safeCount);
  let remainder=cents-(base*safeCount);
  return Array.from({length:safeCount},(_,index)=>{
    const extra=remainder>0?(remainder--,1):0;
    return(base+extra)/100;
  });
}
function getContratoEspecialistaIds(ct){return[...new Set((ct?.esp_ids||[ct?.esp_id]).map(Number).filter(Boolean))];}
function getContratoEmpresaNomes(ct){return[...new Set((ct?.empresas_sel||[ct?.empresa]).filter(Boolean))];}
function getContratoDivisionData(ct){
  const espIds=getContratoEspecialistaIds(ct);
  const empresaNomes=getContratoEmpresaNomes(ct);
  const cliente=clientes.find(c=>c.id===ct?.cliente_id);
  const empresasCliente=Array.isArray(cliente?.empresas)?cliente.empresas:[];
  const empresasDetalhes=empresaNomes.map(nome=>{
    const found=empresasCliente.find(emp=>(typeof emp==='object'?emp.nome:emp)===nome);
    if(found&&typeof found==='object')return{...found,nome};
    return{nome,esp_id:null,aux_id:null,tipo_id:null};
  });
  if(Array.isArray(ct?.esp_divs)&&ct.esp_divs.length){
    return{
      especialistas:ct.esp_divs
        .filter(item=>espIds.includes(Number(item?.esp_id)))
        .map(item=>{
          const espId=Number(item.esp_id);
          const empresas=(Array.isArray(item?.empresas)?item.empresas:[])
            .filter(emp=>empresaNomes.includes(emp?.nome))
            .map(emp=>({
              nome:emp.nome,
              tipo_id:emp.tipo_id||empresasDetalhes.find(det=>det.nome===emp.nome)?.tipo_id||null,
              papel:empresasDetalhes.find(det=>det.nome===emp.nome)?.esp_id===espId?'Especialista':'Responsavel',
              valor:Number(emp.valor)||0
            }));
          return{
            esp_id:espId,
            valor:Number(item.valor)||sumValues(empresas,emp=>emp.valor),
            empresas
          };
        })
    };
  }
  const valoresEspecialistas=splitAmountEvenly(ct?.valor,espIds.length);
  return{
    especialistas:espIds.map((espId,index)=>{
      let empresas=empresasDetalhes.filter(emp=>emp.esp_id===espId);
      if(!empresas.length)empresas=empresasDetalhes.slice();
      const valoresEmpresas=splitAmountEvenly(valoresEspecialistas[index]||0,empresas.length||1);
      return{
        esp_id:espId,
        valor:valoresEspecialistas[index]||0,
        empresas:empresas.map((emp,empIndex)=>({
          nome:emp.nome,
          tipo_id:emp.tipo_id||null,
          papel:emp.esp_id===espId?'Especialista':'Responsavel',
          valor:valoresEmpresas[empIndex]||0
        }))
      };
    })
  };
}
function getMonthSpan(startDate,endDate){
  if(!startDate||!endDate)return'';
  const start=new Date(startDate+'T12:00:00');
  const end=new Date(endDate+'T12:00:00');
  let months=(end.getFullYear()-start.getFullYear())*12+(end.getMonth()-start.getMonth());
  if(end.getDate()<start.getDate())months-=1;
  return Math.max(months,0);
}
function fmtCompact(v){
  const n=Number(v)||0;
  if(Math.abs(n)>=1000)return new Intl.NumberFormat('pt-BR',{notation:'compact',maximumFractionDigits:1}).format(n);
  return n.toLocaleString('pt-BR');
}
function taskDueDate(t){return t.previsao_conclusao||t.previsao||t.criado_em?.substring(0,10)||'';}
function addDaysTo(dateStr,days){const dt=new Date(dateStr);dt.setDate(dt.getDate()+days);return toLocalDateInputValue(dt);}
function buildColumnChart(items,color,formatter){
  if(!items.length)return`<div class="empty-state">Sem dados suficientes para montar o gráfico neste período.</div>`;
  const max=Math.max(...items.map(item=>item.value),1);
  return`<div class="column-chart">${items.map(item=>`<div class="column-item"><div class="column-value">${formatter(item.value)}</div><div class="column-track"><div class="column-bar" style="height:${Math.max(item.value?Math.round(item.value/max*100):0, item.value?10:0)}%;background:${item.color||color}"></div></div><div class="column-label">${item.label}</div></div>`).join('')}</div>`;
}
function buildMiniBars(items,color,formatter){
  if(!items.length)return`<div class="empty-state">Nenhum dado para exibir agora.</div>`;
  const max=Math.max(...items.map(item=>item.value),1);
  return`<div class="mini-bars">${items.map(item=>`<div class="mini-bar-row"><div class="mini-bar-head"><strong>${item.label}</strong><span>${formatter(item.value)}</span></div><div class="mini-bar-track"><div class="mini-bar-fill" style="width:${item.value?Math.max(8,Math.round(item.value/max*100)):0}%;background:${item.color||color}"></div></div>${item.meta?`<div class="mini-bar-meta">${item.meta}</div>`:''}</div>`).join('')}</div>`;
}
function buildWatchList(items,emptyLabel,icon){
  if(!items.length)return`<div class="empty-state">${emptyLabel}</div>`;
  return`<div class="list-stack">${items.map(item=>`<div class="list-row"><div class="list-row-icon">${item.icon||icon||'•'}</div><div style="min-width:0"><div class="list-row-title">${item.title}</div><div class="list-row-sub">${item.sub}</div></div><div class="list-row-side">${item.side||''}</div></div>`).join('')}</div>`;
}

const TABLE_RESIZE_STORAGE_KEY='gestaopro-table-widths';
let tableResizeCache=null;

function getTableResizeCache(){
  if(tableResizeCache)return tableResizeCache;
  try{tableResizeCache=JSON.parse(localStorage.getItem(TABLE_RESIZE_STORAGE_KEY)||'{}')||{};}catch{tableResizeCache={};}
  return tableResizeCache;
}

function persistTableResizeCache(){
  localStorage.setItem(TABLE_RESIZE_STORAGE_KEY,JSON.stringify(getTableResizeCache()));
}

function getTableColumnStorage(tableId){
  const cache=getTableResizeCache();
  if(!cache[tableId])cache[tableId]={};
  return cache[tableId];
}

function getResizableColumnKey(header,index){
  return header.dataset.colKey||`col-${index}`;
}

function syncResizableTableWidth(table){
  const colgroup=table.querySelector('colgroup[data-resizable="true"]');
  if(!colgroup)return;
  const wrap=table.closest('.tbl-wrap');
  const total=[...colgroup.children].reduce((sum,col)=>sum+(parseFloat(col.style.width)||0),0);
  table.style.tableLayout='fixed';
  table.style.width=`${Math.max(total,wrap?.clientWidth||0)}px`;
}

function refreshResizableTables(){
  document.querySelectorAll('.tbl[id]').forEach(table=>{
    const headerRow=table.tHead?.rows?.[0];
    if(!headerRow)return;
    const headers=[...headerRow.cells];
    if(!headers.length)return;
    const storage=getTableColumnStorage(table.id);
    let colgroup=table.querySelector('colgroup[data-resizable="true"]');
    if(!colgroup){
      colgroup=document.createElement('colgroup');
      colgroup.dataset.resizable='true';
      table.prepend(colgroup);
    }
    while(colgroup.children.length<headers.length)colgroup.appendChild(document.createElement('col'));
    while(colgroup.children.length>headers.length)colgroup.removeChild(colgroup.lastElementChild);

    headers.forEach((header,index)=>{
      const key=getResizableColumnKey(header,index);
      const storedWidth=Number(storage[key]);
      const measuredWidth=Math.ceil(header.getBoundingClientRect().width)||Math.ceil(header.scrollWidth)||120;
      const minWidth=Math.max(index===0?44:88,Math.min(measuredWidth,160));
      const width=Math.max(Number.isFinite(storedWidth)&&storedWidth>0?storedWidth:measuredWidth,minWidth);
      colgroup.children[index].style.width=`${width}px`;
      header.style.width=`${width}px`;
      header.classList.add('tbl-resizable-head');
      let handle=header.querySelector('.tbl-resize-handle');
      if(!handle){
        handle=document.createElement('span');
        handle.className='tbl-resize-handle';
        header.appendChild(handle);
      }
      handle.onmousedown=event=>{
        event.preventDefault();
        event.stopPropagation();
        const startX=event.clientX;
        const startWidth=parseFloat(colgroup.children[index].style.width)||header.getBoundingClientRect().width||width;
        handle.classList.add('active');
        document.body.style.cursor='col-resize';
        document.body.style.userSelect='none';
        const onMove=moveEvent=>{
          const nextWidth=Math.max(minWidth,Math.round(startWidth+(moveEvent.clientX-startX)));
          colgroup.children[index].style.width=`${nextWidth}px`;
          header.style.width=`${nextWidth}px`;
          storage[key]=nextWidth;
          syncResizableTableWidth(table);
        };
        const onUp=()=>{
          handle.classList.remove('active');
          document.body.style.cursor='';
          document.body.style.userSelect='';
          persistTableResizeCache();
          window.removeEventListener('mousemove',onMove);
          window.removeEventListener('mouseup',onUp);
        };
        window.addEventListener('mousemove',onMove);
        window.addEventListener('mouseup',onUp);
      };
    });
    syncResizableTableWidth(table);
  });
}

