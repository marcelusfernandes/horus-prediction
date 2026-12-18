'use strict';
(()=>{
  const conviteValido=()=>{
    try{
      const s=$('url').value.trim(),u=new URL(s.includes('://')?s:'https://'+s);
      if(u.origin==='https://exlab.tech'&&!u.username&&!u.password&&/^\/t\/[A-Za-z0-9_-]+\/?$/.test(u.pathname)&&!u.search&&!u.hash)return u;
    }catch{}
  };
  if(document.documentElement.dataset.bots==='ativo'){
    let anterior=false,escolheuTurnos=false;
    $('turnos').addEventListener('change',()=>{escolheuTurnos=true;});
    const configurar=()=>{
      const ativo=!!conviteValido();
      for(const id of ['exlab','opcoesExlab','loteExlab'])$(id).hidden=!ativo;
      $('tarefa').hidden=$('tarefa').disabled=document.querySelector('label[for=tarefa]').hidden=ativo;
      $('tarefa').required=!ativo;
      $('aceite').checked=false;
      $('aceite').required=ativo;
      if(ativo&&!anterior&&!escolheuTurnos)$('turnos').value='10';
      if(!ativo&&anterior&&!escolheuTurnos)$('turnos').value='3';
      anterior=ativo;
      $('iniciar').textContent=ativo?'Iniciar teste automático →':'Iniciar estudo →';
      estimar();
    };
    for(const [id,evento] of [['url','input'],['exemplo','click'],['turnos','change'],['quantidade','change'],['perfis','input'],['regioes','input']])
      $(id).addEventListener(evento,configurar);
    configurar();
    return;
  }
  function atualizar(){
    const u=conviteValido();
    $('exlab').hidden=$('opcoesExlab').hidden=!u;
    $('aceite').required=!!u;
    $('aceite').checked=false;
    $('quantidade').disabled=!!u;
    if(u){$('quantidade').value='1';$('abrir').href=u.href;}
    else $('abrir').removeAttribute('href');
    $('iniciar').textContent=u?'Preparar sessão assistida →':'Iniciar estudo →';
    estimar();
  }
  $('url').addEventListener('input',atualizar);
  $('exemplo').addEventListener('click',atualizar);
  atualizar();
  fetch('/horus-exlab.zip',{method:'HEAD'}).then(r=>{$('guia').hidden=!r.ok;}).catch(()=>{});
  let config,anteriores,passo,ultimo,pendente;
  function finalizar(motivo){
    mostrar({tipo:'fim',id:1,motivo});
    mostrar({tipo:'concluido'});
    $('campos').disabled=$('sair').disabled=false;
    $('parar').hidden=$('ponte').hidden=true;
    $('baixar').hidden=false;
    $('aceite').checked=false;
    controle=config=null;
    $('relatorio').scrollIntoView({block:'start'});
  }
  const original=$('form').onsubmit;
  $('form').onsubmit=async ev=>{
    const u=conviteValido();
    if(!u)return original(ev);
    ev.preventDefault();
    if(controle)return;
    const perfis=lista('perfis'),regioes=lista('regioes'),tarefa=$('tarefa').value.trim();
    $('erro').textContent='';
    if(!$('aceite').checked||!tarefa||!perfis||!regioes||[perfis,regioes].some(x=>x.includes('|'))||perfis.length>150||regioes.length>45){
      $('erro').textContent='Confirme o aceite e indique uma tarefa, um perfil (até 150 caracteres) e uma região (até 45).';return;
    }
    const segredo=u.pathname.split('/')[2];
    if([tarefa,perfis,regioes].some(s=>s.includes(segredo))){$('erro').textContent='Retire o identificador do convite dos campos.';return;}
    controle=new AbortController();
    $('campos').disabled=$('sair').disabled=true;
    try{
      if(!$('acesso').hidden)autenticar(await (await enviar('entrar',{senha:$('senha').value})).json());
      else saldo(await (await enviar('saldo')).json());
      if(!restam)throw Error('O limite autorizado foi atingido.');
      config={assistido:true,quantidade:1,perfis,regioes,tarefa,turnos:Math.min(restam,+$('turnos').value)};
      $('desfecho').hidden=true;$('aplicar').dataset.indice='';
      anteriores=[];passo=0;ultimo='';pendente=false;
      abrirRelatorio({...config,url:'https://exlab.tech/t/oculto'});
      ocultar=ocultarConvite(segredo);
      mostrar({tipo:'pessoa',id:1,perfil:perfis,regiao:regioes});
      $('status').textContent='Aguardando a tela da tarefa · sem cobrança até pedir uma decisão.';
      $('ponte').hidden=$('entrada').hidden=$('decidir').disabled=$('encerrar').disabled=false;
      $('instrucao').textContent='Use a tela que aparece depois do aceite. Confira os dados antes de enviá-los.';
      $('etapa').textContent='Primeira tela do protótipo';
      $('aviso').textContent=$('tela').value=$('botoes').value='';
      $('semOpcoes').checked=false;
      $('ponte').scrollIntoView({block:'start'});
    }catch(e){
      $('erro').textContent=e.message;
      $('campos').disabled=$('sair').disabled=false;controle=config=null;
    }
  };
  const parar=$('parar').onclick;
  $('parar').onclick=()=>{
    if(!config)return parar();
    const atual=controle;
    atual.abort();
    finalizar('Interrompido · Sessão encerrada pelo operador. Uma chamada em curso pode gerar custo.');
  };
  $('encerrar').onclick=()=>{
    const resultado=$('resultado').value;
    if(pendente)mostrar({tipo:'resultado',id:1,texto:resultado||'Sem confirmação da ação final.'});
    if(pendente&&resultado==='O protótipo mostrou a alteração solicitada')
      return finalizar('Alteração observada pelo operador no protótipo');
    if(pendente&&resultado&&resultado!=='O protótipo apresentou um erro')return finalizar('Sessão encerrada pelo operador · objetivo não verificado');
    finalizar('Interrompido · Sessão encerrada sem confirmação do objetivo.');
  };
  $('decidir').onclick=async()=>{
    if(!config||$('decidir').disabled)return;
    const texto=$('tela').value.trim().replace(/\s+/g,' ');
    const opcoes=$('botoes').value.split('\n').map(s=>s.trim()).filter(Boolean);
    const semOpcoes=$('semOpcoes').checked;
    const chave=JSON.stringify([texto,opcoes]);
    if(!texto||(!opcoes.length)!==semOpcoes||chave!==ocultar(chave)||chave===ultimo){
      $('aviso').textContent='Informe uma nova tela sem o convite. Liste os botões ou marque que não há opções.';return;
    }
    $('aplicar').dataset.indice='';
    const atual=controle;
    $('decidir').disabled=$('encerrar').disabled=true;
    $('status').textContent='O Gemini está avaliando a tela…';
    $('aviso').textContent='';
    try{
      const r=await (await enviar('passo',{...config,aceite:true,anteriores,texto,opcoes,semOpcoes},atual.signal)).json();
      if(atual!==controle)return;
      if(pendente)mostrar({tipo:'resultado',id:1,texto:'Nova tela informada após a escolha de “'+anteriores.at(-1)+'”.'});
      ultimo=chave;
      mostrar({tipo:'passo',id:1,numero:++passo,assistido:true,titulo:'Exlab · Tela '+passo,observacao:texto,opcoes,...r});
      if(r.acao==='SAIR')return finalizar('Desistência');
      if(r.acao==='FIM')return finalizar(r.confirmado?'Objetivo indicado com evidência':'Conclusão sem trecho confirmado');
      $('aplicar').dataset.indice=r.acao.slice(1);
      $('resultado').value='';$('desfecho').hidden=false;
      anteriores.push(r.rotulo);pendente=true;
      $('etapa').textContent='Escolha do Gemini · '+r.rotulo;
      $('status').textContent='Decisão '+passo+' de '+config.turnos+' · aguardando confirmação do clique.';
      $('instrucao').textContent='Aplique a escolha no protótipo e informe a próxima tela. Se o teste terminou, registre o resultado abaixo.';
      $('tela').value=$('botoes').value='';$('semOpcoes').checked=false;
      if(passo>=config.turnos||!r.restam){
        $('entrada').hidden=true;
        $('instrucao').textContent='Limite alcançado. Registre o que aconteceu após a última escolha.';
      }
      $('ponte').scrollIntoView({block:'start'});
    }catch(e){
      if(atual!==controle)return;
      $('aviso').textContent=e.message;
      $('status').textContent='Decisão não registrada.';
      if(!e.status||e.status!==400){
        enviar('saldo').then(r=>r.json()).then(saldo).catch(()=>{});
        finalizar('Interrompido · '+e.message);
      }
    }finally{
      $('decidir').disabled=$('encerrar').disabled=false;
    }
  };
})();
