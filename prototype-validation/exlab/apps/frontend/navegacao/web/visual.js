'use strict';
(()=>{
  const canal=$('canalVisual');
  const esperar=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const ativo=()=>!!canal&&$('visual').checked&&!$('exlab').hidden&&!$('disponivel').hidden;
  const atualizar=()=>{
    $('tarefa').disabled=ativo();
    $('tarefa').required=!ativo();
    $('tarefa').hidden=$('modo').hidden=document.querySelector('label[for=tarefa]').hidden=ativo();
    if(!$('exlab').hidden)$('iniciar').textContent=ativo()?'Preparar navegação visual':'Preparar sessão assistida';
  };
  if(canal){
  for(const [id,tipo] of [['visual','change'],['url','input'],['exemplo','click']])$(id).addEventListener(tipo,atualizar);
  atualizar();
  }
  function pedir(acao,dados={},signal){
    const id=crypto.randomUUID();
    return new Promise((resolve,reject)=>{
      const fim=()=>{
        clearTimeout(tempo);canal.removeEventListener('resposta',receber);
        signal?.removeEventListener('abort',falhou);
      };
      const falhou=()=>{fim();reject(Error('Captura ou ação não confirmada. Confira se a tarefa continua aberta e a tela está estável.'));};
      const receber=e=>{
        const r=JSON.parse(e.detail);
        if(r.id!==id)return;
        if(r.erro)return falhou();
        fim();resolve(r);
      };
      const tempo=setTimeout(falhou,10000);
      canal.addEventListener('resposta',receber);
      signal?.addEventListener('abort',falhou,{once:true});
      canal.dispatchEvent(new CustomEvent('pedido',{detail:JSON.stringify({acao,id,...dados})}));
    });
  }
  function aguardarIcone(signal){
    return new Promise((resolve,reject)=>{
      const fim=()=>{clearTimeout(timer);canal.removeEventListener('resposta',receber);signal.removeEventListener('abort',falha);};
      const falha=()=>{fim();reject(Error('A extensão não iniciou a captura.'));};
      const receber=e=>{if(JSON.parse(e.detail).tipo==='iniciou'){fim();resolve();}};
      const timer=setTimeout(falha,120000);
      signal.addEventListener('abort',falha,{once:true});canal.addEventListener('resposta',receber);
    });
  }
  // O ensaio usa a mesma API e o mesmo ciclo de decisões. Só o sensor e o executor são locais.
  function bancada(){
    const canvas=$('amostra'),ctx=canvas.getContext('2d'),tarefa=$('alvo').value;
    canvas.hidden=false;
    const viagens=['07h30   ·   R$ 90','10h15   ·   R$ 55','15h40   ·   R$ 72'];
    let selecionada='';
    const escrever=(s,x,y,tamanho,cor='#25232a')=>{
      ctx.font='bold '+tamanho+'px sans-serif';ctx.fillStyle=cor;ctx.fillText(s,x,y);
    };
    function desenhar(){
      ctx.fillStyle='#f6f4f5';ctx.fillRect(0,0,1000,510);
      escrever('TAREFA DO PARTICIPANTE',46,46,18,'#762948');
      escrever(tarefa,46,94,34);
      if(selecionada){escrever('Viagem selecionada',46,215,28);escrever(selecionada,46,286,42);return;}
      viagens.forEach((v,i)=>{
        const y=134+i*118;
        ctx.fillStyle='white';ctx.fillRect(40,y,920,98);escrever(v,74,y+61,32);
        ctx.fillStyle='#762948';ctx.fillRect(715,y+17,214,64);escrever('Selecionar',752,y+58,24,'white');
      });
    }
    desenhar();
    return {
      ler:async()=>({imagem:canvas.toDataURL('image/jpeg',.85),chave:selecionada||'lista',
        opcoes:selecionada?[]:viagens.map(v=>v+' · Selecionar'),centros:selecionada?[]:viagens.map((v,i)=>[822,Math.round((183+118*i)/.51)])}),
      clicar:async i=>{selecionada=viagens[i];desenhar();return {clicou:true};}
    };
  }
  async function executar(teste){
    if(controle)return;
    const aviso=$(teste?'falhaEnsaio':'erro');
    aviso.textContent='';
    const perfis=lista('perfis'),regioes=lista('regioes');
    if(!teste&&(!$('aceite').checked||!ativo()||!perfis||!regioes||perfis.includes('|')||regioes.includes('|')||
      [perfis,regioes].some(v=>v.includes(new URL($('abrir').href).pathname.split('/')[2])))){
      aviso.textContent='Confirme o aceite e use um perfil e uma região sem o convite.';return;
    }
    const ac=controle=new AbortController(),{signal}=ac;
    const parar=$('parar').onclick;
    const interromper=()=>{ac.abort();if(!teste)pedir('fim').catch(()=>{});};
    const eventos=e=>{if(JSON.parse(e.detail).tipo==='parou')ac.abort();};
    let iniciou=false,motivo='Interrompido · Limite atingido sem confirmação do objetivo.';
    $('campos').disabled=$('sair').disabled=$('experimentar').disabled=$('alvo').disabled=true;
    try{
      if(!$('acesso').hidden)autenticar(await (await enviar('entrar',{senha:$('senha').value},signal)).json());
      else saldo(await (await enviar('saldo',{},signal)).json());
      const turnos=teste?2:+$('turnos').value;
      if(restam<turnos)throw Error('Decisões insuficientes para este estudo.');
      const dados={visual:true,aceite:true,quantidade:1,perfis:teste?'Primeira visita':perfis,regioes:teste?'Sudeste':regioes,turnos};
      abrirRelatorio({...dados,url:teste?'Ensaio visual fictício':'https://exlab.tech/t/oculto',tarefa:'Lida pelo Gemini na primeira captura'});
      if(!teste)ocultar=ocultarConvite(new URL($('abrir').href).pathname.split('/')[2]);
      iniciou=true;
      mostrar({tipo:'pessoa',id:1,perfil:dados.perfis,regiao:dados.regioes});
      $('parar').onclick=interromper;
      if(!teste){
        canal.addEventListener('resposta',eventos);
        await pedir('armar',{},signal);
        $('status').textContent='Agora volte à aba do Exlab com o enunciado visível e clique no ícone da extensão Horus. Mantenha a aba ativa. Clique no ícone de novo para parar.';
        $('relatorio').scrollIntoView();
        await aguardarIcone(signal);
      }
      const sensor=teste?bancada():{ler:()=>pedir('foto',{},signal),clicar:(i,chave)=>pedir('executar',{i,chave},signal)};
      const anteriores=[],vistos=new Set();
      let objetivo='';
      for(let numero=1;numero<=turnos;numero++){
        signal.throwIfAborted();
        $('status').textContent='Lendo a tela · '+numero+' de '+turnos;
        let tela=await sensor.ler();
        if(!teste&&vistos.has(tela.chave.split('-')[0])){await esperar(1200);signal.throwIfAborted();tela=await sensor.ler();}
        if(vistos.has(tela.chave.split('-')[0]))throw Error('A tela não mudou ou voltou ao estado anterior. Nenhum clique foi repetido.');
        vistos.add(tela.chave.split('-')[0]);
        if(numero>1)mostrar({tipo:'resultado',id:1,texto:'Nova tela capturada após o clique em “'+anteriores.at(-1)+'”.'});
        $('status').textContent='Gemini está interpretando a imagem · '+numero+' de '+turnos;
        const r=await (await enviar('visual',{...dados,imagem:tela.imagem,centros:tela.centros,anteriores,objetivo},signal)).json();
        signal.throwIfAborted();
        objetivo=objetivo||r.objetivo;
        const i=Number(r.acao.slice(1))-1,rotulo=tela.opcoes[i];
        mostrar({tipo:'passo',id:1,visual:true,assistido:true,numero,titulo:teste?'Ensaio visual fictício':'Exlab · captura '+numero,
          observacao:'Imagem enviada sem o endereço da aba. A captura não foi salva.',opcoes:tela.opcoes,...r,rotulo});
        if(r.acao==='SAIR'){motivo='Desistência';break;}
        if(r.acao==='PARAR'){motivo='Interrompido · O modelo não identificou uma tarefa segura e legível.';break;}
        if(r.acao==='FIM'){motivo='Conclusão indicada pelo modelo · confira a evidência visual';break;}
        if(!rotulo||!Number.isInteger(i))throw Error('Escolha indisponível na captura.');
        signal.throwIfAborted();
        const resposta=await sensor.clicar(i,tela.chave);
        if(!resposta.clicou)throw Error('Clique não confirmado.');
        anteriores.push(rotulo);
        mostrar({tipo:'resultado',id:1,texto:'Clique enviado em “'+rotulo+'”. Efeito ainda não verificado.'});
        await esperar(900);
      }
    }catch(e){
      const msg=signal.aborted?'Sessão interrompida. Uma decisão em andamento pode gerar custo.':e.message;
      if(!iniciou)aviso.textContent=msg;
      motivo='Interrompido · '+msg;
    }finally{
      canal?.removeEventListener('resposta',eventos);
      if(!teste&&iniciou)pedir('fim').catch(()=>{});
      if(iniciou){
        mostrar({tipo:'fim',id:1,motivo});mostrar({tipo:'concluido'});
        $('baixar').hidden=false;$('parar').hidden=true;$('aceite').checked=false;
        $('relatorio').scrollIntoView({block:'start'});
        enviar('saldo').then(r=>r.json()).then(saldo).catch(()=>{});
      }
      $('parar').onclick=parar;
      $('campos').disabled=$('sair').disabled=$('experimentar').disabled=$('alvo').disabled=false;
      controle=null;
    }
  }
  const antigo=$('form').onsubmit;
  $('form').onsubmit=e=>{
    if(!ativo())return antigo(e);
    e.preventDefault();return executar(false);
  };
  $('experimentar').onclick=()=>executar(true);
})();
