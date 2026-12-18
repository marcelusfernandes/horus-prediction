const $=id=>document.getElementById(id);
const criar=(tag,texto,raiz,classe='')=>{
  const n=document.createElement(tag); n.textContent=texto; n.className=classe; raiz.append(n);return n;
};
let controle,restam,linhas=[],terminou=false;
const artigos=new Map(),finalizados=new Set(),turnosVistos=new Set(),resultadosVistos=new Set();
let convite,ocultar=texto=>texto;
const dinheiro=v=>'US$ '+v.toFixed(6).replace('.',',');
const falhaTecnica='Interrompido · ';
const contagem=(n,singular,plural)=>n+' '+(n===1?singular:plural);
function conviteExlab(valor){
  let url;
  try{url=new URL(valor);}catch{return null;}
  const [,rota,id]=url.pathname.split('/');
  return /^(www\.)?exlab\.tech\.?$/i.test(url.hostname)&&/^(t|%74)$/i.test(rota)&&id!==undefined ? {id} : null;
}
function ocultarConvite(id){
  const formas=new Set(id?[id]:[]);
  if(id){
    try{
      const original=decodeURIComponent(id);
      formas.add(original);formas.add(encodeURIComponent(original));
    }catch{/* O identificador pode conter um escape inválido. */}
  }
  const literais=[...formas].map(forma=>forma.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const url=/(https?:\/\/(?:www\.)?exlab\.tech\.?(?::\d+)?\/(?:t|%74)\/)(?!\[convite oculto\])[^\s<>"'“”]+/;
  const idLiteral=literais.length ? '|(?<![\\w-])(?:'+literais.join('|')+')(?![\\w-])' : '';
  const segredo=new RegExp(url.source+idLiteral,'gi');
  return texto=>texto.replace(segredo,(_,prefixo)=>(prefixo||'')+'[convite oculto]');
}
function protegerLinha(linha){
  const {tipo,acao,...dados}=linha;
  const proteger=valor=>typeof valor==='string'?ocultar(valor):Array.isArray(valor)?valor.map(proteger):
    valor&&typeof valor==='object'?Object.fromEntries(Object.entries(valor).map(([k,v])=>[k,proteger(v)])):valor;
  return {tipo,acao,...Object.fromEntries(Object.entries(dados).map(([campo,valor])=>
    [campo,Array.isArray(valor)?valor.map(proteger):proteger(valor)]))};
}
const ajudaAuto=$('ajudaDigital').textContent;
$('modoDigital').onchange=()=>{
  const auto=$('modoDigital').value==='auto';
  $('faixaManual').hidden=auto;
  $('ajudaDigital').textContent=auto?ajudaAuto:'A faixa manual prevalece sobre todas as descrições. Para fixar o nível, escolha o mesmo nos dois campos.';
  $('aceite').checked=false;
};
function ajustarFaixa(evento){
  const min=$('digitalMin'),max=$('digitalMax');
  if(min.selectedIndex>max.selectedIndex){
    if(evento.target===min)max.selectedIndex=min.selectedIndex;
    else min.selectedIndex=max.selectedIndex;
  }
  $('aceite').checked=false;
}
$('digitalMin').onchange=$('digitalMax').onchange=ajustarFaixa;
function estimar(){
  const n=+$('quantidade').value*+$('turnos').value;
  $('previsto').textContent='Até '+n+' decisões · '+2*n+' chamadas · reserva de US$ '+(n*.06).toFixed(2).replace('.',',');
}
function saldo(d){
  restam=d.restam;
  $('usarSaldo').hidden=!d.extras;
  if(d.extras)$('textoSaldo').textContent='Autorizar este novo lote com a sobra do orçamento de US$ 1,86. Até '+d.extras+' chamadas disponíveis a US$ 0,03 cada, sem recarga. Confira a reserva ao lado do botão.';

  $('saldo').textContent='Disponíveis para o estudo · '+Math.floor((d.extras||restam)/2)+' decisões ('+(d.extras||restam)+' chamadas). Custo confirmado de '+dinheiro(d.gasto)+' no limite de US$ '+((d.limite||20)*.03).toFixed(2).replace('.',',')+'.';
}
function autenticar(d){
  $('senha').required=false;$('senha').value='';$('acesso').hidden=true;$('sair').hidden=false;saldo(d);
}
async function enviar(url,dados={},signal){
  const r=await fetch('/api/'+url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(dados),signal});
  if(!r.ok){
    if(r.status===401){$('acesso').hidden=false;$('senha').required=true;$('sair').hidden=true;}
    const resposta=await r.json().catch(()=>null);
    throw Object.assign(Error(resposta?.erro||'Falha ao consultar o servidor (HTTP '+r.status+').'),{status:r.status});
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
function custosParciais(eventos){
  return eventos.filter(e=>e.tipo==='consumo'&&!eventos.some(t=>t.tipo==='passo'&&e.id===t.id&&e.numero===t.numero))
    .reduce((total,e)=>total+e.custo,0);
}
// Mede a interseção das janelas de navegação, sem incluir a abertura
// do navegador ou a espera final pela confirmação do Exlab.
function simultaneidade(eventos){
  const inicios=new Map(),intervalos=[];
  for(const e of eventos){
    if(e.tipo!=='navegacao'||!Number.isFinite(e.loteMs))continue;
    if(e.fase==='inicio')inicios.set(e.id,e.loteMs);
    if(e.fase==='fim'&&inicios.has(e.id)){
      const inicio=inicios.get(e.id);
      if(e.loteMs>inicio)intervalos.push({id:e.id,inicio,fim:e.loteMs});
      inicios.delete(e.id);
    }
  }
  if(!intervalos.length)return;
  const pontos=[...new Set(intervalos.flatMap(t=>[t.inicio,t.fim]))].sort((a,b)=>a-b);
  let pico=0,duracaoMs=0;
  for(let i=1;i<pontos.length;i++){
    const n=intervalos.filter(t=>t.inicio<=pontos[i-1]&&t.fim>=pontos[i]).length;
    if(n>pico){pico=n;duracaoMs=0;}
    if(n===pico)duracaoMs+=pontos[i]-pontos[i-1];
  }
  return {pico,duracaoMs,intervalos};
}
function resumir(erroFluxo='',cancelado=false){
  const porPessoa=new Map();
  let decisoes=0,custo=0;
  for(const e of linhas){
    if(!['pessoa','passo','fim'].includes(e.tipo))continue;
    if(!porPessoa.has(e.id))porPessoa.set(e.id,{decisoes:0,motivo:''});
    const pessoa=porPessoa.get(e.id);
    if(e.tipo==='passo'){
      pessoa.decisoes++;decisoes++;custo+=e.custo;
    }else if(e.tipo==='fim')pessoa.motivo=e.motivo;
  }
  custo+=custosParciais(linhas);
  const pessoas=[...porPessoa.values()];
  const semDecisoes=pessoas.filter(p=>!p.decisoes).length;
  const naoIniciados=Math.max(0,linhas[0].quantidade-pessoas.length)+semDecisoes;
  const avaliaveis=pessoas.filter(p=>p.decisoes&&p.motivo&&!p.motivo.startsWith(falhaTecnica));
  const interrompidos=pessoas.length-semDecisoes-avaliaveis.length;
  const ok=avaliaveis.filter(p=>p.motivo==='Objetivo indicado com evidência').length;
  const parcial=erroFluxo||interrompidos||naoIniciados;
  const estado=!decisoes?'A simulação não começou':parcial?'Estudo parcial':'Estudo encerrado';
  const observado=avaliaveis.filter(p=>p.motivo==='Alteração observada pelo operador no protótipo').length;
  const registrados=linhas.filter(e=>e.tipo==='fim'&&e.metricas?.resultado==='success').length;
  const resultado=linhas[0].exlab?registrados+' de '+linhas[0].quantidade+' com sucesso registrado pelo Exlab':linhas[0].visual?(avaliaveis.length?'Confira o resultado indicado pelo modelo':'Nenhum resultado avaliável'):observado?'Alteração observada pelo operador no protótipo':avaliaveis.length?ok+' de '+avaliaveis.length+' com objetivo indicado e trecho confirmado':'Nenhum resultado avaliável';
  $('status').textContent=[estado,contagem(naoIniciados,'não iniciado','não iniciados'),
    contagem(interrompidos,'interrompido','interrompidos'),contagem(avaliaveis.length,'avaliável','avaliáveis'),
    resultado,contagem(decisoes,'decisão','decisões'),dinheiro(custo)+(custosParciais(linhas)?' incluindo chamadas sem decisão':' em decisões registradas')].join(' · ');
  const motivos=pessoas.filter(p=>p.motivo.startsWith(falhaTecnica)).map(p=>p.motivo.slice(falhaTecnica.length));
  if(erroFluxo&&!cancelado)motivos.push(erroFluxo);
  const detalhes=[];
  const paralelo=simultaneidade(linhas);
  if(paralelo)detalhes.push('Pico de '+contagem(paralelo.pico,'sessão ativa','sessões simultâneas')+' por '+(paralelo.duracaoMs/1000).toLocaleString('pt-BR')+' s.');
  if(motivos.length)detalhes.push('Bloqueio técnico · '+ocultar([...new Set(motivos)].join(' · ')));
  if(cancelado)detalhes.push(erroFluxo);
  if(!decisoes)detalhes.push('Nenhuma decisão de participante foi registrada.');
  else if(!linhas[0].exlab)detalhes.push('As percepções são simuladas. A confirmação verifica se o trecho existe na página. Confira se ele responde à tarefa.');
  if(linhas[0].exlab)detalhes.push('As percepções são simuladas. O Exlab confirma o resultado da sessão, sem indicar qual ação o causou. O tempo inclui a espera pelo modelo.');
  else if(linhas[0].visual)detalhes.push('Leitura visual. A tarefa e as conclusões são interpretações do Gemini. Um clique ou uma mudança de tela não comprovam o sucesso.');
  else if(linhas[0].assistido)detalhes.push('Sessão assistida. As escolhas são do Gemini. Só os resultados observados e registrados indicam o que ocorreu após o clique.');
  else if(convite)detalhes.push('O convite do Exlab exige um navegador com JavaScript, verificação humana e consentimento. Esta leitura de HTML não realiza essas etapas.');
  if(linhas.some(e=>e.pensa))detalhes.push('Pensa e Fala são relatos simulados antes da ação. Faz registra a execução ou indica quando falta confirmação. Δ mostra a diferença entre os estados calculados pelo motor comportamental (PHB).');
  $('resumo').textContent=detalhes.join(' ');$('json').hidden=false;
}
function nivel(e){
  const faixa=e.faixaDigitalizacao;
  const intervalo=faixa&&faixa[0]!==faixa[1]?' · faixa de '+faixa.join(' a '):'';
  return 'Digitalização · '+(e.digitalizacao||'Aguardando a primeira leitura')+(e.digitalBase?' · base '+e.digitalBase+'/10':'')+intervalo+(e.origemDigital?' · '+e.origemDigital:'');
}
const terminal=acao=>({AJUDA:'Pede ajuda e para, sem contato externo',FIM:'Indica conclusão',PARAR:'Interrompe a leitura',SAIR:'Decide sair'})[acao];
function mostrar(e){
  if(terminou||finalizados.has(e.id))return;
  const lote=linhas[0];
  if(e.id!==undefined&&(!Number.isInteger(e.id)||e.id<1||e.id>lote.quantidade))return;
  if(e.tipo==='concluido'&&(lote.exlab?finalizados.size!==lote.quantidade:finalizados.size!==artigos.size))return;
  if(e.tipo==='erro'&&e.id!==undefined){
    if(!artigos.has(e.id))incluirPessoa(lote,e.id);
    return mostrar({tipo:'fim',id:e.id,motivo:falhaTecnica+(e.texto||'Falha na sessão.')});
  }
  if(e.tipo==='resultado'&&e.efeito&&e.texto?.startsWith('Desfecho aceito pelo Exlab · ')){
    // Relatórios antigos podiam anexar a confirmação da sessão à última ação.
    e={...e,texto:'Efeito da ação não verificado. Confira o resultado da sessão.'};
  }
  if(e.tipo==='resultado'){
    // Um mesmo texto pode ser legítimo em turnos distintos.
    const numero=e.numero??artigos.get(e.id)?.querySelectorAll('.passo').length??0;
    const chave=JSON.stringify([e.id,numero,e.texto]);
    if(resultadosVistos.has(chave))return;
    resultadosVistos.add(chave);
  }
  if(e.tipo==='passo'){
    const chave=e.id+'-'+e.numero;
    if(turnosVistos.has(chave))return;
    turnosVistos.add(chave);
  }
  if(e.tipo==='pessoa'&&artigos.has(e.id))return;
  if(e.restam!==undefined&&!lendo)saldo(e);
  if(e.tipo==='consumo'&&linhas.some(v=>v.tipo===e.tipo&&v.id===e.id&&v.numero===e.numero&&v.etapa===e.etapa))return;
  if(e.tipo==='leitura')$('status').textContent='Participante '+e.id+' · estado atualizado, aguardando decisão '+e.numero;
  if(e.tipo==='captura'){
    if(!lote.janela||!artigos.has(e.id)||!e.imagem?.startsWith('data:image/jpeg;base64,'))return;
    const figura=criar('details','',artigos.get(e.id),'debug');
    figura.open=true;
    criar('summary','Tela '+e.numero+' · imagem vista pelo modelo',figura);
    const img=criar('img','',figura,'captura');
    img.alt='Captura do participante '+e.id+' na decisão '+e.numero;img.src=e.imagem;
    return;
  }
  if(e.tipo==='inicio'&&e.semente)$('metadados').textContent='Grupo '+e.semente+' · '+e.navegador+' · '+e.phb+' · '+new Date(+e.execucao.slice(0,13)).toLocaleString('pt-BR');
  if(e.tipo==='inicio'&&e.faixaDigitalizacao)$('metadados').textContent+=' · Digitalização de '+e.faixaDigitalizacao.join(' a ');
  if(e.tipo==='concluido'&&lote.arquivar)$('metadados').textContent+=e.arquivado?' · Salvo no histórico':' · Falha ao salvar. Baixe agora.';
  if(e.tipo==='andamento'){$('status').textContent='Participante '+e.id+' · '+ocultar(e.texto);return;}
  linhas.push(e);
  if(e.tipo==='erro')throw Error(e.texto);
  const linkConvite=e.tipo==='passo'&&conviteExlab(e.url);
  const motivo=e.motivo;
  e=protegerLinha(e);
  let artigo=artigos.get(e.id);
  if(e.tipo==='pessoa'){
    artigo=criar('article','',$('visitas'));
    artigos.set(e.id,artigo);
    criar('h3','Participante '+e.id+' · '+(e.nome?e.nome+' · ':'')+e.regiao,artigo);
    if(e.digitalizacao||e.origemDigital)criar('p',nivel(e),artigo,'nivelDigital');
    if(e.ocean)criar('p','OCEAN inicial · '+Object.entries(e.ocean).map(([k,v])=>k+' '+v).join(' · '),artigo);
    criar('p',e.perfil,artigo);
  }
  if(e.tipo==='origem')criar('p','Site da visita · '+e.origem,artigo);
  if(e.tipo==='passo'){
    if(e.numero===1&&e.tomDeVoz){
      const info=artigo.querySelector('.nivelDigital');
      if(info)info.textContent=nivel(e);
      criar('p','Tom de voz · '+e.tomDeVoz,artigo,'tom');
    }
    const div=criar('div','',artigo,'passo');
    div.dataset.turno=e.numero;
    criar('strong','Decisão '+e.numero+' · '+(e.rotulo||(e.acao==='AJUDA'?'Pedir ajuda':e.acao==='FIM'?'Concluir':e.acao==='PARAR'?'Pausar':'Desistir')),div);
    const p=criar('p','',div);
    if(linkConvite||e.assistido||e.exlab)criar('span',e.titulo,p);
    else{
      const a=criar('a',e.titulo,p);a.href=e.url;a.rel='noopener noreferrer';a.target='_blank';
    }
    if(e.visual)criar('p','Tarefa interpretada · '+e.objetivo,div);
    if(e.pensa){
      criar('p','Pensa · '+e.pensa,div,'pensa');
      criar('p','Faz · '+(terminal(e.acao)||'Execução ainda não confirmada'),div,'faz');
      criar('p','Fala · “'+e.fala+'”',div,'fala');
    }else criar('p','Percepção · '+e.percepcao,div);
    criar('p','Dúvida ou expectativa · '+e.duvida,div);
    criar('p',(e.visual?'Trecho lido pelo modelo':e.confirmado?'Trecho encontrado':'Trecho não confirmado')+' · “'+e.evidencia+'”',div);
    if(e.phb)painelPhb(e,div);
    const det=criar('details','',div);
    criar('summary',e.visual?'Controles disponíveis na captura':'Texto e opções enviados ao modelo',det);
    if(e.criterioDigital)criar('p','Familiaridade digital · '+e.criterioDigital,det);
    criar('p',e.observacao,det);criar('p',(e.assistido||e.exlab?'Opções · ':'Links · ')+(e.opcoes.join(' / ')||'Nenhum'),det);
    criar('p',e.modelo+' · '+e.provedor+' · '+dinheiro(e.custo),det);
  }
  if(['resultado','visita'].includes(e.tipo)){
    const turno=Number.isInteger(e.numero)?artigo.querySelector('.passo[data-turno="'+e.numero+'"]'):null;
    const faz=turno?.querySelector('.faz');
    if(e.executada&&faz)faz.textContent='Faz · '+(e.tipo==='visita'?'Abre “'+e.rotulo+'”':e.texto);
    if(e.tipo==='visita')criar('p','Página aberta · '+e.titulo,turno||artigo);
    else if(!e.executada||!faz)criar('p',(e.efeito?'Efeito · ':'Resultado observado · ')+e.texto,turno||artigo,'fim');
  }
  if(e.tipo==='fim'){
    finalizados.add(e.id);
    if(e.metricas)criar('p',(e.metricas.acoes||0)+' cliques executados · '+e.metricas.cliques+' cliques registrados · '+e.metricas.eventos+' eventos aceitos pelo Exlab · '+(e.ms/1000).toFixed(1)+' s',artigo);
    const decidiu=linhas.some(l=>l.tipo==='passo'&&l.id===e.id);
    const rotulo=decidiu?e.motivo:'Simulação não iniciada · '+ocultar(motivo.startsWith(falhaTecnica)?motivo.slice(falhaTecnica.length):motivo);
    criar('p',rotulo,artigo,'fim');
  }
  if(e.tipo==='concluido'){
    terminou=true;
    resumir();
  }
}
function lista(id){return $(id).value.split(/[\n|]+/).map(x=>x.trim()).filter(Boolean).join('|');}
function incluirPessoa(d,id){
  const perfis=d.perfis.split('|'),regioes=d.regioes.split('|');
  mostrar({tipo:'pessoa',id,perfil:perfis[(id-1)%perfis.length],regiao:regioes[(id-1)%regioes.length]});
}
function fecharParcial(d,msg,cancelado){
  if(d.exlab){
    for(let id=1;id<=d.quantidade;id++){
      if(finalizados.has(id))continue;
      if(!artigos.has(id))incluirPessoa(d,id);
      const motivo=cancelado?'Lote cancelado pelo operador.':'A conexão terminou antes do resultado.';
      mostrar({tipo:'fim',id,cancelado,motivo:falhaTecnica+motivo});
    }
  }
  terminou=true;
  resumir(msg,cancelado);
}
function abrirRelatorio(d){
  convite=d.url.endsWith('/[convite oculto]')?null:conviteExlab(d.url);ocultar=ocultarConvite(convite?.id);
  $('metadados').textContent='';$('json').hidden=true;artigos.clear();finalizados.clear();turnosVistos.clear();resultadosVistos.clear();
  terminou=false;linhas=[{tipo:'configuracao',...d,url:d.url.split(/[?#]/)[0]}];
  $('visitas').replaceChildren();$('relatorio').hidden=false;$('parar').hidden=false;$('baixar').hidden=true;
  $('status').textContent='Abrindo a página…';$('resumo').textContent=ocultar(d.tarefa);
  $('relatorio').focus();$('relatorio').scrollIntoView({block:'start'});
}
$('form').onsubmit=async ev=>{
  ev.preventDefault();
  if(controle)return;
  $('erro').textContent='';
  let url=$('url').value.trim();
  if(!url.includes('://'))url='https://'+url;
  const d={url,tarefa:$('tarefa').value.trim(),perfis:lista('perfis'),regioes:lista('regioes'),quantidade:+$('quantidade').value,turnos:+$('turnos').value};
  if(document.documentElement.dataset.bots==='ativo'&&!$('exlab').hidden){
    Object.assign(d,{exlab:true,aceite:$('aceite').checked,tarefa:'Tarefa indicada no convite do Exlab'});
    if(!d.aceite){$('erro').textContent='Autorize as participações do lote.';return;}
  }
  d.modoDigital=$('modoDigital').value;
  if(d.modoDigital==='manual')d.faixaDigitalizacao=[$('digitalMin').value,$('digitalMax').value];
  d.arquivar=$('arquivar').checked;
  if($('semente').value)d.semente=$('semente').value;
  if(d.exlab)d.reutilizar=$('reutilizar').checked;
  if(d.exlab)d.janela=$('modoBrowser').value==='gui';
  controle=new AbortController();
  const atual=controle,signal=atual.signal;
  $('campos').disabled=true;$('sair').disabled=true;
  let iniciou=false,solicitou=false;
  try{
    if(!$('acesso').hidden) autenticar(await (await enviar('entrar',{senha:$('senha').value},signal)).json());
    signal.throwIfAborted();
    solicitou=true;
    const r=await enviar('estudo',d,signal);
    signal.throwIfAborted();
    iniciou=true;abrirRelatorio(d);
    const leitor=r.body.pipeThrough(new TextDecoderStream()).getReader();
    const cancelarLeitura=()=>leitor.cancel().catch(()=>{});
    signal.addEventListener('abort',cancelarLeitura,{once:true});
    let texto='';
    try{
      while(!terminou){
        const {done,value}=await leitor.read();
        signal.throwIfAborted();
        if(done){
          if(texto.trim())mostrar(JSON.parse(texto));
          break;
        }
        const eventos=(texto+value).split('\n');texto=eventos.pop();
        for(const linha of eventos)if(linha)mostrar(JSON.parse(linha));
      }
    }finally{
      signal.removeEventListener('abort',cancelarLeitura);
      leitor.releaseLock();
    }
    if(!terminou)throw Error('Conexão interrompida. O relatório é parcial.');
  }catch(e){
    const msg=signal.aborted?'Estudo interrompido. Uma chamada em andamento pode gerar custo.':e.message;
    if(iniciou)fecharParcial(d,msg,signal.aborted);
    else if(solicitou&&(!e.status||e.status>=500)){
      abrirRelatorio(d);resumir(msg,signal.aborted);
    }else $('erro').textContent=ocultarConvite(conviteExlab(d.url)?.id)(msg);
    const registro=linhas;
    if(iniciou)enviar('saldo').then(r=>r.json()).then(d=>{
      if(registro===linhas&&(!controle||controle===atual))saldo(d);
    }).catch(()=>{});
  }finally{
    if(d.exlab)$('aceite').checked=$('reutilizar').checked=false;
    $('campos').disabled=false;$('sair').disabled=false;controle=null;
    $('parar').hidden=true;$('baixar').hidden=!linhas.length;
  }
};
$('parar').onclick=()=>controle?.abort();
$('baixar').onclick=()=>{
  const a=document.createElement('a');
  const registro=linhas.map(protegerLinha);
  // innerText não inclui o conteúdo de detalhes recolhidos.
  const texto=id=>id!=='visitas'?$(id).textContent:[...artigos.values()].map(artigo=>
    [...artigo.querySelectorAll('h3,strong,p,summary,tr')].map(n=>n.tagName==='TR'?[...n.children].map(c=>c.textContent).join(' | '):n.textContent).join('\n')
  ).join('\n\n');
  a.href=URL.createObjectURL(new Blob(['Horus · Gemini 4 Carbon via OpenRouter\n'+registro[0].url+'\n'+registro[0].tarefa+'\n\n'+texto('metadados')+'\n'+texto('status')+'\n'+texto('resumo')+'\n\n'+texto('visitas')+'\n\nRegistro das decisões\n'+JSON.stringify(registro,null,2)],{type:'text/plain;charset=utf-8'}));
  a.download='horus-estudo.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};

function nomeEixo(eixo){
  return ({digitalizacao:'digitalização',warmth:'calor afetivo',confianca:'confiança',irritacao:'irritação',vigilancia:'vigilância',extroversao:'extroversão',
    goodwill:'boa vontade',prior_confianca:'confiança prévia',exposicao_intima:'exposição íntima'})[eixo]||eixo.replaceAll('_',' ');
}
function painelPhb(e,div){
  const {antes,snapshot,variacao,log}=e.phb;
  const leitura=e.leitura;
  const anterior=linhas.find(l=>l.tipo==='passo'&&l.id===e.id&&l.numero===e.numero-1)?.leitura;
  for(const [campo,nome] of [['clareza','Clareza'],['esforco','Esforço']]){
    if(anterior&&anterior[campo]!==leitura[campo])criar('p',nome+' · '+anterior[campo]+' → '+leitura[campo],div);
  }
  criar('p','Clareza · '+leitura.clareza+'  /  Esforço · '+leitura.esforco+'  /  Resposta do modelo · '+(e.latenciaMs/1000).toFixed(1)+' s',div);
  if(e.custos){
    const nota=v=>v.toLocaleString('pt-BR',{maximumFractionDigits:6});
    const d=variacao.identidade.digitalizacao;
    criar('p',Number.isFinite(d)?'Digitalização efetiva · '+nota(antes.identidade.digitalizacao)+' → '+nota(e.digitalAtual)+' de 10'+(d?' (Δ '+(d>0?'+':'')+nota(d)+')':''):'Digitalização efetiva · sem informação',div,'tom');
    criar('p','Pista percebida antes da decisão · “'+leitura.evidencia+'”',div);
  }
  const bloco=criar('details','',div,'debug');
  const deltas=[];
  for(const [grupo,campos] of Object.entries(variacao)){
    for(const [eixo,d] of Object.entries(campos)){
      if(!Number.isFinite(d)||!d)continue;
      const rotulo=({rel:'Relação',ocean:'OCEAN',base:'Base',identidade:'Identidade'})[grupo];
      deltas.push(rotulo+' · '+nomeEixo(eixo)+' '+antes[grupo][eixo]+' → '+snapshot[grupo][eixo]+' (Δ '+(d>0?'+':'')+d+')');
    }
  }
  for(const [eixo,m] of Object.entries(e.phb.mudancasEstado||{})){
    const valor=v=>typeof v==='boolean'?(v?'sim':'não'):v;
    deltas.push(nomeEixo(eixo)+' '+valor(m.antes)+' → '+valor(m.depois)+(Number.isFinite(m.delta)?' (Δ '+(m.delta>0?'+':'')+m.delta+')':''));
  }
  const mudancas=deltas.length;
  criar('p',mudancas?deltas.join('  /  '):'Δ PHB · Sem mudança nos parâmetros',div,'delta');
  criar('summary','PHB · '+leitura.evento.replaceAll('_',' ')+' · intensidade '+log.eventos[0][1]+' · '+contagem(mudancas,'alteração','alterações'),bloco);
  criar('p','O modelo interpreta a tela. O PHB calcula os valores. Um evento neutro pode manter todos os valores.',bloco);
  if(e.custos){
    criar('p','Leitura '+dinheiro(e.custos.leitura)+' · ação '+dinheiro(e.custos.acao),bloco);
    criar('p','Contrato da persona · '+e.criterioDigital,bloco);
    criar('p','Valores simulados. Os pesos dos eventos de usabilidade ainda não foram calibrados com pessoas reais.',bloco);
  }
  for(const [grupo,titulo] of Object.entries({ocean:'OCEAN',rel:'Relação',base:'Base OCEAN',identidade:'Identidade'})){
    if(!Object.keys(variacao[grupo]).length)continue;
    const tabela=criar('table','',bloco),cab=criar('tr','',tabela);
    for(const t of [titulo,'Antes','Depois','Δ'])criar('th',t,cab);
    for(const [k,d] of Object.entries(variacao[grupo])){
      const tr=criar('tr','',tabela);
      for(const t of [nomeEixo(k),antes[grupo][k],snapshot[grupo][k],(d>0?'+':'')+d])criar('td',t,tr);
    }
  }
  criar('p','Ruptura · '+(snapshot.ruptura?'sim':'não')+' · Cicatrizes · '+snapshot.cicatrizes+' · Boa vontade · '+snapshot.goodwill,bloco);
}
function estruturado(){
  const eventos=linhas.map(protegerLinha);
  const config=eventos[0],inicio=eventos.find(e=>e.tipo==='inicio');
  const participantes=Array.from({length:config.quantidade},(_,i)=>{
    const id=i+1,lista=eventos.filter(e=>e.id===id);
    const pessoa=lista.find(e=>e.tipo==='pessoa'),fim=lista.find(e=>e.tipo==='fim');
    const turnos=lista.filter(e=>e.tipo==='passo').map((e,j,arr)=>{
      const a=lista.indexOf(e),b=arr[j+1]?lista.indexOf(arr[j+1]):lista.length;
      const efeitos=lista.filter((v,k)=>['resultado','visita'].includes(v.tipo)&&
        (v.numero!=null?v.numero===e.numero:k>a&&k<b));
      const anterior=arr[j-1],mudancas={};
      for(const campo of ['clareza','esforco']){
        const antes=anterior?.leitura?.[campo],depois=e.leitura?.[campo];
        if(antes&&depois&&antes!==depois)mudancas[campo]={antes,depois};
      }
      const registro=efeitos.find(v=>v.executada===true);
      const faz=registro?{estado:'executada',acao:registro.acao,rotulo:registro.rotulo,descricao:registro.texto||registro.titulo}:
        terminal(e.acao)?{estado:'decisão sem interação',acao:e.acao,descricao:terminal(e.acao)}:{estado:'execução não confirmada'};
      // O Exlab confirma a sessão sem identificar qual interação provocou o desfecho.
      const observacao=efeitos.find(v=>v.efeito&&Object.hasOwn(v,'telaApos'));
      const proximaTela=observacao?observacao.telaApos:(registro?arr[j+1]?.telaId??null:null);
      return {...e,faz,efeitos,mudancas,proximaTela};
    });
    return {id,nome:pessoa?.nome,perfil:pessoa?.perfil,regiao:pessoa?.regiao,digitalizacao:turnos[0]?.digitalizacao??pessoa?.digitalizacao,
      faixaDigitalizacao:pessoa?.faixaDigitalizacao,origemDigital:turnos[0]?.origemDigital??pessoa?.origemDigital,
      digitalBase:turnos[0]?.digitalBase,digitalFinal:turnos.at(-1)?.digitalAtual,tomDeVoz:turnos[0]?.tomDeVoz,oceanInicial:pessoa?.ocean,turnos,
      custo:+turnos.reduce((s,t)=>s+(t.custo||0),custosParciais(lista)).toFixed(6),fim:fim||null};
  });
  const agrupar=k=>[...new Set(participantes.map(p=>p[k]).filter(Boolean))].map(valor=>{
    const grupo=participantes.filter(p=>p[k]===valor);
    return {valor,ids:grupo.map(p=>p.id),sucessos:grupo.filter(p=>config.exlab?p.fim?.metricas?.resultado==='success':p.fim?.motivo==='Objetivo indicado com evidência').length};
  });
  return {formato:inicio?.phb?.includes('usabilidade experimental')?'horus-3':'horus-2',configuracao:config,inicio,simultaneidade:simultaneidade(eventos),resumo:$('status').textContent,
    porPerfil:agrupar('perfil'),porRegiao:agrupar('regiao'),porDigitalizacao:agrupar('digitalizacao'),participantes,eventos};
}
$('json').onclick=()=>{
  const a=document.createElement('a'),doc=estruturado();
  a.href=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));
  a.download='horus-'+(doc.inicio?.execucao||'estudo')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};
let lendo=false;
async function consultar(abrir){
  if(controle||lendo||!$('campos').matches(':enabled'))return;
  lendo=true;
  $('erroArquivo').textContent='Consultando…';
  $('campos').disabled=true;
  try{
    if(!$('acesso').hidden)autenticar(await (await enviar('entrar',{senha:$('senha').value})).json());
    const op=$('documentos');
    if(!abrir){
      const ids=await (await enviar('historico')).json();
      op.replaceChildren();
      for(const id of ids)criar('option',new Date(+id.slice(0,13)).toLocaleString('pt-BR')+' · '+id.slice(-6),op).value=id;
      op.hidden=$('rever').hidden=!ids.length;
      $('erroArquivo').textContent=ids.length?'':'Nenhum arquivo salvo.';
    }else{
      const [d,...eventos]=await (await enviar('documento',{id:op.value})).json();
      abrirRelatorio(d);
      for(const e of eventos){if(e.tipo==='erro')break;mostrar(e);}
      if(!terminou)fecharParcial(d,'Registro parcial salvo no servidor.',false);
      $('parar').hidden=true;$('baixar').hidden=false;
      $('erroArquivo').textContent='Relatório aberto.';
    }
  }catch(e){$('erroArquivo').textContent=e.message;}
  finally{lendo=false;$('campos').disabled=false;}
}
$('listar').onclick=()=>consultar(false);
$('rever').onclick=()=>consultar(true);
