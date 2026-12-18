import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {createHash} from 'node:crypto';
import {validar} from './estudo.mjs';
import {prepararVisual} from './visual.mjs';

const host='https://exlab.tech', prototipo='https://run.exlab.tech';
const quadro='iframe[data-exlab-frame][title="Protótipo"]:not([aria-hidden="true"])';
const seletor='button,[role=button],[role=tab],[role=menuitem],[role=option],[role=link],a[href^="#"]';
const viewport={width:1280,height:900};
const pausa=ms=>new Promise(r=>setTimeout(r,ms));
class Bloqueio extends Error {}
const exigir=(ok,msg)=>{if(!ok)throw new Bloqueio(msg);};
const sigilo=/https?:\/\/|exlab\.tech\/|[\w-]{22,}|\S+@\S+\.|[a-zA-Z0-9_-]{15,}\.[\w-]+\./i;

export function validarExlab(d){
  if(!/^https:\/\/exlab\.tech\/t\/[\w-]{3,160}\/?$/.test(d.url)||d.aceite!==true)
    throw Error('Confira o convite do Exlab e autorize as sessões sintéticas.');
  const estudo=validar({...d,tarefa:'Ler a tarefa no Exlab'});
  if(estudo.pessoas.some(p=>sigilo.test(p.perfil+' '+p.regiao)))throw Error('Use somente perfis fictícios sem links ou dados privados.');
  estudo.janela=d.janela===true;
  return estudo;
}
export function politica(url,metodo,convite){
  const u=new URL(url),id=new URL(convite).pathname.slice(3).replace(/\/$/,'');
  if(u.username||u.password||!['GET','POST','OPTIONS','HEAD'].includes(metodo))return 'bloquear';
  if(u.origin===host){
    if((u.href===convite&&metodo==='GET')||(u.pathname==='/api/t/'+id+'/session'&&!u.search&&metodo==='POST'))return 'bot';
    if(u.pathname.startsWith('/api/t/')||u.pathname.startsWith('/t/'))return 'bloquear';
    if(u.pathname.startsWith('/api/')||(['GET','HEAD'].includes(metodo)&&u.pathname.startsWith('/_next/')))return 'normal';
  }
  if(u.origin===prototipo&&['GET','HEAD','OPTIONS'].includes(metodo))return 'normal';
  return 'bloquear';
}
export async function navegador(janela=false){
  const env={HOME:process.env.HOME,PATH:process.env.PATH,LANG:'C.UTF-8'};
  if(janela)return chromium.launch({headless:false,executablePath:fileURLToPath(new URL('./janela.sh',import.meta.url)),env:{...env,HORUS_CHROME:chromium.executablePath()}});
  return chromium.launch({headless:true,env});
}
async function preparar(contexto,convite,chave,metricas){
  await contexto.routeWebSocket('**/*',socket=>socket.close());
  await contexto.route('**/*',async route=>{
    try{
      const r=route.request(),destino=politica(r.url(),r.method(),convite);
      if(destino==='bloquear'||r.redirectedFrom())return await route.abort();
      if(r.isNavigationRequest()&&r.frame().parentFrame()===null&&r.url()!==convite)return await route.abort();
      const headers={...r.headers()};
      delete headers['x-exlab-sintetico'];
      if(destino==='bot'){
        // A chave nunca é um cabeçalho global ou um parâmetro da página.
        headers['x-exlab-sintetico']=chave;
        const resposta=await route.fetch({headers,maxRedirects:0,timeout:18000});
        if(resposta.status()>=300&&resposta.status()<400)return await route.abort();
        if(r.method()==='GET'){
          const html=await resposta.text();
          metricas.bot=resposta.ok()&&/["']sintetico["']\s*:\s*true/.test(html.replaceAll('\\',''));
          if(!metricas.bot||html.includes(chave))return await route.abort();
        }
        return await route.fulfill({response:resposta});
      }
      if(r.method()==='POST'&&new URL(r.url()).origin===host){
        let eventos;
        try{eventos=r.postDataJSON()?.events;}catch{}
        if(Array.isArray(eventos)){
          const tipos=eventos.map(e=>e.type);
          if(tipos.includes('answer'))return await route.abort();
          const resposta=await route.fetch({maxRedirects:0,timeout:10000});
          if(resposta.ok()){
            metricas.eventos+=eventos.length;
            metricas.cliques+=tipos.filter(t=>t==='click').length;
            const fim=eventos.find(e=>e.type==='task_outcome');
            if(['success','wrong','gave_up'].includes(fim?.payload?.outcome))metricas.resultado=fim.payload.outcome;
          }
          return await route.fulfill({response:resposta});
        }
      }
      return await route.continue({headers});
    }catch{await route.abort().catch(()=>{});}
  });
}
async function iniciar(pagina,convite,m){
  pagina.setDefaultTimeout(12000);
  await pagina.goto(convite,{waitUntil:'domcontentloaded',timeout:25000});
  exigir(m.bot,'O Exlab não confirmou o acesso sintético.');
  const botao=name=>pagina.getByRole('button',{name,exact:true});
  await botao('Aceito e quero começar').waitFor();
  const inicial=await pagina.locator('body').innerText();
  exigir(!/captcha|confirme que (?:você )?é humano|verifique se (?:você )?é humano/i.test(inicial),'O Exlab exige verificação humana.');
  await botao('Aceito e quero começar').click();
  const tarefa=botao('Começar a tarefa');
  for(let n=0;n<3;n++){
    await tarefa.or(botao('Continuar')).first().waitFor();
    if(await tarefa.isVisible())break;
    exigir(!await pagina.locator('input,textarea,[role=radio],form').count()&&await pagina.locator('main button').count()===1,
      'O estudo pediu uma resposta antes da tarefa.');
    await botao('Continuar').click();
  }
  await tarefa.waitFor();
  const enunciado=(await pagina.locator('main').innerText()).split('A tarefa fica numa barra')[0].replace(/\s+/g,' ').trim().slice(0,420);
  exigir(enunciado&&!sigilo.test(enunciado),'O enunciado não pôde ser lido com segurança.');
  // Observe só o desfecho anunciado pelo quadro atual. Conte separadamente as confirmações HTTP.
  await pagina.evaluate(()=>{
    const q=document;
    window.addEventListener('message',e=>{
      if(!e.source||![...q.querySelectorAll('iframe[data-exlab-frame]')].some(f=>f.contentWindow===e.source))return;
      const ev=e.data?.event;
      if(e.data?.source==='exlab'&&ev?.type==='task_outcome'&&['success','wrong','gave_up'].includes(ev.payload?.outcome))
        q.documentElement.dataset.horusDesfecho=ev.payload.outcome;
    });
  });
  await tarefa.click();
  const el=pagina.locator(quadro);
  await el.waitFor();
  const frame=await (await el.elementHandle()).contentFrame();
  await frame.waitForURL(u=>u.origin===prototipo&&u.pathname.startsWith('/p/'),{waitUntil:'domcontentloaded'});
  await frame.locator(seletor).first().waitFor({state:'attached'});
  await pausa(700);
  return {frame,enunciado};
}

// A lista de elementos só define quais controles podem receber um clique.
// O destino é sempre escolhido pelo modelo, sem consultar regras internas do teste.
function observar(selector){
  const texto=s=>(s||'').replace(/\s+/g,' ').trim();
  const visivel=n=>n.checkVisibility({opacityProperty:true,visibilityProperty:true})&&n.getBoundingClientRect().width>0;
  const modais=[...document.querySelectorAll('dialog[open],[role=dialog],[aria-modal=true]')].filter(visivel);
  const raiz=modais.at(-1)||document.body;
  if([...raiz.querySelectorAll('input[type=password],textarea,[contenteditable=true],iframe')].some(visivel))return null;
  const lista=[];
  for(const [indice,b] of [...document.querySelectorAll(selector)].entries()){
    if(!raiz.contains(b)||!visivel(b)||b.disabled||b.form||b.closest('form,[inert],[aria-disabled=true],[aria-hidden=true],[contenteditable=true]')||b.hasAttribute('download')||b.hasAttribute('formaction'))continue;
    if(b.closest('a')&&!b.closest('a').getAttribute('href')?.startsWith('#'))continue;
    const r=b.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);
    if(!b.contains(document.elementFromPoint(x,y)))continue;
    const nome=texto(b.innerText||b.getAttribute('aria-label')||b.title);
    if(!nome||/captcha|consent|aceit|autorizar|senha|login|comprar|pagar|assinar|excluir|apagar|enviar|sair|download|baixar|delete|submit|purchase|accept|logout/i.test(nome))continue;
    const linha=texto(b.closest('tr,[role=row]')?.querySelector('th,td,[role=cell],[role=rowheader],[role=gridcell]')?.innerText);
    lista.push({indice,x,y,nome:((linha&&linha!==nome?linha.slice(0,23)+' · ':'')+nome).slice(0,75)});
  }
  const rolagem={};
  const base=raiz.getBoundingClientRect();
  const alvosOcultos=[...raiz.querySelectorAll(selector)].filter(visivel).map(n=>n.getBoundingClientRect());
  const abaixo=base.bottom>innerHeight+2||alvosOcultos.some(r=>r.top+r.height/2>innerHeight);
  const acima=base.top<0||alvosOcultos.some(r=>r.top+r.height/2<0);
  const candidatos=[raiz,...raiz.querySelectorAll('*')];
  for(let pai=raiz.parentElement;pai;pai=pai.parentElement)candidatos.push(pai);
  const areas=candidatos.filter(n=>visivel(n)&&n.clientHeight>40&&n.scrollHeight>n.clientHeight+3&&
    (n===document.scrollingElement||/auto|scroll/.test(getComputedStyle(n).overflowY)));
  for(const n of areas){
    const r=n.getBoundingClientRect();
    if(r.bottom<0||r.top>=innerHeight)continue;
    const x=Math.max(1,Math.min(innerWidth-2,Math.round(r.left+r.width/2)));
    const y=Math.max(1,Math.min(innerHeight-2,Math.round((Math.max(0,r.top)+Math.min(innerHeight,r.bottom))/2)));
    const delta=Math.round(Math.min(innerHeight,n.clientHeight)*0.65);
    if(!rolagem.DESCER&&n.scrollTop+n.clientHeight<n.scrollHeight-2)rolagem.DESCER={x,y,delta};
    if(!rolagem.SUBIR&&n.scrollTop>2)rolagem.SUBIR={x,y,delta:-delta};
  }
  if(modais.length&&abaixo&&!rolagem.DESCER)rolagem.DESCER={alinhar:'end'};
  if(modais.length&&acima&&!rolagem.SUBIR)rolagem.SUBIR={alinhar:'start'};
  return {lista,rolagem,deslocamentos:areas.map(a=>Math.round(a.scrollTop)),texto:texto(raiz.innerText).slice(0,12000)};
}
async function mapa(pagina,frame){
  const u=new URL(frame.url());
  exigir(u.origin===prototipo&&u.pathname.startsWith('/p/')&&await pagina.locator(quadro).count()===1,'A tarefa não está mais visível.');
  const caixa=await pagina.locator(quadro).boundingBox();
  const tela=await frame.evaluate(observar,seletor);
  exigir(caixa&&tela&&!sigilo.test(tela.texto)&&!tela.lista.some(a=>sigilo.test(a.nome)),'A captura contém dados protegidos ou campos privados.');
  const pos=tela.lista.map(b=>[b.x+caixa.x,b.y+caixa.y]);
  const livres=await pagina.evaluate(ps=>ps.map(([x,y])=>document.elementFromPoint(x,y)?.matches('iframe[data-exlab-frame][title="Protótipo"]')),pos);
  const alvos=[],centros=[];
  for(const [i,b] of tela.lista.entries()){
    if(!livres[i])continue;
    const xy=[Math.round(pos[i][0]*1000/viewport.width),Math.round(pos[i][1]*1000/viewport.height)];
    if(centros.some(v=>v.join()===xy.join()))continue;
    alvos.push(b);centros.push(xy);
  }
  exigir(alvos.length<=24,'Mais de 24 controles visíveis na tela.');
  const chave=createHash('sha256').update(JSON.stringify([tela.texto,alvos,centros,tela.deslocamentos,tela.rolagem])).digest('hex');
  return {chave,alvos,centros,rolagem:tela.rolagem,caixa};
}
async function capturar(pagina,frame){
  for(let n=0;n<3;n++){
    const antes=await mapa(pagina,frame);
    const foto=await pagina.screenshot({type:'jpeg',quality:82,animations:'disabled',timeout:5000});
    if(antes.chave===(await mapa(pagina,frame)).chave)
      return {...antes,imagem:'data:image/jpeg;base64,'+foto.toString('base64')};
    await pausa(300);
  }
  throw new Bloqueio('O protótipo mudou durante a leitura.');
}
async function rolar(pagina,frame,tela,direcao){
  exigir(tela.chave===(await mapa(pagina,frame)).chave,'A tela mudou antes da rolagem.');
  const r=tela.rolagem[direcao];
  if(r.alinhar){
    await frame.evaluate(block=>{
      const modal=[...document.querySelectorAll('dialog[open],[role=dialog],[aria-modal=true]')].filter(n=>n.checkVisibility()).at(-1);
      modal?.scrollIntoView({block,behavior:'instant'});
    },r.alinhar);
  }else{
    await pagina.mouse.move(tela.caixa.x+r.x,tela.caixa.y+r.y);
    await pagina.mouse.wheel(0,r.delta);
  }
}
async function executar(pagina,frame,tela,i){
  const b=tela.alvos[i];
  exigir(b&&tela.chave===(await mapa(pagina,frame)).chave,'A tela mudou antes do clique. A escolha antiga foi descartada.');
  const alvo=await frame.locator(seletor).nth(b.indice).elementHandle({timeout:1500});
  exigir(await alvo.evaluate((n,b)=>{
    const r=n.getBoundingClientRect();
    return n.contains(document.elementFromPoint(b.x,b.y))&&Math.abs(r.x+r.width/2-b.x)<2&&Math.abs(r.y+r.height/2-b.y)<2;
  },b),'O controle mudou antes do clique.');
  await alvo.click({timeout:2500});
}
async function umaPessoa(browser,estudo,p,motor,sinal,emitir,chave){
  let contexto,etapa='abrir um navegador isolado',motivo='Limite de decisões sem confirmação',objetivo='';
  const m={bot:false,eventos:0,cliques:0,resultado:null,acoes:0},anteriores=[],vistos=new Set(),inicio=Date.now();
  let numeroAtual=0,efeitoAnterior;
  const enviar=e=>emitir({id:p.id,ms:Date.now()-inicio,...(e.tipo==='resultado'?{numero:numeroAtual}:{}),...e});
  const fechar=()=>contexto?.close().catch(()=>{});
  const limite=AbortSignal.any([sinal,AbortSignal.timeout(Math.max(300000,estudo.turnos*60000))]);
  limite.addEventListener('abort',fechar,{once:true});
  enviar({tipo:'pessoa',...p});
  try{
    limite.throwIfAborted();
    contexto=await browser.newContext({viewport,locale:'pt-BR',serviceWorkers:'block',acceptDownloads:false,permissions:[]});
    await preparar(contexto,estudo.url,chave,m);
    const pagina=await contexto.newPage();
    contexto.on('page',outra=>{if(outra!==pagina)outra.close().catch(()=>{});});
    etapa='abrir a tarefa do Exlab';
    enviar({tipo:'andamento',texto:'Abrindo sessão sintética…'});
    const {frame,enunciado}=await iniciar(pagina,estudo.url,m);
    enviar({tipo:'resultado',texto:'Exlab reconheceu a sessão sintética e exibiu a tarefa.'});
    for(let numero=1;numero<=estudo.turnos;numero++){
      limite.throwIfAborted();
      if(m.resultado)break;
      etapa='ler os controles da tarefa';
      const tela=await capturar(pagina,frame);
      exigir(!vistos.has(tela.chave),'Tela repetida. Nenhuma ação foi repetida.');
      vistos.add(tela.chave);
      const opcoes=tela.alvos.map(a=>a.nome);
      const direcoes=Object.keys(tela.rolagem);
      const nomes={DESCER:'Rolar para baixo',SUBIR:'Rolar para cima'};
      etapa='preparar a imagem de '+opcoes.length+' controles';
      const pedido=prepararVisual({quantidade:1,visual:true,aceite:true,turnos:estudo.turnos,perfis:p.perfil,regioes:p.regiao,
        imagem:tela.imagem,centros:tela.centros,anteriores,objetivo});
      pedido.dados.id=p.id;
      if(estudo.janela)enviar({tipo:'captura',numero,imagem:tela.imagem});
      const conteudo=pedido.corpo.messages[1].content;
      const dados=JSON.parse(conteudo[0].text);
      // O enunciado vem da tela pública anterior ao protótipo, inclusive quando a barra está recolhida.
      if(direcoes.length){
        dados.rolagem=direcoes;
        for(const dir of direcoes){
          pedido.dados.links[dir]=nomes[dir];
          pedido.corpo.tools[0].function.parameters.properties.acao.enum.push(dir);
        }
        pedido.corpo.messages[0].content+=' SUBIR e DESCER são gestos disponíveis, sem indicação do que há fora da área visível.';
      }
      dados.nome=p.nome;
      if(efeitoAnterior)dados.efeitoAnterior=efeitoAnterior;
      dados.enunciadoVisivel=enunciado;
      dados.rotulos=Object.fromEntries(opcoes.map((s,i)=>['L'+(i+1),s.slice(0,45)]));
      conteudo[0].text=JSON.stringify(dados);
      pedido.corpo.messages[0].content+=' O enunciadoVisivel foi lido na tela inicial da tarefa. Use-o com a imagem atual. Os rótulos correspondem aos controles da imagem.';
      etapa='obter a decisão do Gemini';
      enviar({tipo:'andamento',texto:'Gemini lendo a tela '+numero+' de '+estudo.turnos+'…'});
      if(numero===1)enviar({tipo:'navegacao',fase:'inicio'});
      const r=await motor.decidir(pedido,limite);
      objetivo=objetivo||r.objetivo;
      const i=Number(r.acao.slice(1))-1,rolando=direcoes.includes(r.acao);
      const rotulo=rolando?nomes[r.acao]:opcoes[i];
      numeroAtual=numero;
      enviar({tipo:'passo',numero,visual:true,exlab:true,titulo:'Exlab · Tela '+numero,observacao:enunciado,opcoes:opcoes.concat(direcoes.map(k=>nomes[k])),
        ...r,rotulo,telaId:tela.chave,alvo:tela.centros[i]||null,...motor.saldo()});
      if(r.acao==='FIM'){motivo='Conclusão indicada pelo Gemini sem confirmação do Exlab';break;}
      if(r.acao==='AJUDA'){motivo='Pediu ajuda e encerrou a tentativa autônoma';break;}
      if(r.acao==='SAIR'){motivo='Desistência';break;}
      if(r.acao==='PARAR'){motivo='Interrompido · O Gemini não identificou uma tarefa segura.';break;}
      limite.throwIfAborted();
      if(m.resultado)break;
      etapa='acionar o controle escolhido';
      if(rolando){
        await rolar(pagina,frame,tela,r.acao);
        enviar({tipo:'resultado',executada:true,acao:r.acao,rotulo,texto:rotulo.replace('Rolar','Rolou')+'.'});
      }else{
        await executar(pagina,frame,tela,i);
        m.acoes++;
        enviar({tipo:'resultado',executada:true,acao:r.acao,rotulo,texto:'Clique automático em “'+rotulo+'”.'});
      }
      anteriores.push(rotulo);
      etapa='verificar o efeito do clique';
      await pausa(850);
      let telaApos;
      for(let j=0;j<12&&!m.resultado;j++){
        if(!await pagina.locator(quadro).count())break;
        telaApos=(await mapa(pagina,frame)).chave;
        if(telaApos!==tela.chave)break;
        await pausa(200);
      }
      const encerrou=m.resultado||!await pagina.locator(quadro).count();
      if(encerrou&&!m.resultado)await pausa(900);
      const efeito=encerrou?'Efeito da ação não verificado. Confira o resultado da sessão.':
        telaApos===tela.chave?'Nenhuma mudança detectada no conteúdo ou nos controles':'Conteúdo ou controles da tela mudaram';
      enviar({tipo:'resultado',efeito:true,telaApos:encerrou?null:telaApos,texto:efeito});
      efeitoAnterior={numero,acao:rotulo,observacao:efeito};
      if(encerrou){
        motivo='Etapa encerrada sem confirmação do resultado';
        break;
      }
    }
    enviar({tipo:'navegacao',fase:'fim'});
    await pausa(1600);
    const desfecho=await pagina.evaluate(()=>document.documentElement.dataset.horusDesfecho);
    if(!m.resultado&&['success','wrong','gave_up'].includes(desfecho)){
      m.indicacao=desfecho;
      motivo='O protótipo informou '+({success:'sucesso',wrong:'erro',gave_up:'desistência'})[desfecho]+' sem confirmação de registro no Exlab';
    }
  }catch(e){
    enviar({tipo:'navegacao',fase:'fim'});
    motivo='Interrompido · '+(limite.aborted?'Cancelamento ou tempo esgotado.':e instanceof Bloqueio?e.message:'Falha ao '+etapa+'.');
  }finally{
    limite.removeEventListener('abort',fechar);
    await fechar();
    if(m.resultado==='success')motivo='Sucesso registrado pelo Exlab';
    if(m.resultado==='wrong')motivo='Ação incorreta registrada pelo Exlab';
    if(m.resultado==='gave_up')motivo='Desistência registrada pelo Exlab';
    enviar({tipo:'fim',motivo,metricas:m,...motor.saldo()});
  }
}
export async function estudarExlab(estudo,motor,sinal,enviar,chave,abrir=navegador,participar=umaPessoa){
  const b=await abrir(estudo.janela);
  const inicio=Date.now();
  try{
    await Promise.all(estudo.pessoas.map(async p=>{
      let iniciou=false,encerrou=false;
      const emitir=e=>{
        if(encerrou)return;
        if(e.tipo==='pessoa')iniciou=true;
        if(e.tipo==='fim')encerrou=true;
        enviar({...e,id:p.id,loteMs:Date.now()-inicio});
      };
      try{
        await participar(b,estudo,p,motor,sinal,emitir,chave);
      }catch{
        // O erro bruto do navegador pode incluir URLs privadas. Isole a sessão.
      }finally{
        if(!iniciou)emitir({tipo:'pessoa',...p});
        if(!encerrou)emitir({tipo:'fim',motivo:'Interrompido · A sessão terminou sem registrar o resultado.'});
      }
    }));
  }finally{await b.close().catch(()=>{});}
}
