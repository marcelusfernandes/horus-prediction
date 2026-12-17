const $=id=>document.getElementById(id);
const criar=(tag,texto,raiz,classe='')=>{
  const n=document.createElement(tag); n.textContent=texto; n.className=classe; raiz.append(n);return n;
};
let controle,restam,linhas=[],artigo,terminou=false;
const dinheiro=v=>'US$ '+v.toFixed(6).replace('.',',');
function estimar(){
  const n=+$('quantidade').value*+$('turnos').value;
  $('previsto').textContent='Até '+n+' decisões · reserva de US$ '+(n*.03).toFixed(2).replace('.',',');
}
function saldo(d){
  restam=d.restam;
  $('saldo').textContent='Restam '+restam+' de 20 decisões. Custo confirmado de '+dinheiro(d.gasto)+' no limite de US$ 0,60.';
}
function autenticar(d){
  $('senha').required=false;$('senha').value='';$('acesso').hidden=true;$('sair').hidden=false;saldo(d);
}
async function enviar(url,dados={},signal){
  const r=await fetch('/api/'+url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(dados),signal});
  if(!r.ok){
    if(r.status===401){$('acesso').hidden=false;$('senha').required=true;$('sair').hidden=true;}
    throw Error((await r.json()).erro);
  }
  return r;
}
$('exemplo').onclick=()=>{
  $('url').value='https://www.iana.org/';
  $('tarefa').value='Encontre a página de serviços de nomes de domínio e descubra onde a zona raiz fica na hierarquia DNS.';
};
$('sair').onclick=async()=>{try{await enviar('sair');}finally{location.reload();}};
$('quantidade').onchange=$('turnos').onchange=estimar;estimar();
enviar('saldo').then(r=>r.json()).then(autenticar).catch(()=>{});
function mostrar(e){
  if(e.restam!==undefined)saldo(e);
  if(e.tipo==='andamento'){$('status').textContent='Participante '+e.id+' · '+e.texto;return;}
  linhas.push(e);
  if(e.tipo==='pessoa'){
    artigo=criar('article','',$('visitas'));
    criar('h3','Participante '+e.id+' · '+e.regiao,artigo);
    criar('p',e.perfil,artigo);
  }
  if(e.tipo==='origem')criar('p','Site da visita · '+e.origem,artigo);
  if(e.tipo==='passo'){
    const div=criar('div','',artigo,'passo');
    criar('strong','Decisão '+e.numero+' · '+(e.rotulo||(e.acao==='FIM'?'Concluir':'Desistir')),div);
    const p=criar('p','',div);
    const a=criar('a',e.titulo,p);a.href=e.url;a.rel='noopener noreferrer';a.target='_blank';
    criar('p','Percepção · '+e.percepcao,div);
    criar('p','Dúvida ou expectativa · '+e.duvida,div);
    criar('p',(e.confirmado?'Trecho encontrado':'Trecho não confirmado')+' · “'+e.evidencia+'”',div);
    const det=criar('details','',div);
    criar('summary','Texto e opções enviados ao modelo',det);
    criar('p',e.observacao,det);criar('p','Links · '+(e.opcoes.join(' / ')||'Nenhum'),det);
    criar('p',e.modelo+' · '+e.provedor+' · '+dinheiro(e.custo),det);
  }
  if(e.tipo==='visita')criar('p','Página aberta · '+e.titulo,artigo);
  if(e.tipo==='fim')criar('p',e.motivo,artigo,'fim');
  if(e.tipo==='erro')throw Error(e.texto);
  if(e.tipo==='concluido'){
    terminou=true;
    const fins=linhas.filter(x=>x.tipo==='fim'),passos=linhas.filter(x=>x.tipo==='passo');
    const ok=fins.filter(x=>x.motivo==='Objetivo indicado com evidência').length;
    $('status').textContent='Estudo encerrado · '+ok+' de '+fins.length+' com objetivo indicado e trecho confirmado · '+passos.length+' decisões · '+dinheiro(passos.reduce((v,p)=>v+p.custo,0));
    $('resumo').textContent='As percepções são simuladas. A confirmação verifica se o trecho existe na página. Confira se ele responde à tarefa.';
  }
}
function lista(id){return $(id).value.split(/[\n|]+/).map(x=>x.trim()).filter(Boolean).join('|');}
$('form').onsubmit=async ev=>{
  ev.preventDefault();
  if(controle)return;
  $('erro').textContent='';
  let url=$('url').value.trim();
  if(!url.includes('://'))url='https://'+url;
  const d={url,tarefa:$('tarefa').value.trim(),perfis:lista('perfis'),regioes:lista('regioes'),quantidade:+$('quantidade').value,turnos:+$('turnos').value};
  controle=new AbortController();
  const signal=controle.signal;
  $('campos').disabled=true;$('sair').disabled=true;
  let iniciou=false;
  try{
    if(!$('acesso').hidden) autenticar(await (await enviar('entrar',{senha:$('senha').value},signal)).json());
    const r=await enviar('estudo',d,signal);
    iniciou=true;terminou=false;linhas=[{tipo:'configuracao',...d,url:url.split(/[?#]/)[0]}];
    $('visitas').replaceChildren();$('relatorio').hidden=false;$('parar').hidden=false;$('baixar').hidden=true;
    $('status').textContent='Abrindo a página…';$('resumo').textContent=d.tarefa;
    $('relatorio').focus();$('relatorio').scrollIntoView({block:'start'});
    const leitor=r.body.pipeThrough(new TextDecoderStream()).getReader();
    let texto='';
    while(true){
      const {done,value}=await leitor.read();if(done)break;
      const eventos=(texto+value).split('\n');texto=eventos.pop();
      for(const linha of eventos)if(linha)mostrar(JSON.parse(linha));
    }
    if(!terminou)throw Error('Conexão interrompida. O relatório é parcial.');
  }catch(e){
    const msg=signal.aborted?'Estudo interrompido. Uma chamada em andamento pode gerar custo.':e.message;
    $(iniciou?'status':'erro').textContent=msg;
    if(iniciou)enviar('saldo').then(r=>r.json()).then(saldo).catch(()=>{});
  }finally{
    $('campos').disabled=false;$('sair').disabled=false;controle=null;
    $('parar').hidden=true;$('baixar').hidden=!linhas.length;
  }
};
$('parar').onclick=()=>controle?.abort();
$('baixar').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['Horus · Gemini 4 Carbon via OpenRouter\n'+linhas[0].url+'\n'+linhas[0].tarefa+'\n\n'+$('status').innerText+'\n'+$('resumo').innerText+'\n\n'+$('visitas').innerText+'\n\nRegistro das decisões\n'+JSON.stringify(linhas,null,2)],{type:'text/plain;charset=utf-8'}));
  a.download='horus-estudo.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};
