// ══════════════════════════════════
// HELPERS
// ══════════════════════════════════
function popEsp(id,withEmpty=true){document.getElementById(id).innerHTML=(withEmpty?'<option value="">— Nenhum —</option>':'')+especialistas.map(e=>`<option value="${e.id}">${e.nome}</option>`).join('');}
function popCliente(id){document.getElementById(id).innerHTML='<option value="">— Selecione —</option>'+clientes.map(c=>`<option value="${c.id}">${c.nome}</option>`).join('');}

