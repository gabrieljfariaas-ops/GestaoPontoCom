// ══════════════════════════════════
// DADOS DE DEMONSTRAÇÃO
// ══════════════════════════════════
function seedDemoData(){
  const DEMO_FIN_DATE='2026-04-15';
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth()+1).padStart(2,'0');

  usuarios = [
    {id:1, usuario:'admin', senha:'admin123', nome:'Administrador', perfil:'admin', cor:'#0d72b9', perms:ALL_PERMS, first_login:false},
    {id:2, usuario:'gestor', senha:'gestor123', nome:'Ana Gestora', perfil:'gestor', cor:'#7c3aed', perms:DEF_PERMS.gestor, first_login:false},
  ];
  especialistas = [
    {id:1, nome:'Carlos Silva', cargo:'Especialista Sênior', cor:'#0d72b9', email:'carlos@empresa.com', tel:'(11) 9 9999-1111', ativo:true},
    {id:2, nome:'Mariana Costa', cargo:'Consultora', cor:'#16a34a', email:'mariana@empresa.com', tel:'(11) 9 9999-2222', ativo:true},
    {id:3, nome:'Rafael Souza', cargo:'Analista', cor:'#d97706', email:'rafael@empresa.com', tel:'(11) 9 9999-3333', ativo:true},
  ];
  clientes = [
    {id:1, nome:'João Pereira', tel:'(71) 9 8888-0001', email:'joao@email.com', aniv:`${y}-${m}-15`,
      empresas:[{nome:'Pereira ME',esp_id:1,aux_id:2},{nome:'JP Holding',esp_id:2,aux_id:3}],
      esp_id1:1, esp_id2:2, status:'ativo', fase:2, obs:'Cliente desde 2022.'},
    {id:2, nome:'Maria Santos', tel:'(71) 9 8888-0002', email:'maria@email.com', aniv:`${y}-${m}-20`,
      empresas:[{nome:'Santos & Cia',esp_id:2,aux_id:null}],
      esp_id1:2, esp_id2:null, status:'ativo', fase:3, obs:''},
    {id:3, nome:'Pedro Alves', tel:'(71) 9 8888-0003', email:'pedro@email.com', aniv:'1985-03-10',
      empresas:[{nome:'Alves Investimentos',esp_id:1,aux_id:null},{nome:'PA Participações',esp_id:3,aux_id:2}],
      esp_id1:1, esp_id2:null, status:'ativo', fase:4, obs:''},
    {id:4, nome:'Fernanda Lima', tel:'(71) 9 8888-0004', email:'fern@email.com', aniv:'1990-07-22',
      empresas:[{nome:'Lima LTDA',esp_id:3,aux_id:null}],
      esp_id1:3, esp_id2:null, status:'prospecto', fase:1, obs:'Aguardando proposta.'},
    {id:5, nome:'Roberto Nunes', tel:'(71) 9 8888-0005', email:'rob@email.com', aniv:'1978-11-05',
      empresas:[{nome:'RN Comércio',esp_id:2,aux_id:1}],
      esp_id1:2, esp_id2:1, status:'ativo', fase:5, obs:''},
    {id:6, nome:'Grupo Atlas', tel:'(71) 9 8888-0006', email:'atlas@email.com', aniv:'1988-09-18',
      empresas:[{nome:'Atlas Participações',esp_id:1,aux_id:2},{nome:'Atlas Logística',esp_id:2,aux_id:3},{nome:'Atlas Serviços',esp_id:3,aux_id:1}],
      esp_id1:1, esp_id2:2, status:'ativo', fase:3, obs:'Cliente demo para recebimentos rateados por empresa.'},
  ];

  const addDays = (base, d) => { const dt = new Date(base); dt.setDate(dt.getDate()+d); return dt.toISOString().split('T')[0]; };
  const todayStr = today.toISOString().split('T')[0];

  contratos = [
    {id:1, cliente_id:1, categoria:'Consultoria Financeira', esp_id:1, esp_ids:[1,2], empresas_sel:['Pereira ME'], valor:12000, entrada:2000, parc:10, inicio:addDays(todayStr,-90), fim:addDays(todayStr,275), esp_div:6000},
    {id:2, cliente_id:2, categoria:'Planejamento Tributário', esp_id:2, esp_ids:[2], empresas_sel:['Santos & Cia'], valor:8400, entrada:0, parc:12, inicio:addDays(todayStr,-60), fim:addDays(todayStr,30), esp_div:8400},
    {id:3, cliente_id:3, categoria:'Gestão Patrimonial', esp_id:1, esp_ids:[1], empresas_sel:['Alves Investimentos'], valor:15000, entrada:3000, parc:6, inicio:addDays(todayStr,-180), fim:addDays(todayStr,-30), esp_div:15000},
    {id:4, cliente_id:5, categoria:'Consultoria Financeira', esp_id:3, esp_ids:[3], empresas_sel:['RN Comércio'], valor:6000, entrada:1000, parc:5, inicio:addDays(todayStr,-10), fim:addDays(todayStr,20), esp_div:6000},
    {id:5, cliente_id:6, categoria:'Consultoria Financeira', esp_id:1, esp_ids:[1,2,3], empresas_sel:['Atlas Participações','Atlas Logística','Atlas Serviços'], valor:9000, entrada:0, parc:3, inicio:addDays(todayStr,-15), fim:addDays(todayStr,75), esp_div:9000},
  ];

  parcelas = [];
  let pid = 1;
  contratos.forEach(ct => {
    const vlParcela = ((ct.valor - ct.entrada) / ct.parc).toFixed(2);
    for(let i=1;i<=ct.parc;i++){
      const venc = DEMO_FIN_DATE;
      const isPast = venc < todayStr;
      const isThisMonth = venc.startsWith(`${y}-${m}`);
      const status = isPast ? (Math.random()>0.2 ? 'pago' : 'atrasado') : (isThisMonth ? 'pendente' : 'pendente');
      parcelas.push({
        id:pid++,
        contrato_id:ct.id,
        cliente_id:ct.cliente_id,
        num:i,
        total:ct.parc,
        vencimento:venc,
        valor:parseFloat(vlParcela),
        status,
        valor_pago:status==='pago'?parseFloat(vlParcela):null,
        data_pagamento:status==='pago'?DEMO_FIN_DATE:null,
        obs:'',
        tipo_movimento:'recebimento'
      });
    }
  });

  parcelas = parcelas.filter(parcela=>parcela.contrato_id!==5);

  ['Atlas Participações','Atlas Logística','Atlas Serviços'].forEach((empresa,index)=>{
    parcelas.push({
      id:pid++,
      contrato_id:5,
      cliente_id:6,
      empresa,
      num:1,
      total:3,
      vencimento:DEMO_FIN_DATE,
      valor:1000,
      valor_pago:index===0?1000:null,
      data_pagamento:index===0?DEMO_FIN_DATE:null,
      status:index===0?'pago':index===1?'pendente':'atrasado',
      obs:`Recebimento rateado da empresa ${empresa}.`,
      tipo_movimento:'recebimento'
    });
  });

  parcelas.push(
    {
      id:pid++,
      contrato_id:null,
      cliente_id:null,
      referencia_nome:'Fornecedor Sistema ERP',
      empresa:'Atlas Participações',
      tipo_movimento:'pagamento',
      centro_custo_id:1,
      centro_custo:'Despesa Administrativa',
      plano_conta_id:1,
      categoria:'Sistema',
      num:1,
      total:1,
      vencimento:DEMO_FIN_DATE,
      valor:389.9,
      valor_pago:389.9,
      data_pagamento:DEMO_FIN_DATE,
      status:'pago',
      obs:'Licença mensal do ERP financeiro.',
      forma_pgto:'pix',
      is_entrada:false,
      grupo_id:null
    },
    {
      id:pid++,
      contrato_id:null,
      cliente_id:null,
      referencia_nome:'Agência Tráfego Alfa',
      empresa:'Atlas Logística',
      tipo_movimento:'pagamento',
      centro_custo_id:2,
      centro_custo:'Comercial',
      plano_conta_id:3,
      categoria:'Tráfego Pago',
      num:1,
      total:1,
      vencimento:DEMO_FIN_DATE,
      valor:1250,
      valor_pago:null,
      data_pagamento:null,
      status:'pendente',
      obs:'Campanha de geração de leads do mês.',
      forma_pgto:'boleto',
      is_entrada:false,
      grupo_id:null
    },
    {
      id:pid++,
      contrato_id:null,
      cliente_id:null,
      referencia_nome:'Pró-labore Diretoria',
      empresa:'Atlas Serviços',
      tipo_movimento:'pagamento',
      centro_custo_id:3,
      centro_custo:'Pessoal',
      plano_conta_id:4,
      categoria:'Pró-Labore',
      num:1,
      total:1,
      vencimento:DEMO_FIN_DATE,
      valor:3200,
      valor_pago:null,
      data_pagamento:null,
      status:'atrasado',
      obs:'Retirada mensal da diretoria.',
      forma_pgto:'transferencia',
      is_entrada:false,
      grupo_id:null
    },
    {
      id:pid++,
      contrato_id:null,
      cliente_id:null,
      referencia_nome:'Papelaria Centro',
      empresa:'Atlas Participações',
      tipo_movimento:'pagamento',
      centro_custo_id:1,
      centro_custo:'Despesa Administrativa',
      plano_conta_id:2,
      categoria:'Material de Escritório',
      num:1,
      total:1,
      vencimento:DEMO_FIN_DATE,
      valor:214.35,
      valor_pago:214.35,
      data_pagamento:DEMO_FIN_DATE,
      status:'pago',
      obs:'Compra emergencial de materiais para operação.',
      forma_pgto:'cartao',
      is_entrada:false,
      grupo_id:null
    }
  );

  tarefas = [
    {id:1, titulo:'Enviar relatório mensal', cliente_id:1, responsavel_id:1, prioridade:'alta', status:'pendente', previsao:addDays(todayStr,3), criado_em:new Date().toISOString(), descricao:'Relatório de performance do portfólio.'},
    {id:2, titulo:'Reunião de alinhamento', cliente_id:2, responsavel_id:2, prioridade:'media', status:'em_andamento', previsao:addDays(todayStr,7), criado_em:new Date().toISOString(), descricao:''},
    {id:3, titulo:'Revisar declaração de IR', cliente_id:3, responsavel_id:1, prioridade:'alta', status:'concluida', previsao:addDays(todayStr,-5), data_conclusao:addDays(todayStr,-3), criado_em:new Date().toISOString(), descricao:''},
    {id:4, titulo:'Elaborar proposta comercial', cliente_id:4, responsavel_id:3, prioridade:'media', status:'pendente', previsao:addDays(todayStr,5), criado_em:new Date().toISOString(), descricao:'Proposta para Fernanda Lima.'},
    {id:5, titulo:'Análise de investimentos', cliente_id:5, responsavel_id:2, prioridade:'baixa', status:'pendente', previsao:addDays(todayStr,14), criado_em:new Date().toISOString(), descricao:''},
  ];

  tiposProduto = [
    {id:1, nome:'Consultoria Financeira', descricao:'Planejamento e análise financeira', ativo:true},
    {id:2, nome:'Planejamento Tributário', descricao:'Otimização fiscal', ativo:true},
    {id:3, nome:'Gestão Patrimonial', descricao:'Administração de patrimônio', ativo:true},
    {id:4, nome:'Mentoria Empresarial', descricao:'Suporte estratégico para empresas', ativo:false},
  ];

  centrosCusto = [
    {id:1,nome:'Despesa Administrativa',descricao:'Custos fixos administrativos e operacionais',ativo:true},
    {id:2,nome:'Comercial',descricao:'Investimentos e despesas comerciais',ativo:true},
    {id:3,nome:'Pessoal',descricao:'Folha, pró-labore e encargos',ativo:true},
  ];

  planosConta = [
    {id:1, centro_custo_id:1, nome:'Sistema', descricao:'Licenças, assinaturas e softwares internos', ativo:true},
    {id:2, centro_custo_id:1, nome:'Material de Escritório', descricao:'Insumos e materiais operacionais', ativo:true},
    {id:3, centro_custo_id:2, nome:'Tráfego Pago', descricao:'Investimento em campanhas e anúncios', ativo:true},
    {id:4, centro_custo_id:3, nome:'Pró-Labore', descricao:'Retirada mensal dos sócios', ativo:true},
  ];
}

