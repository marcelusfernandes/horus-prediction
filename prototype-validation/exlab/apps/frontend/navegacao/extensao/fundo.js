// Executado em mundo isolado apenas dentro do protótipo. Sem acesso à verificação humana.
function observar(aplicar,visual=false){
  if(location.origin!=='https://run.exlab.tech'||!location.pathname.startsWith('/p/')||self===top)return;
  const normalizar=s=>s.replace(/\s+/g,' ').trim();
  const modais=[...document.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"]')]
    .filter(n=>n.checkVisibility({opacityProperty:true,visibilityProperty:true})&&n.getBoundingClientRect().width);
  if(modais.length>1)return;
  const raiz=modais[0]||document.body;
  const texto=normalizar(raiz.innerText).slice(0,1150);
  if(!texto||/captcha|confirme que (você )?é humano|aceito e quero começar/i.test(texto))return;
  const itens=[],opcoes=[],centros=[];
  if(visual&&raiz.querySelector('input:not([type=hidden]),textarea,[contenteditable=true],iframe'))return;
  for(const b of raiz.querySelectorAll('button,[role="button"],[role="tab"],[role="menuitem"],[role="option"]')){
    if(b.closest('form,[hidden],[inert],[aria-hidden=true],[aria-disabled=true],a,[contenteditable=true]')||b.disabled||b.form||b.hasAttribute('formaction'))continue;
    const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    if(!r.width||!r.height||!b.checkVisibility({opacityProperty:true,visibilityProperty:true})||!b.contains(document.elementFromPoint(x,y)))continue;
    const rotulo=normalizar(b.innerText||b.getAttribute('aria-label')||'');
    if(!rotulo||rotulo.length>75||/aceit|consent|autorizar|confirmar|entrar|login|senha|comprar|pagar|assinar|excluir|remover|apagar|enviar|publicar|salvar|finalizar|sair|download|baixar|cancelar|delete|submit|purchase|accept|logout/i.test(rotulo))continue;
    // Em tabelas, a versão faz parte do significado da ação.
    const linha=b.closest('tr,[role="row"]');
    const celula=linha?.querySelector('th,td,[role="rowheader"],[role="cell"],[role="gridcell"]');
    const primeira=normalizar(celula?.innerText||'');
    const versao=primeira.match(/^v\s*(\d{1,6})$/i);
    const contexto=visual&&primeira&&primeira.length<=28?primeira:versao?'v'+versao[1]:b.matches('[role="tab"]')?'Aba':b.closest('nav,[role="navigation"]')?'Menu':'';
    const opcao=contexto?contexto+' · '+rotulo:rotulo;
    if(opcao.length>75)continue;
    // A posição na imagem distingue rótulos idênticos sem sugerir uma decisão.
    if(visual&&opcao.length>68)continue;
    itens.push(b);opcoes.push(opcao);
    centros.push([x,y]);
  }
  // Nunca corte uma lista antes de verificar se há rótulos repetidos.
  if(visual){
    const nomes=opcoes.slice();
    for(const [i,nome] of nomes.entries())if(nomes.indexOf(nome)!==nomes.lastIndexOf(nome))
      opcoes[i]=nome+' · '+(i+1);
  }
  if(aplicar){
    const {i,antes}=aplicar;
    if(opcoes.length>24||texto!==antes.texto||JSON.stringify(opcoes)!==JSON.stringify(antes.opcoes)||
       !itens[i]||opcoes.filter(s=>s===opcoes[i]).length!==1)return false;
    if(visual&&(document.visibilityState!=='visible'||JSON.stringify(centros)!==JSON.stringify(antes.centros)||!Number.isInteger(i)))return false;
    itens[i].click();
    return true;
  }
  if(opcoes.length>24)return {texto,opcoes:[],excesso:true};
  if(visual)return {texto,opcoes,centros,largura:innerWidth,altura:innerHeight};
  return {texto,opcoes};
}
chrome.runtime.onMessage.addListener((m,origem,responder)=>{
  if(origem.id!==chrome.runtime.id||origem.frameId!==0||!['ler','clicar'].includes(m.acao))return;
  (async()=>{
    const u=new URL(m.convite);
    if(!/^https:\/\/exlab\.tech\/t\/[\w-]+\/?$/.test(u.href))throw Error();
    const abas=(await chrome.tabs.query({url:'https://exlab.tech/t/*'})).filter(t=>t.url===u.href);
    if(abas.length!==1)throw Error();
    const tabId=abas[0].id;
    const resultados=await chrome.scripting.executeScript({target:{tabId,allFrames:true},func:observar});
    const telas=resultados.filter(r=>r.result?.texto);
    if(telas.length!==1)throw Error();
    const {documentId,result}=telas[0];
    const chave=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(result))))).join('.');
    if(result.excesso)return {ok:false,excesso:true};
    if(m.acao==='ler')return {ok:true,...result,chave,aba:tabId,documento:documentId};
    const i=m.indice-1;
    if(m.estado?.chave!==chave||m.estado.aba!==tabId||m.estado.documento!==documentId||!result.opcoes[i]||result.opcoes.filter(s=>s===result.opcoes[i]).length!==1)throw Error();
    const [saida]=await chrome.scripting.executeScript({target:{tabId,documentIds:[documentId]},args:[{i,antes:result}],func:observar});
    return {ok:saida.result===true};
  })().then(responder,()=>responder({ok:false}));
  return true;
});

// A concessão activeTab exige um clique no ícone da extensão na própria aba do estudo.
function moldura(){
  if(self!==top||location.origin!=='https://exlab.tech'||document.visibilityState!=='visible')return;
  const t=document.body.innerText;
  if(/https?:|exlab\.tech\/|\S+@\S+\.|[\w-]{22,}|captcha|verifique se|confirme que (você )?é humano|aceito e quero|quão fácil|muito difícil|obrigad[oa] pela sua participação/i.test(t))return;
  if(document.querySelector('input:not([type=hidden]),textarea,[contenteditable=true]'))return;
  const quadros=[...document.querySelectorAll('iframe')].filter(q=>q.checkVisibility({opacityProperty:true,visibilityProperty:true})&&q.getBoundingClientRect().width);
  if(quadros.length!==1||!/^https:\/\/run\.exlab\.tech\/p\//.test(quadros[0].src))return;
  const q=quadros[0],r=q.getBoundingClientRect();
  return {x:r.x+q.clientLeft,y:r.y+q.clientTop,w:q.clientWidth,h:q.clientHeight,W:innerWidth,H:innerHeight,t};
}
async function verificarAba(s){
  const {sessao}=await chrome.storage.session.get('sessao');
  const aba=await chrome.tabs.get(s.id);
  if(sessao?.token!==s.token||!aba.active||aba.windowId!==s.janela||aba.url!==s.convite||aba.pendingUrl)throw Error();
}
async function obter(s){
  await verificarAba(s);
  const [{result:m,documentId:pag}]=await chrome.scripting.executeScript({target:{tabId:s.id},func:moldura});
  if(!m)throw Error();
  const telas=(await chrome.scripting.executeScript({target:{tabId:s.id,allFrames:true},func:observar,args:[null,true]})).filter(r=>r.result?.texto);
  if(telas.length!==1)throw Error();
  const [{documentId:doc,result:t}]=telas;
  if(t.excesso||Math.abs(m.w-t.largura)>2||Math.abs(m.h-t.altura)>2||/https?:|exlab\.tech\/|\S+@\S+\.|[\w-]{22,}|quão fácil|muito difícil/i.test([t.texto,...t.opcoes].join(' ')))throw Error();
  if(new Set(t.opcoes).size!==t.opcoes.length)throw Error();
  const centros=t.centros.map(([x,y])=>[Math.round((m.x+x)*1000/m.W),Math.round((m.y+y)*1000/m.H)]);
  const [{result:livre}]=await chrome.scripting.executeScript({target:{tabId:s.id,documentIds:[pag]},args:[centros],
    func:ps=>ps.every(([x,y])=>document.elementFromPoint(x*innerWidth/1000,y*innerHeight/1000)?.tagName==='IFRAME')});
  if(!livre)throw Error();
  const chave=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([pag,doc,m,t]))))).join('.');
  return {chave,doc,t,centros};
}
async function capturar(s){
  const antes=await obter(s);
  await verificarAba(s);
  const foto=await chrome.tabs.captureVisibleTab(s.janela,{format:'png'});
  await verificarAba(s);
  const depois=await obter(s);
  if(antes.chave!==depois.chave)throw Error();
  const bitmap=await createImageBitmap(await (await fetch(foto)).blob());
  const escala=Math.min(1,1280/bitmap.width,960/bitmap.height);
  const canvas=new OffscreenCanvas(Math.round(bitmap.width*escala),Math.round(bitmap.height*escala));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  const bytes=new Uint8Array(await (await canvas.convertToBlob({type:'image/jpeg',quality:.86})).arrayBuffer());
  let bin='';
  for(let i=0;i<bytes.length;i+=8192)bin+=String.fromCharCode(...bytes.subarray(i,i+8192));
  await verificarAba(s);
  const pixels=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('.');
  return {chave:antes.chave+'-'+pixels,opcoes:antes.t.opcoes,centros:antes.centros,imagem:'data:image/jpeg;base64,'+btoa(bin)};
}
const memoria=chrome.storage.session;
async function fechar(s){
  if(!s||(await memoria.get('sessao')).sessao?.token!==s.token)return;
  await memoria.remove('sessao');
  if(s.id)await chrome.action.setBadgeText({tabId:s.id,text:''}).catch(()=>{});
  await chrome.tabs.sendMessage(s.horus,{tipo:'parou',token:s.token},{documentId:s.origem}).catch(()=>{});
}
chrome.tabs.onActivated.addListener(async info=>{
  const {sessao:s}=await memoria.get('sessao');
  if(s?.id&&info.windowId===s.janela&&info.tabId!==s.id)await fechar(s);
});
chrome.tabs.onRemoved.addListener(async id=>{
  const {sessao:s}=await memoria.get('sessao');
  if(s&&(s.id===id||s.horus===id))await fechar(s);
});
chrome.action.onClicked.addListener(async aba=>{
  const {sessao:s}=await memoria.get('sessao');
  if(!s)return;
  if(s.id||Date.now()>s.vence)return fechar(s);
  if(aba.url!==s.convite||!aba.active||aba.windowId!==s.janela)return;
  s.id=aba.id;
  await memoria.set({sessao:s});
  await chrome.action.setBadgeText({tabId:s.id,text:'ON'});
  await chrome.tabs.sendMessage(s.horus,{tipo:'iniciou',token:s.token},{documentId:s.origem}).catch(()=>fechar(s));
});
chrome.runtime.onMessage.addListener((m,o,responder)=>{
  if(o.id!==chrome.runtime.id||o.frameId!==0||!['armar','foto','executar','fim'].includes(m.acao))return;
  (async()=>{
    const {sessao:s}=await memoria.get('sessao');
    if(m.acao==='armar'){
      if(!/^https:\/\/exlab\.tech\/t\/[\w-]+\/?$/.test(m.convite))throw Error();
      if(s)await fechar(s);
      const token=crypto.randomUUID();
      await memoria.set({sessao:{token,horus:o.tab.id,origem:o.documentId,janela:o.tab.windowId,convite:m.convite,vence:Date.now()+300000}});
      return {token};
    }
    if(!s||o.tab.id!==s.horus||o.documentId!==s.origem||s.token!==m.token)throw Error();
    if(m.acao==='fim'||Date.now()>s.vence){await fechar(s);return {};}
    if(m.acao==='foto')return capturar(s);
    // Revalida inclusive mudanças visuais sem alteração nos textos dos controles.
    const atual=await capturar(s);
    if(m.chave!==atual.chave)throw Error();
    const {doc,t,chave}=await obter(s);
    if(!m.chave.startsWith(chave+'-')||!Number.isInteger(m.i)||!t.opcoes[m.i])throw Error();
    await verificarAba(s);
    const [r]=await chrome.scripting.executeScript({target:{tabId:s.id,documentIds:[doc]},func:observar,args:[{antes:t,i:m.i},true]});
    if(r.result!==true)throw Error();
    return {clicou:true};
  })().then(responder,()=>responder({erro:true}));
  return true;
});
