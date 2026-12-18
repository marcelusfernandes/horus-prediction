// O canal só existe na origem do Horus indicada pelo servidor no manifesto.
const el=id=>document.getElementById(id);
let estado=null;
function limpar(){
  estado=null;el('aplicar').hidden=true;el('aplicar').dataset.indice='';
}
for(const id of ['url','tela','botoes'])el(id).addEventListener('input',limpar);
for(const id of ['parar','encerrar','iniciar'])el(id).addEventListener('click',limpar);
el('importar').hidden=false;
async function pedir(acao){
  if(el('ponte').hidden||!el('aceite').checked)return;
  const convite=el('abrir').href;
  const botao=el(acao==='ler'?'importar':'aplicar');
  if(botao.disabled||el('decidir').disabled)return;
  botao.disabled=true;
  try{
    const r=await chrome.runtime.sendMessage({acao,convite,estado,indice:Number(el('aplicar').dataset.indice)});
    if(el('ponte').hidden||el('abrir').href!==convite)return;
    if(r?.excesso){
      limpar();
      el('aviso').textContent='Há mais de 24 opções visíveis. Informe manualmente até 24 opções e identifique as linhas dos botões repetidos.';
      return;
    }
    if(!r?.ok)throw Error();
    if(acao==='ler'){
      limpar();
      el('tela').value=r.texto;
      el('botoes').value=r.opcoes.join('\n');
      el('semOpcoes').checked=false;
      estado={chave:r.chave,aba:r.aba,documento:r.documento};
      el('aviso').textContent='Confira a amostra de texto e os botões antes de pedir uma decisão.';
    }else{
      limpar();
      el('aviso').textContent='Clique enviado. Confira a aba do Exlab antes de importar a próxima tela.';
    }
  }catch{
    limpar();
    el('aviso').textContent='Não foi possível confirmar o protótipo e o botão. Confira se há uma única aba do convite com a tarefa aberta e importe a tela novamente.';
  }finally{botao.disabled=false;}
}
el('importar').onclick=e=>e.isTrusted&&pedir('ler');
el('aplicar').onclick=e=>e.isTrusted&&pedir('clicar');
new MutationObserver(()=>{
  el('aplicar').hidden=!estado||!el('aplicar').dataset.indice||el('ponte').hidden;
}).observe(el('aplicar'),{attributes:true,attributeFilter:['data-indice']});

let tokenVisual;
const ponte=document.getElementById('canalVisual');
if(ponte){
  el('disponivel').hidden=false;
  el('visual').checked=true;
  el('visual').dispatchEvent(new Event('change'));
  const responder=d=>ponte.dispatchEvent(new CustomEvent('resposta',{detail:JSON.stringify(d)}));
  chrome.runtime.onMessage.addListener(m=>{
    if(m.token===tokenVisual)responder({tipo:m.tipo});
  });
  ponte.addEventListener('pedido',async e=>{
    const {acao,chave,i,id}=JSON.parse(e.detail);
    if(!['armar','foto','executar','fim'].includes(acao))return;
    if(acao!=='fim'&&(!el('aceite').checked||!el('visual').checked))return;
    try{
      const r=await chrome.runtime.sendMessage({acao,chave,i,token:tokenVisual,convite:el('abrir').href});
      if(acao==='armar')tokenVisual=r.token;
      responder({id,...r,token:undefined});
    }catch{responder({id,erro:true});}
  });
}
