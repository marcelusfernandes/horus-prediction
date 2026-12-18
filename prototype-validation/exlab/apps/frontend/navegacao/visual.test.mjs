import {expect,test,vi} from 'vitest';
import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
import {prepararVisual} from './visual.mjs';
import {interpretar,modelo} from './estudo.mjs';
const ler=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const jpeg='data:image/jpeg;base64,'+Buffer.from('ffd8ffc000110801000200'+'00'.repeat(80)+'ffd9','hex').toString('base64');
const base={quantidade:1,visual:true,aceite:true,turnos:3,regioes:'Sudeste',perfis:'Visitante',anteriores:[],centros:[[120,300],[300,400]],imagem:jpeg};
test('a tarefa inicial está só nos pixels e o modelo escolhe entre posições atuais',()=>{
  const {corpo,dados}=prepararVisual({...base,objetivo:'Resposta pronta',tarefa:'Resposta pronta',url:'privado',opcoes:['Rótulo secreto']});
  expect(JSON.stringify(corpo)).not.toMatch(/Resposta pronta|privado|Rótulo secreto|exlab.tech/);
  expect(corpo.messages[1].content[1].image_url.url).toBe(jpeg);
  expect(dados.links).toEqual({L1:[120,300],L2:[300,400]});
  const r=acao=>({model:modelo,usage:{cost:.005},choices:[{message:{tool_calls:[{function:{name:'agir',arguments:JSON.stringify({tarefa:'Escolher horário',acao,evidencia:'12h',percepcao:'Vejo a agenda.',duvida:'Qual horário?'})}}]}}]});
  expect(interpretar(r('FIM'),dados).confirmado).toBe(false);
  expect(()=>interpretar(r('L3'),dados)).toThrow();
  expect(interpretar(r('L2'),prepararVisual({...base,anteriores:['Botão'],objetivo:'Meta original'}).dados).objetivo).toBe('Meta original');
});
test('sem aceite, captura válida ou alvos distintos não há chamada',()=>{
  for(const d of [{aceite:false},{quantidade:2},{imagem:'https://example.org'},{imagem:'data:image/jpeg;base64,YQ=='},{centros:[[300,300],[300,300]]},{centros:[[1200,12]]},{anteriores:['A']},{perfis:'user@test.org'}])expect(()=>prepararVisual({...base,...d})).toThrow();
});
test.each(['normal','estagnada','invalida'])('extensão simulada, uma escolha por nova tela, sem instrução digitada (%s)',async modo=>{
  const w=new JSDOM(ler('web/index.html'),{url:'https://horus.example/',runScripts:'outside-only'}).window;
  try{
    const el=id=>w.document.getElementById(id),canal=el('canalVisual'),pedidos=[],cliques=[];
    w.HTMLElement.prototype.scrollIntoView=()=>{};
    w.fetch=async(path,o)=>{
      if(path==='/api/visual'){
        const d=JSON.parse(o.body);prepararVisual(d);pedidos.push(d);
        return Response.json({acao:pedidos.length===1?'L2':'FIM',objetivo:'Selecionar turno',evidencia:'Turno',custo:.004,restam:14,gasto:.02});
      }
      return Response.json({restam:18,gasto:.01});
    };
    w.eval(['app','assistido','visual'].map(f=>ler('web/'+f+'.js')).join('\n'));
    await vi.waitFor(()=>expect(el('acesso').hidden).toBe(true));
    el('url').value='https://exlab.tech/t/CHAVEPRIVADA';
    el('url').dispatchEvent(new w.Event('input'));el('aceite').checked=true;
    el('disponivel').hidden=false;el('visual').checked=true;
    el('visual').dispatchEvent(new w.Event('change'));
    expect(el('tarefa').required).toBe(false);
    let n=0;
    const resp=d=>canal.dispatchEvent(new w.CustomEvent('resposta',{detail:JSON.stringify(d)}));
    canal.addEventListener('pedido',e=>{
      const {id,acao,i,chave}=JSON.parse(e.detail);
      if(acao==='armar')setTimeout(()=>resp({tipo:'iniciou'}),5);
      if(acao==='foto')return resp({id,imagem:jpeg,opcoes:['Manhã','Tarde'],centros:base.centros,chave:modo==='estagnada'?'A':String(++n)});
      if(acao==='executar'){
        if(modo==='invalida')return resp({id,erro:true});
        cliques.push({i,chave});return resp({id,clicou:true});
      }
      resp({id});
    });
    await el('form').onsubmit({preventDefault(){}});
    expect(pedidos.length).toBe(modo==='normal'?2:1);
    expect(cliques.map(c=>c.i)).toEqual(modo==='invalida'?[]:[1]);
    expect(JSON.stringify(pedidos)).not.toContain('CHAVEPRIVADA');
    if(modo==='normal')expect(pedidos[1].anteriores).toEqual(['Tarde']);
    expect(el('status').textContent).not.toContain('1 de 1');
    if(modo!=='normal')expect(el('status').textContent).toContain('interrompido');
  }finally{w.close();}
});

test('reordenar os alvos invalida a decisão, um novo clique depende da posição atual',()=>{
  const w=new JSDOM('<button>Selecionar</button><button>Selecionar</button>',{url:'https://run.exlab.tech/p/ficticio',runScripts:'outside-only'}).window;
  try{
    Object.defineProperty(w.document,'visibilityState',{value:'visible'});
    Object.defineProperty(w.HTMLElement.prototype,'innerText',{get(){return this.textContent;}});
    w.HTMLElement.prototype.checkVisibility=()=>true;
    const botoes=Array.from(w.document.querySelectorAll('button'));
    let ordem=[...botoes];
    w.HTMLElement.prototype.getBoundingClientRect=function(){return {left:ordem.indexOf(this)*150,top:0,width:100,height:50};};
    w.document.elementFromPoint=x=>ordem[Math.floor(x/150)];
    const f=ler('extensao/fundo.js').split('chrome.runtime.onMessage')[0];
    const lerTela=w.eval('((top)=>{'+f+';return observar;})({})');
    const antes=lerTela(null,true),cliques=[];
    botoes.forEach((b,i)=>b.onclick=()=>cliques.push(i));
    expect(antes.centros).toEqual([[50,25],[200,25]]);
    ordem.reverse();
    expect(lerTela({i:1,antes},true)).toBe(false);
    expect(cliques).toEqual([]);
    const nova=lerTela(null,true);
    expect(nova.centros).toEqual([[200,25],[50,25]]);
    expect(lerTela({i:0,antes:nova},true)).toBe(true);
    expect(cliques).toEqual([0]);
    w.document.body.insertAdjacentHTML('beforeend','<input type="password">');
    expect(lerTela(null,true)).toBeUndefined();
  }finally{w.close();}
});

test('a décima decisão comporta nove ações longas sem excluir alvos nem a meta',()=>{
  const anteriores=Array.from({length:9},(_,i)=>i+' '+'á'.repeat(70));
  const centros=Array.from({length:24},(_,i)=>[500,i*30]);
  const objetivo='Selecionar a opção pretendida';
  const args={...base,turnos:10,anteriores,centros,objetivo};
  const {dados}=prepararVisual(args);
  expect(dados.anteriores.at(-1)).toBe(anteriores.at(-1));
  expect(dados.tarefa).toBe(objetivo);
  expect(Object.keys(dados.links)).toHaveLength(24);
  expect(anteriores).toHaveLength(9);
  expect(()=>prepararVisual({...args,anteriores:[...anteriores,'Etapa extra']})).toThrow();
});
