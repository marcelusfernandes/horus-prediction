// Carregado por llm-e2e.mjs. Observa as mensagens originais e o DOM sem substituir a inferência.
const frame=document.querySelector('iframe'), estado=document.querySelector('#estado');
const dados={inicio:new Date().toISOString(),pedidos:[],cliques:[],sessoes:[],falhas:[]};
const normalizar=s=>s?.replace(/\s+/g,' ').trim();
const txt=el=>normalizar(el?.textContent);
const pausa=ms=>new Promise(ok=>setTimeout(ok,ms));
const verificar=(ok,msg)=>{if(!ok)dados.falhas.push(msg)};
const igual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const agora=()=>performance.now();
async function aguardar(condicao,ms=15000) {
  const fim=agora()+ms;
  while(!condicao()){if(agora()>fim)throw Error('Tempo esgotado em '+estado.textContent); await pausa(50)}
}
const modelo='onnx-community/Qwen2.5-0.5B-Instruct', revisao='22942cb7d7ba4cc81bb4673549ca4d4614469b5e';
const busca=async()=>{
  await aguardar(()=>frame.contentDocument?.querySelector('.llm-loja'));
  const w=frame.contentWindow, d=w.document, ctx=modulos?window:w;
  const todos=(s,r=d)=>Array.from(r.querySelectorAll(s));
  const um=(s,r=d)=>r.querySelector(s);
  const lojas=todos('.llm-loja');
  const ler=el=>normalizar(el.innerText);
  const tela=loja=>({texto:ler(loja),opcoes:todos('button:enabled',loja).filter(b=>b.checkVisibility()).map(txt)});
  verificar(lojas.length===2,'Duas lojas');
  let atual;
  ctx.Worker=class extends ctx.Worker {
    constructor(...args){
      super(...args);
      this.addEventListener('message',({data})=>{
        if(data.progresso){
          estado.textContent=modo+' · '+dados.pedidos.length+' · '+data.progresso;
          if(data.progresso.includes('Inferência local')) atual.inferencia={ms:agora(),texto:data.progresso};
        } else if(data.escolha || data.erro){
          const aviso=um('.llm-progresso');
          if(aviso?.checkVisibility()) atual.avisoAntesDaAcao=txt(aviso);
          atual.retorno={ms:agora(),...structuredClone(data)};
        }
      });
    }
    postMessage(p,...args) {
      const i=lojas[1].childElementCount?1:0;
      atual={ms:agora(),loja:i,tela:tela(lojas[i]),modelo:p.modelo,revisao:p.revisao,
        mensagens:structuredClone(p.mensagens),opcoes:structuredClone(p.opcoes)};
      dados.pedidos.push(atual);
      return super.postMessage(p,...args);
    }
  };
  lojas.forEach((el,i)=>el.addEventListener('click',e=>{
    const registro={ms:agora(),loja:i,pedido:dados.pedidos.length,alvo:txt(e.target),visivel:e.target.checkVisibility()};
    dados.cliques.push(registro);
    queueMicrotask(()=>registro.depois=ler(el));
  },true));
  const status=()=>estado.textContent=modo+' · aguardando início';
  if(modulos){
    const [cenario,{montarLoja},{executarVariante},{decidir}]=await Promise.all(
      ['cenario','loja','execucao','modelo'].map(n=>import('/llm/'+n)));
    dados.perfil=cenario.perfil; dados.tarefa=cenario.tarefa;
    const iniciar=document.createElement('button');
    iniciar.textContent='Testar módulos · autorizo o carregamento local de Qwen (aprox. 550 MB, CPU)';
    estado.after(iniciar);
    status();
    await new Promise(ok=>iniciar.onclick=ok);
    iniciar.disabled=true;
    for(const [i,variante] of ['normal','ambigua'].entries()){
      montarLoja(lojas[i],variante);
      const resultado=await executarVariante({...cenario,raiz:lojas[i],variante,decidir,
        sinal:new AbortController().signal,progresso:s=>estado.textContent=s,aoPasso:()=>{}});
      dados.sessoes.push({...resultado,saida:txt(um('output',lojas[i]))});
    }
  } else {
    const [perfil,tarefa]=todos('[aria-labelledby="llm-modelo"] p');
    dados.perfil=txt(perfil).replace(/^Perfil\. /,'');
    dados.tarefa=txt(tarefa).replace(/^Tarefa\. /,'');
    const aceitar=um('.llm-consentimento input'), iniciar=um('.llm-acoes button');
    verificar(!aceitar.checked && iniciar.disabled && !dados.pedidos.length,'Consentimento');
    status();
    await aguardar(()=>dados.pedidos.length || um('.llm-desfecho'),180000);
    await aguardar(()=>todos('.llm-desfecho').length===2 && !iniciar.disabled,1200000);
    await pausa(300);
    for(const [i,el] of todos('.llm-sessao').entries()){
      const status=um('.llm-desfecho',el);
      dados.sessoes.push({variante:txt(um('h3',el.parentElement)),status:status.dataset.status,
        motivo:txt(status.nextElementSibling),visivel:status.checkVisibility() && status.nextElementSibling.checkVisibility(),
        saida:txt(um('output',lojas[i])),passos:todos('.llm-decisao',el).map(item=>{
          const campos=todos('dd',item);
          return campos.map((dd,j)=>j===1?todos('li',dd).map(txt):txt(dd));
        })});
    }
  }
  for(const [i,s] of dados.sessoes.entries()){
    const pedidos=dados.pedidos.filter(p=>p.loja===i);
    const cliques=dados.cliques.filter(c=>c.loja===i);
    if(modo==='indisponivel'){
      verificar(s.status==='erro' && s.motivo && (modulos||s.visivel) && !s.passos.length &&
        !cliques.length && !s.saida && !pedidos.some(p=>p.retorno?.escolha),'Erro explícito sem clique '+i);
      continue;
    }
    verificar(pedidos.length>0 && pedidos.length===s.passos.length && pedidos.length<=6 && s.status!=='erro','Decisões na loja '+i);
    verificar(cliques.length===pedidos.filter(p=>p.retorno?.escolha && p.retorno.escolha.acao!=='desistir').length,'Cliques loja '+i);
    const memoria=[];
    for(const [j,p] of pedidos.entries()){
      const nome=i+' turno '+(j+1);
      const msg=p.mensagens.at(-1).content;
      const linha=msg.split('\n').find(x=>x.startsWith('Visita até agora: '));
      verificar(igual(linha?JSON.parse(linha.slice(18)):[],memoria) && Boolean(linha)===Boolean(j),'Memória '+nome);
      verificar(msg.includes('Perfil: '+dados.perfil) && msg.includes('Tarefa: '+dados.tarefa) &&
        msg.includes('Tela atual: '+p.tela.texto) && msg.includes('Opções: '+[...p.tela.opcoes,'desistir'].join(' | ')) &&
        !/variante|ambígua|R\$\s*9,90/i.test(msg),'Entrada '+nome);
      verificar(p.modelo===modelo && p.revisao===revisao && p.inferencia?.texto.includes(modelo) &&
        p.ms<p.inferencia.ms && p.inferencia.ms<p.retorno?.ms,'Inferência '+nome);
      if(!modulos) verificar(p.avisoAntesDaAcao?.includes(modelo) &&
        p.avisoAntesDaAcao.includes(revisao.slice(0,8)), 'Identificação antes do clique '+nome);
      const e=p.retorno?.escolha;
      if(!e){dados.falhas.push('Sem escolha '+nome);continue}
      const desistiu=e.acao==='desistir', rotulo=desistiu?'Desistir':p.opcoes.find(o=>o.id===e.acao)?.texto;
      const clique=cliques.find(c=>dados.pedidos[c.pedido-1]===p);
      verificar(igual(p.opcoes.map(o=>o.texto),p.tela.opcoes) && e.percepcao && e.expectativa,'Opções e hipótese '+nome);
      verificar(desistiu?!clique && s.status==='desistencia':clique?.alvo===rotulo && clique.visivel && clique.ms>p.retorno.ms,'Ordem '+nome);
      const depois=desistiu?'O modelo encerrou a tentativa sem clicar.':clique?.depois;
      if(!modulos) verificar(igual(s.passos[j],[p.tela.texto,p.tela.opcoes,normalizar(e.percepcao),normalizar(e.expectativa),
        rotulo,depois,modelo,revisao]),'Relatório '+nome);
      memoria.push({escolha:rotulo,expectativa:e.expectativa,resultado:depois});
    }
    verificar((s.status==='sucesso')===(s.saida==='Frete para Sudeste — R$ 9,90'),'Confirmação pelo DOM '+i);
  }
  verificar(dados.sessoes.length===2,'Duas sessões');
  if(modo==='ativo'){
    const url='https://huggingface.co/'+modelo+'/resolve/'+revisao+'/onnx/model_quantized.onnx';
    const resposta=await caches.match(url);
    if(resposta){
      const arquivo=await resposta.arrayBuffer();
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',arquivo)),n=>n.toString(16).padStart(2,'0')).join('');
      dados.pesos={url,bytes:arquivo.byteLength,sha256:hash};
      verificar(hash==='41834041ab1b29eff9fc592f1a29a1844133aea35832ea9fa91682be13016100','Hash dos pesos');
    }
  }
};
try {await busca()} catch(e){dados.falhas.push(String(e)+' '+e.stack)}
dados.fim=new Date().toISOString();
const res=await fetch(destino,{method:'POST',body:JSON.stringify(dados)});
estado.textContent='Finalizado · '+modo+' · '+dados.falhas.length+' falhas · '+dados.pedidos.length+' pedidos · '+dados.cliques.length+' cliques · salvo '+res.ok;
