import {test,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {politica,validarExlab,estudarExlab,navegador} from './exlab.mjs';
const url='https://exlab.tech/t/ficticio';
const base={url,turnos:4,quantidade:2,perfis:'Visitante|Analista',regioes:'Sul|Norte',aceite:true};
const ler=f=>readFileSync(new URL('./web/'+f,import.meta.url),'utf8');

test('credencial exclusiva do convite e da abertura da sessão, nunca um header global',()=>{
  expect(politica(url,'GET',url)).toBe('bot');
  expect(politica('https://exlab.tech/api/t/ficticio/session','POST',url)).toBe('bot');
  for(const u of [url+'2',url+'?x',url.replace('exlab.tech','exlab.tech.example'),url.replace('https:','http:'),'https://127.0.0.1/','https://run.exlab.tech/p/abc','https://exlab.tech/_next/static/app.js'])expect(politica(u,'GET',url)).not.toBe('bot');
  for(const alteracao of [{aceite:false},{url:url+'?a=1'},{url:url+'#senha'},{url:url.replace('exlab.tech','exlab.tech.example')},{quantidade:11}])
    expect(()=>validarExlab({...base,...alteracao})).toThrow();
});
test('abre dez sessões em paralelo e fecha o navegador',async()=>{
  let max=0,ativas=0;
  const b={close:vi.fn(async()=>{})};
  await estudarExlab(validarExlab({...base,quantidade:10}),{},new AbortController().signal,()=>{},'teste',async()=>b,async()=>{
    max=Math.max(++ativas,max);await new Promise(r=>setTimeout(r,15));ativas--;
  });
  expect(max).toBe(10);expect(b.close).toHaveBeenCalledOnce();
});
test('o cartão e a exportação de cada agente recebem só seus próprios eventos',async()=>{
  const html=ler('index.html').replace('<html lang="pt-BR">','<html lang="pt-BR" data-bots="ativo">').replace(/<!-- assistido -->[\s\S]*?<!-- fim assistido -->/g,'');
  const w=new JSDOM(html,{runScripts:'outside-only',url:'https://horus.example'}).window;
  try{
    const el=id=>w.document.getElementById(id),eventos=[];
    const pessoa=id=>({tipo:'pessoa',id,perfil:'Pessoa '+id,regiao:'Sul'});
    const passo=id=>({tipo:'passo',id,numero:1,exlab:true,visual:true,custo:.006,percepcao:'Visão '+id,opcoes:[],acao:'FIM'});
    for(let i=1;i<=10;i++)eventos.push(pessoa(i));
    eventos.push({tipo:'concluido'});
    for(let i=10;i>=1;i--)eventos.push(passo(i),passo(i),{tipo:'fim',id:i,motivo:'Encerrado '+i,metricas:{resultado:i===2?'success':null},ms:50});
    eventos.push({tipo:'concluido'});
    let arquivo;
    w.HTMLElement.prototype.scrollIntoView=()=>{};w.TextDecoderStream=TextDecoderStream;w.Blob=Blob;
    w.HTMLAnchorElement.prototype.click=()=>{};w.URL.createObjectURL=b=>{arquivo=b;return 'blob:arquivo';};
    w.fetch=async(path,o)=>{
      if(path==='/api/estudo'){
        expect(JSON.parse(o.body)).toMatchObject({aceite:true,quantidade:10,exlab:true});
        return new Response(eventos.map(e=>JSON.stringify(e)+'\n').join(''));
      }
      return Response.json({restam:40,gasto:0});
    };
    w.eval(['app.js','assistido.js','visual.js'].map(ler).join('\n'));
    await vi.waitFor(()=>expect(el('acesso').hidden).toBe(true));
    el('url').value=url;el('url').dispatchEvent(new w.Event('input'));
    expect(el('tarefa').disabled).toBe(true);expect(el('quantidade').disabled).toBe(false);
    expect(el('turnos').value).toBe('10');
    el('quantidade').value='10';
    el('quantidade').dispatchEvent(new w.Event('change'));
    expect(el('previsto').textContent).toContain('100 decisões · 200 chamadas · reserva de US$ 6,00');
    el('aceite').checked=true;await el('form').onsubmit({preventDefault(){}});
    expect(el('status').textContent).toContain('1 de 10 com sucesso registrado');
    const artigos=el('visitas').querySelectorAll('article');
    expect(artigos.length).toBe(10);
    artigos.forEach((a,i)=>{
      expect(a.querySelectorAll('.passo')).toHaveLength(1);
      expect(a.querySelector('.passo').textContent).toContain('Visão '+(i+1));
      expect(a.querySelector('.fim').textContent).toBe('Encerrado '+(i+1));
    });
    el('baixar').click();
    expect(await arquivo.text()).not.toContain('ficticio');
  }finally{w.close();}
});

for(const [janela,longo] of [[false,false],[true,false],[false,true]])test.runIf(process.env.HORUS_TESTAR_BOTS==='1')('Exlab emulado, janela '+janela+', longo '+longo,async()=>{
  const eventos=[],b=await navegador(janela),contextos=[];
  let post=0;
  const browser={close:()=>b.close(),newContext:async opts=>{
    const c=await b.newContext(opts);
    contextos.push(c);
    const registrar=c.route.bind(c);
    c.route=async (padrao,fn)=>registrar(padrao,route=>{
      const req=route.request(),u=new URL(req.url());
      const proxy={
        request:()=>req,abort:()=>route.abort(),
        fetch:async op=>{
          if(op.headers)expect(op.headers['x-exlab-sintetico']).toBe('chave-ficticia');
          return {ok:()=>true,status:()=>200,text:async()=>'"sintetico":true'};
        },
        fulfill:()=>route.fulfill({contentType:'text/html; charset=utf-8',body:`<button onclick="document.body.innerHTML='<main>Sua tarefa: escolha uma opção <button onclick=abrir()>Começar a tarefa</button></main>'">Aceito e quero começar</button>
          <script>function abrir(){document.body.innerHTML='<iframe width="950" height="600" data-exlab-frame title="Protótipo" src="https://run.exlab.tech/p/amostra"></iframe>'}
          onmessage=async()=>{await fetch('/api/ingest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({events:[{type:'click'},{type:'task_outcome',payload:{outcome:'success'}}]})});document.body.innerHTML='Quão fácil foi?';}</script>`}),
        continue:op=>{
          expect(op.headers['x-exlab-sintetico']).toBeUndefined();
          return route.fulfill({contentType:'text/html; charset=utf-8',body:longo?`<button onclick="if(++window.n===10)parent.postMessage(1,'*');else this.textContent='Etapa '+(n+1)">Etapa 1</button><script>window.n=0</script>`:'<div style="height:710px">Conteúdo longo</div><button onclick="parent.postMessage(1,\'*\')">Abrir</button>'});
        }
      };
      if(req.method()==='POST')post++;
      return fn(proxy);
    });
    return c;
  }};
  const motor={saldo:()=>({restam:38,gasto:.01}),decidir:async({corpo})=>{
    expect(JSON.stringify(corpo)).not.toMatch(/chave-ficticia|exlab.tech\/t/);
    const d=JSON.parse(corpo.messages[1].content[0].text);
    if(longo)return {acao:'L1',objetivo:'Escolha uma opção',custo:.005};
    if(d.anteriores.length)expect(d.efeitoAnterior).toEqual({numero:1,acao:'Rolar para baixo',observacao:'Conteúdo ou controles da tela mudaram'});
    else expect(d.efeitoAnterior).toBeUndefined();
    return {acao:d.anteriores.length?'L1':'DESCER',objetivo:'Escolha uma opção',custo:.005};
  }};
  await estudarExlab(validarExlab({...base,janela,turnos:longo?10:4}),motor,new AbortController().signal,e=>eventos.push(e),'chave-ficticia',async()=>browser);
  expect(contextos[0]).not.toBe(contextos[1]);
  expect(eventos.filter(e=>e.tipo==='fim').map(e=>e.motivo)).toEqual(Array(2).fill('Sucesso registrado pelo Exlab'));
  expect(eventos.filter(e=>e.fase==='inicio')).toHaveLength(2);
  expect(eventos.filter(e=>e.fase==='fim')).toHaveLength(2);
  if(longo){
    expect(eventos.filter(e=>e.tipo==='passo')).toHaveLength(20);
    expect(eventos.filter(e=>e.numero===10&&e.executada)).toHaveLength(2);
    return;
  }
  expect(eventos.filter(e=>e.tipo==='passo'&&e.rotulo==='Rolar para baixo')).toHaveLength(2);
  expect(eventos.filter(e=>e.executada&&e.numero===1&&e.acao==='DESCER')).toHaveLength(2);
  expect(eventos.filter(e=>e.executada&&e.numero===2&&e.acao==='L1')).toHaveLength(2);
  expect(eventos.filter(e=>e.efeito&&e.numero===1&&e.telaApos)).toHaveLength(2);
  expect(post).toBe(2);
  expect(eventos.filter(e=>e.tipo==='captura')).toHaveLength(janela?4:0);
},35000);
