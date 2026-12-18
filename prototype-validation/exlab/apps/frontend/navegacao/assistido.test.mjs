import {expect,test,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {prepararTela} from './assistido.mjs';
const config={aceite:true,tarefa:'Localize a seção de relatórios.',perfis:'Analista de negócios',regioes:'Sudeste',quantidade:1,turnos:3,anteriores:[],texto:'Painel de gestão. Onde vejo relatórios?',opcoes:['Início','Relatórios']};
const ler=f=>readFileSync(new URL(f,import.meta.url),'utf8');
test('só recebe conteúdo revisado, sem convite no prompt ou aceite automatizado',()=>{
  const p=prepararTela({...config,url:'https://exlab.tech/t/IDFICTICIO'});
  expect(JSON.stringify(p)).not.toMatch(/IDFICTICIO|exlab.tech/);
  expect(p.dados.links.L2).toBe('Relatórios');
  for(const d of [{aceite:false},{texto:'Confirme que é humano'},{opcoes:['Aceito e quero começar']},{opcoes:[]},{texto:'Obrigado pela sua participação.'},{opcoes:['https://exlab.tech/t/id']},{quantidade:2},{anteriores:['A','B','C']},{texto:'nome@empresa.com'}])expect(()=>prepararTela({...config,...d})).toThrow();
});
test('modo assistido pede uma decisão por tela, conserva histórico e exporta sem convite',async()=>{
  const w=new JSDOM(ler('web/index.html'),{url:'https://teste.example/',runScripts:'outside-only'}).window;
  try{
    const el=id=>w.document.getElementById(id),pedidos=[];
    w.HTMLElement.prototype.scrollIntoView=()=>{};
    let download;
    w.Blob=Blob;w.URL.createObjectURL=b=>{download=b;return 'blob:teste';};
    w.HTMLAnchorElement.prototype.click=()=>{};
    w.fetch=async(path,o)=>{
      if(path==='/api/passo'){
        const d=JSON.parse(o.body);prepararTela(d);pedidos.push(d);
        const fim=pedidos.length>1;
        return Response.json({acao:fim?'FIM':'L2',rotulo:fim?undefined:'Relatórios',evidencia:'Relatórios',confirmado:true,custo:0.005,restam:16,gasto:0.02});
      }
      if(path==='/api/saldo'||path.endsWith('.zip'))return Response.json({restam:18,gasto:0.01});
      throw Error('Rota indevida');
    };
    w.eval(ler('web/app.js')+'\n'+ler('web/assistido.js'));
    await vi.waitFor(()=>expect(el('acesso').hidden).toBe(true));
    el('url').value='https://exlab.tech/t/IDFICTICIO';
    el('url').dispatchEvent(new w.Event('input'));
    expect(el('exlab').hidden).toBe(false);
    el('tarefa').value=config.tarefa;el('aceite').checked=true;
    await el('form').onsubmit({preventDefault(){}});
    expect(el('ponte').hidden).toBe(false);
    el('tela').value=config.texto;el('botoes').value=config.opcoes.join('\n');
    await el('decidir').onclick();
    expect(el('etapa').textContent).toContain('Relatórios');
    el('tela').value='Relatórios do mês';el('semOpcoes').checked=true;
    await el('decidir').onclick();
    expect(pedidos[1].anteriores).toEqual(['Relatórios']);
    expect(JSON.stringify(pedidos)).not.toContain('IDFICTICIO');
    expect(el('status').textContent).toContain('1 de 1');
    el('baixar').click();
    expect(await download.text()).not.toContain('IDFICTICIO');
  }finally{w.close();}
});
test('extensão só enumera botões visíveis do protótipo, sem enviar formulários',()=>{
  const dom=new JSDOM('<button>Projetos</button><button>Enviar</button><form><button>Consulta</button></form><button disabled>Equipe</button>',{url:'https://run.exlab.tech/p/teste',runScripts:'outside-only'});
  const w=dom.window;
  try{
    Object.defineProperty(w.HTMLElement.prototype,'innerText',{get(){return this.textContent;}});
    w.HTMLElement.prototype.checkVisibility=()=>true;
    w.HTMLElement.prototype.getBoundingClientRect=()=>({left:0,top:0,width:30,height:30});
    w.document.elementFromPoint=()=>w.document.querySelector('button');
    const f=ler('extensao/fundo.js').split('chrome.runtime.onMessage')[0];
    expect(w.eval(f+';observar()')).toBeUndefined();
    expect(w.eval('((top)=>{'+f+';return observar();})({})').opcoes).toEqual(['Projetos']);
  }finally{w.close();}
});

test('não usa a escala de facilidade como prova nem pede decisão sobre botões ambíguos',()=>{
  expect(()=>prepararTela({...config,texto:'Quão fácil foi? 1 2 3 4 5 6 7'})).toThrow(/questionário/);
  expect(()=>prepararTela({...config,opcoes:['Ativar',' ativar ']})).toThrow(/repetidas/);
});
test('distingue versões, revalida a linha antes do clique e isola o diálogo',()=>{
  const w=new JSDOM('<table><tr><td>v 3</td><td><button>Ativar</button></td></tr><tr><td>v 1</td><td><button>Ativar</button></td></tr></table>',{url:'https://run.exlab.tech/p/teste',runScripts:'outside-only'}).window;
  try{
    Object.defineProperty(w.HTMLElement.prototype,'innerText',{get(){return this.textContent;}});
    w.HTMLElement.prototype.checkVisibility=()=>true;
    const botoes=()=>Array.from(w.document.querySelectorAll('button'));
    w.HTMLElement.prototype.getBoundingClientRect=function(){return {left:botoes().indexOf(this)*50,top:0,width:30,height:30};};
    w.document.elementFromPoint=x=>botoes()[Math.floor(x/50)];
    const f=ler('extensao/fundo.js').split('chrome.runtime.onMessage')[0];
    const lerTela=w.eval('((top)=>{'+f+';return observar;})({})');
    const antes=lerTela(),cliques=[];
    botoes().forEach((b,i)=>b.onclick=()=>cliques.push(i));
    expect(antes.opcoes).toEqual(['v3 · Ativar','v1 · Ativar']);
    expect(lerTela({i:1,antes})).toBe(true);
    w.document.querySelector('td').textContent='v 1';
    expect(lerTela({i:1,antes})).toBe(false);
    expect(lerTela({i:1,antes:lerTela()})).toBe(false);
    expect(cliques).toEqual([1]);
    w.document.body.insertAdjacentHTML('beforeend','<nav><button>Histórico</button></nav><button role="tab">Histórico</button>');
    expect(lerTela().opcoes.slice(-2)).toEqual(['Menu · Histórico','Aba · Histórico']);
    w.document.body.insertAdjacentHTML('beforeend','<dialog open>Revisar<button>Ativar v1</button></dialog>');
    expect(lerTela()).toEqual({texto:'RevisarAtivar v1',opcoes:['Ativar v1']});
  }finally{w.close();}
});
