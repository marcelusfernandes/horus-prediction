import {test,expect,vi} from 'vitest';
import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
import {estudarExlab} from './exlab.mjs';

const ler=f=>readFileSync(new URL('./web/'+f,import.meta.url),'utf8');
const ids=Array.from({length:10},(_,n)=>n+1);
const ordem=[4,10,7,1,5,3,9,8,2,6];
const pessoa=(id,lote='A')=>({tipo:'pessoa',id,perfil:lote+'-perfil['+id+']',regiao:lote+'-região['+id+']'});
const passo=(id,numero=1,lote='A')=>{
  const tag=lote+'['+id+','+numero+']';
  return {tipo:'passo',exlab:true,visual:true,id,numero,acao:'L2',titulo:'Tela'+tag,rotulo:'Clique'+tag,
    objetivo:'Objetivo'+tag,percepcao:'Percepção'+tag,duvida:'Dúvida'+tag,evidencia:'Evidência'+tag,
    observacao:'Contexto'+tag,opcoes:['Controle'+tag],modelo:'Simulado',provedor:'Local',custo:0.001};
};
const fim=(id,lote='A')=>({tipo:'fim',id,motivo:lote+'-final['+id+']',ms:1000*id,metricas:{cliques:id,eventos:id+1,acoes:id,resultado:'success'}});
const concluido={tipo:'concluido'};
const fragmento=eventos=>new TextEncoder().encode(eventos.map(e=>JSON.stringify(e)+'\n').join(''));
function intercalar(lote='A'){
  return [...ids.map(i=>pessoa(i,lote)),...ordem.map(i=>passo(i,1,lote)),
    ...ids.map(i=>({tipo:'resultado',id:i,texto:lote+'-efeito['+i+']',numero:1})),
    ...ordem.toReversed().map(i=>passo(i,2,lote)),...ids.toReversed().map(i=>fim(i,lote)),concluido];
}

async function preparar(t){
  const html=ler('index.html').replace('<html lang="pt-BR">','<html lang="pt-BR" data-bots="ativo">').replace(/<!-- assistido -->[\s\S]*?<!-- fim assistido -->/g,'');
  const w=new JSDOM(html,{runScripts:'outside-only',url:'https://horus.example/'}).window;
  t.onTestFinished(()=>w.close());
  const el=id=>w.document.getElementById(id);
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.TextDecoderStream=TextDecoderStream;
  w.Blob=Blob;
  let arquivo,proximo;
  w.HTMLAnchorElement.prototype.click=()=>{};
  w.URL.createObjectURL=b=>{arquivo=b;return 'blob:ficticio';};
  w.URL.revokeObjectURL=()=>{};
  w.fetch=async path=>{
    if(path==='/api/estudo')return new Response(proximo);
    if(path==='/api/saldo')return Response.json({restam:40,gasto:0});
    throw Error('Acesso inesperado');
  };
  w.eval(['app.js','assistido.js','visual.js'].map(ler).join('\n'));
  await vi.waitFor(()=>expect(el('acesso').hidden).toBe(true));
  el('url').value='https://exlab.tech/t/identificador-ficticio';
  el('url').dispatchEvent(new w.Event('input'));
  el('quantidade').value='10';
  const iniciar=(eventos,lote='A')=>{
    el('perfis').value=ids.map(id=>pessoa(id,lote).perfil).join('\n');
    el('regioes').value=ids.map(id=>pessoa(id,lote).regiao).join('\n');
    el('aceite').checked=true;
    proximo=Array.isArray(eventos)?fragmento(eventos):eventos;
    return el('form').onsubmit({preventDefault(){}});
  };
  const exportar=async()=>{
    expect(el('baixar').hidden).toBe(false);
    el('baixar').click();
    const total=await arquivo.text();
    expect(total).not.toContain('identificador-ficticio');
    const [texto,dados]=total.split('\nRegistro das decisões\n');
    return {texto,json:JSON.parse(dados),cartoes:[...el('visitas').querySelectorAll('article')],total};
  };
  const documento=async()=>{el('json').click();return JSON.parse(await arquivo.text());};
  return {el,iniciar,exportar,documento};
}

test('dez personas intercaladas com finais inversos mantêm a mesma associação nos cartões, texto e JSON',async t=>{
  const {iniciar,exportar}=await preparar(t);
  const enviados=intercalar();
  await iniciar(enviados);
  const {texto,json,cartoes}=await exportar();
  expect(json.slice(1)).toEqual(enviados);
  expect(cartoes).toHaveLength(10);
  const blocos=texto.split(/(?=Participante \d+ · )/).slice(1);
  expect(blocos).toHaveLength(10);
  for(const id of ids){
    const cartao=cartoes[id-1],bloco=blocos[id-1];
    const eventos=json.filter(e=>e.id===id);
    expect(eventos.map(e=>e.tipo)).toEqual(['pessoa','passo','resultado','passo','fim']);
    const marcas=[eventos[0].perfil,eventos[0].regiao,eventos[2].texto,eventos[4].motivo];
    for(const e of [eventos[1],eventos[3]])marcas.push(e.rotulo,e.titulo,e.objetivo,e.percepcao,e.duvida,e.evidencia,e.observacao,...e.opcoes);
    for(const marca of marcas){
      expect(cartao.textContent).toContain(marca);
      expect(bloco).toContain(marca);
    }
    for(const s of [cartao.textContent,bloco]){
      const titulares=[...s.matchAll(/\[(\d+)(?:,\d+)?\]/g)].map(m=>Number(m[1]));
      expect(titulares).toEqual(marcas.map(()=>id));
    }
  }
});

test('erro com ID encerra só a persona afetada e as nove demais continuam',async t=>{
  const {el,iniciar,exportar}=await preparar(t);
  const eventos=intercalar();
  eventos.splice(20,0,{tipo:'erro',id:7,texto:'Falha simulada no navegador'});
  await iniciar(eventos);
  const {json,cartoes}=await exportar();
  expect(el('status').textContent).toContain('1 interrompido · 9 avaliáveis');
  expect(el('status').textContent).toContain('9 de 10 com sucesso');
  expect(cartoes[6].textContent).toContain('Falha simulada no navegador');
  expect(json.filter(e=>e.tipo==='fim')).toHaveLength(10);
  expect(json.filter(e=>e.tipo==='passo')).toHaveLength(19);
  expect(json.filter(e=>e.tipo==='concluido')).toHaveLength(1);
});

test('cancelar em 3/4/3 descarta eventos tardios e o lote seguinte começa limpo',async t=>{
  const {el,iniciar,exportar}=await preparar(t);
  let fonte;
  const canal=new ReadableStream({start(c){fonte=c;}});
  const rodando=iniciar(canal);
  fonte.enqueue(fragmento([...ids.map(i=>pessoa(i)),...ids.slice(0,7).map(i=>passo(i)),...ids.slice(0,3).map(i=>fim(i))]));
  await vi.waitFor(()=>expect(el('visitas').querySelectorAll('.passo')).toHaveLength(7));
  el('parar').click();
  if(fonte.desiredSize>0){
    fonte.enqueue(fragmento([{...passo(4,2),rotulo:'Tardio'},fim(4),concluido]));
    fonte.close();
  }
  await rodando;
  const parcial=await exportar();
  expect(el('status').textContent).toContain('3 não iniciados · 4 interrompidos · 3 avaliáveis');
  expect(el('status').textContent).toContain('7 decisões · US$ 0,007000');
  expect(parcial.total).not.toContain('Tardio');
  expect(parcial.json.filter(e=>e.tipo==='fim')).toHaveLength(10);
  expect(parcial.json.filter(e=>e.tipo==='fim'&&e.cancelado)).toHaveLength(7);
  expect(parcial.json.some(e=>e.tipo==='concluido')).toBe(false);
  for(const id of ids.slice(3))expect(parcial.cartoes[id-1].textContent).toContain(id<=7?'Interrompido':'não iniciada');
  await iniciar(intercalar('B'),'B');
  const novo=await exportar();
  expect(novo.total).not.toMatch(/Tardio|A-perfil|A-final|A\[|cancelado|Estudo parcial/);
  expect(novo.json.slice(1)).toEqual(intercalar('B'));
  expect(novo.cartoes).toHaveLength(10);
});

test('deduplica resultados e decisões, ignora finais conflitantes e conclusão precoce',async t=>{
  const {iniciar,el,exportar}=await preparar(t);
  const eventos=intercalar();
  const repetidos=[...eventos.slice(0,21),eventos[20],concluido,{...eventos[10],custo:1,rotulo:'Duplicado'},
    ...eventos.slice(21,41),{...fim(10),motivo:'Conflito',metricas:{resultado:'wrong'}},...eventos.slice(41),concluido];
  await iniciar(repetidos);
  const {json,cartoes}=await exportar();
  expect(json.slice(1)).toEqual(eventos);
  expect(el('status').textContent).toContain('20 decisões · US$ 0,020000');
  expect(cartoes[0].textContent.match(/A-efeito/g)).toHaveLength(1);
});

test('a falha inesperada de uma sessão não fecha o navegador enquanto as demais estão ativas',async()=>{
  const eventos=[],fechar=vi.fn(async()=>{});
  const participar=async(b,estudo,p,motor,sinal,emitir)=>{
    emitir(p);
    if(p.id===5)throw Error('conteúdo confidencial');
    await new Promise(resolve=>setTimeout(resolve,10));
    emitir(passo(p.id));emitir(fim(p.id));
  };
  await estudarExlab({pessoas:ids.map(i=>pessoa(i))},{},new AbortController().signal,e=>eventos.push(e),'ficticio',async()=>({close:fechar}),participar);
  expect(eventos.filter(e=>e.tipo==='fim')).toHaveLength(10);
  expect(eventos.filter(e=>e.metricas?.resultado==='success')).toHaveLength(9);
  expect(JSON.stringify(eventos)).not.toContain('confidencial');
  expect(fechar).toHaveBeenCalledOnce();
});

test('confirmação tardia sem vínculo pertence à sessão e não ao último turno',async t=>{
  const {iniciar,documento}=await preparar(t);
  const eventos=ids.map(i=>pessoa(i));
  eventos.push(passo(1),{tipo:'resultado',id:1,numero:1,executada:true,acao:'L2',texto:'Clique T1'},
    {...passo(1,2),acao:'AJUDA',rotulo:undefined},
    {tipo:'resultado',id:1,numero:1,efeito:true,telaApos:'tela-b',texto:'Conteúdo mudou'},
    fim(1),...ids.slice(1).map(i=>({...fim(i),metricas:{resultado:null}})),concluido);
  await iniciar(eventos);
  const [p]=(await documento()).participantes;
  expect(p.fim.metricas.resultado).toBe('success');
  expect(p.turnos.map(t=>t.desfechoRegistrado)).toEqual([undefined,undefined]);
  expect(p.turnos[0].efeitos).toHaveLength(2);
  expect(p.turnos[1].efeitos).toEqual([]);
  expect(p.turnos[1].faz.estado).toBe('decisão sem interação');
  expect(p.turnos[0].proximaTela).toBe('tela-b');
});
test('chamadas cobradas sem decisão contam uma única vez no relatório parcial',async t=>{
  const {iniciar,documento}=await preparar(t);
  const consumo={tipo:'consumo',id:1,numero:1,etapa:'perceber',custo:.008};
  await iniciar([...ids.map(i=>pessoa(i)),consumo,consumo,{...consumo,etapa:'agir',custo:.012},
    ...ids.map(i=>({tipo:'fim',id:i,motivo:'Interrompido · decisão inválida'})),concluido]);
  const doc=await documento();
  expect(doc.participantes[0].custo).toBeCloseTo(.02);
  expect(doc.participantes[0].turnos).toHaveLength(0);
  expect(doc.resumo).toContain('0,020000');
});

test('pico real exclui preparações e sessões sem leitura e acumula intervalos de pico',async t=>{
  const {iniciar,documento}=await preparar(t);
  const marca=(id,fase,loteMs)=>({tipo:'navegacao',id,fase,loteMs});
  await iniciar([...ids.map(i=>pessoa(i)),marca(1,'inicio',10),marca(2,'inicio',15),marca(2,'fim',20),
    marca(3,'inicio',27),marca(1,'fim',30),marca(3,'fim',45),...ids.map(i=>fim(i)),concluido]);
  const {simultaneidade}=await documento();
  expect(simultaneidade.pico).toBe(2);
  expect(simultaneidade.duracaoMs).toBe(8);
});
