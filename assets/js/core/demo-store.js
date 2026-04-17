// ══════════════════════════════════
// CLIENTE SUPABASE
// ══════════════════════════════════

const SUPABASE_URL = 'https://fzhjfyrdiifyagzdsavd.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_C2DCXC_Q8qB4FEFi8pyCLA_XLP5gGEH';

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});

function normalizeUserRow(row){
  return {
    ...row,
    usuario: row.email || '',
    senha: '',
    perms: Array.isArray(row.perms) ? row.perms : [],
    first_login: Boolean(row.first_login)
  };
}

function sortById(list=[]){
  return [...list].sort((a,b)=>Number(a?.id||0)-Number(b?.id||0));
}

function indexById(list=[]){
  return new Map(list.map(item=>[Number(item.id),item]));
}

function normalizeEspecialistaRow(row){
  return {
    ...row,
    tel: row.telefone || row.tel || ''
  };
}

function normalizeClienteRow(row, empresasRows=[], sociosRows=[]){
  return {
    ...row,
    tel: row.telefone || row.tel || '',
    cpf: row.cpf_cnpj || row.cpf || '',
    aniv: row.aniversario || row.aniv || null,
    obs: row.observacoes || row.obs || '',
    empresas: sortById(empresasRows).map(empresa=>({
      id: empresa.id,
      nome: empresa.nome,
      esp_id: empresa.esp_id || null,
      aux_id: empresa.aux_id || null,
      tipo_id: empresa.tipo_id || null,
      ordem: empresa.ordem || 0
    })),
    socios: sortById(sociosRows).map(socio=>({
      id: socio.id,
      nome: socio.nome,
      cpf: socio.cpf || '',
      participacao: socio.participacao || null,
      aniv: socio.aniversario || socio.aniv || null
    }))
  };
}

function buildContratoDivisoesMap(contratoEspecialistasRows=[], contratoDivisoesRows=[]){
  const divisoesPorContratoEspecialista = contratoDivisoesRows.reduce((acc,row)=>{
    const key = Number(row.contrato_especialista_id);
    if(!acc[key]) acc[key] = [];
    acc[key].push({
      nome: row.empresa_nome,
      tipo_id: row.tipo_id || null,
      papel: row.papel || 'Especialista',
      valor: Number(row.valor || 0)
    });
    return acc;
  },{});

  return contratoEspecialistasRows.reduce((acc,row)=>{
    const contratoId = Number(row.contrato_id);
    if(!acc[contratoId]) acc[contratoId] = [];
    acc[contratoId].push({
      esp_id: Number(row.especialista_id),
      valor: Number(row.valor || 0),
      empresas: divisoesPorContratoEspecialista[Number(row.id)] || []
    });
    return acc;
  },{});
}

function normalizeContratoRow(row, divisoesPorContrato={}, clientesMap=new Map()){
  const espDivs = sortById(divisoesPorContrato[Number(row.id)] || []).map(item=>({
    ...item,
    empresas: (item.empresas || []).map(empresa=>({ ...empresa }))
  }));
  const empresasSel = [...new Set(espDivs.flatMap(item=>(item.empresas||[]).map(empresa=>empresa.nome)).filter(Boolean))];
  const cliente = clientesMap.get(Number(row.cliente_id));
  return {
    ...row,
    esp_id: espDivs[0]?.esp_id || null,
    esp_ids: espDivs.map(item=>item.esp_id),
    empresa: empresasSel[0] || cliente?.empresas?.[0]?.nome || null,
    empresas_sel: empresasSel,
    parc: Number(row.parcelas_qtd || row.parc || 0),
    dur_meses: row.duracao_meses || row.dur_meses || null,
    esp_div: Number(espDivs[0]?.valor || row.valor || 0),
    esp_divs: espDivs,
    pdf_contrato: row.pdf_nome ? {
      nome: row.pdf_nome,
      tipo: row.pdf_tipo || 'application/pdf',
      tamanho: row.pdf_tamanho || 0,
      data_url: row.pdf_url || null
    } : null
  };
}

function normalizeParcelaRow(row, clientesMap=new Map(), centrosMap=new Map(), planosMap=new Map()){
  const plano = row.plano_conta_id ? planosMap.get(Number(row.plano_conta_id)) : null;
  const centro = row.centro_custo_id ? centrosMap.get(Number(row.centro_custo_id)) : null;
  const cliente = row.cliente_id ? clientesMap.get(Number(row.cliente_id)) : null;
  return {
    ...row,
    contrato_id: row.contrato_id ? Number(row.contrato_id) : null,
    cliente_id: row.cliente_id ? Number(row.cliente_id) : null,
    centro_custo_id: row.centro_custo_id ? Number(row.centro_custo_id) : null,
    plano_conta_id: row.plano_conta_id ? Number(row.plano_conta_id) : null,
    grupo_id: row.grupo_id ? Number(row.grupo_id) : null,
    parcial_origem_id: row.parcial_origem_id ? Number(row.parcial_origem_id) : null,
    empresa_nomes: Array.isArray(row.empresa_nomes) ? row.empresa_nomes : (row.empresa ? [row.empresa] : []),
    centro_custo: centro?.nome || row.centro_custo || null,
    obs: row.observacoes || row.obs || '',
    cliente_nome: cliente?.nome || null,
    categoria: row.categoria || plano?.nome || row.categoria || null
  };
}

function buildTarefaComentariosMap(comentariosRows=[], imagensRows=[]){
  const imagensPorComentario = imagensRows.reduce((acc,row)=>{
    const key = Number(row.comentario_id);
    if(!acc[key]) acc[key] = [];
    acc[key].push({ id: row.id, url: row.url, ordem: row.ordem || 0 });
    return acc;
  },{});

  const comentariosPorTarefa = comentariosRows.reduce((acc,row)=>{
    const tarefaId = Number(row.tarefa_id);
    if(!acc[tarefaId]) acc[tarefaId] = [];
    acc[tarefaId].push({
      id: row.id,
      autor: row.autor_nome || 'Sistema',
      cor: row.autor_cor || '#999999',
      hora: row.criado_em || null,
      texto: row.texto || '',
      imagens: sortById(imagensPorComentario[Number(row.id)] || []).sort((a,b)=>Number(a.ordem||0)-Number(b.ordem||0)).map(item=>item.url)
    });
    return acc;
  },{});

  return comentariosPorTarefa;
}

function buildTarefaHistoricoMap(historicoRows=[]){
  const historicoPorTarefa = historicoRows.reduce((acc,row)=>{
    const tarefaId = Number(row.tarefa_id);
    if(!acc[tarefaId]) acc[tarefaId] = [];
    acc[tarefaId].push({
      id: row.id,
      campo: row.campo,
      autor: row.autor_nome || 'Sistema',
      dataHora: row.criado_em || null,
      de: row.valor_anterior || null,
      para: row.valor_novo || null
    });
    return acc;
  },{});

  Object.keys(historicoPorTarefa).forEach(key=>{
    historicoPorTarefa[key] = sortById(historicoPorTarefa[key]).reverse();
  });

  return historicoPorTarefa;
}

function normalizeTarefaRow(row, historicoPorTarefa={}, comentariosPorTarefa={}){
  return {
    ...row,
    empresa_nomes: Array.isArray(row.empresa_nomes) ? row.empresa_nomes : [],
    previsao: row.previsao_conclusao || row.previsao || null,
    atualizado_em: row.updated_at || row.atualizado_em || null,
    historico: historicoPorTarefa[Number(row.id)] || [],
    comentarios: comentariosPorTarefa[Number(row.id)] || []
  };
}

function isMissingSupabaseRelationError(error, relationName=''){
  const message = String(error?.message || '').toLowerCase();
  const relation = String(relationName || '').toLowerCase();
  return relation && message.includes(relation) && (message.includes('does not exist') || message.includes('could not find the table'));
}

async function fetchTable(table, orderColumn='id'){
  let query = sb.from(table).select('*');
  if(orderColumn) query = query.order(orderColumn, { ascending: true });
  const { data, error } = await query;
  if(error) throw error;
  return data || [];
}

async function fetchOptionalTable(table, orderColumn='id'){
  try{
    return await fetchTable(table, orderColumn);
  }catch(error){
    if(isMissingSupabaseRelationError(error, table))return[];
    throw error;
  }
}

async function fetchCurrentSessionUser(){
  const { data, error } = await sb.auth.getSession();
  if(error) throw error;
  const session = data?.session;
  if(!session?.user) return null;
  const { data: userRow, error: userError } = await sb.from('usuarios').select('*').eq('auth_id', session.user.id).maybeSingle();
  if(userError) throw userError;
  if(!userRow || userRow.ativo===false) return null;
  return normalizeUserRow(userRow);
}

async function loadAppData(){
  const [
    usuariosRows,
    especialistasRows,
    clientesRows,
    empresasRows,
    sociosRows,
    contratosRows,
    contratoEspecialistasRows,
    contratoDivisoesRows,
    parcelasRows,
    tarefasRows,
    tarefaEmpresasRows,
    tarefaComentariosRows,
    tarefaComentarioImagensRows,
    tarefaHistoricoRows,
    tiposProdutoRows,
    centrosCustoRows,
    planosContaRows
  ] = await Promise.all([
    fetchTable('usuarios'),
    fetchTable('especialistas'),
    fetchTable('clientes'),
    fetchTable('empresas'),
    fetchTable('socios'),
    fetchTable('contratos'),
    fetchTable('contrato_especialistas'),
    fetchTable('contrato_divisoes'),
    fetchTable('parcelas'),
    fetchTable('tarefas'),
    fetchOptionalTable('tarefa_empresas'),
    fetchTable('tarefa_comentarios'),
    fetchTable('tarefa_comentario_imagens'),
    fetchTable('tarefa_historico'),
    fetchTable('tipos_produto'),
    fetchTable('centros_custo'),
    fetchTable('planos_conta')
  ]);

  usuarios = sortById(usuariosRows.map(normalizeUserRow));
  especialistas = sortById(especialistasRows.map(normalizeEspecialistaRow));
  tiposProduto = sortById(tiposProdutoRows);
  centrosCusto = sortById(centrosCustoRows);
  planosConta = sortById(planosContaRows);

  const empresasPorCliente = empresasRows.reduce((acc,row)=>{
    const key = Number(row.cliente_id);
    if(!acc[key]) acc[key] = [];
    acc[key].push(row);
    return acc;
  },{});
  const sociosPorCliente = sociosRows.reduce((acc,row)=>{
    const key = Number(row.cliente_id);
    if(!acc[key]) acc[key] = [];
    acc[key].push(row);
    return acc;
  },{});

  clientes = sortById(clientesRows.map(row=>normalizeClienteRow(row, empresasPorCliente[Number(row.id)] || [], sociosPorCliente[Number(row.id)] || [])));

  const clientesMap = indexById(clientes);
  const centrosMap = indexById(centrosCusto);
  const planosMap = indexById(planosConta);
  const divisoesPorContrato = buildContratoDivisoesMap(contratoEspecialistasRows, contratoDivisoesRows);
  const comentariosPorTarefa = buildTarefaComentariosMap(tarefaComentariosRows, tarefaComentarioImagensRows);
  const historicoPorTarefa = buildTarefaHistoricoMap(tarefaHistoricoRows);
  const empresasPorTarefa = tarefaEmpresasRows.reduce((acc,row)=>{
    const tarefaId = Number(row.tarefa_id);
    if(!acc[tarefaId]) acc[tarefaId] = [];
    acc[tarefaId].push(row);
    return acc;
  },{});

  contratos = sortById(contratosRows.map(row=>normalizeContratoRow(row, divisoesPorContrato, clientesMap)));
  parcelas = sortById(parcelasRows.map(row=>normalizeParcelaRow(row, clientesMap, centrosMap, planosMap)));
  tarefas = sortById(tarefasRows.map(row=>normalizeTarefaRow({
    ...row,
    empresa_nomes: sortById(empresasPorTarefa[Number(row.id)] || []).sort((a,b)=>Number(a.ordem||0)-Number(b.ordem||0)).map(item=>item.empresa_nome)
  }, historicoPorTarefa, comentariosPorTarefa)));
}

function syncCurrentUserCache(user){
  if(!user) return;
  const normalized = normalizeUserRow(user);
  const index = usuarios.findIndex(item=>item.id===normalized.id);
  if(index>=0) usuarios[index] = { ...usuarios[index], ...normalized };
  else usuarios.push(normalized);
}

