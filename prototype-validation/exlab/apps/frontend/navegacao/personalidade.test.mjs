import {expect,test} from 'vitest';
import {sortear,instrumentar,calcular} from './personalidade.mjs';
import {arquivos} from './arquivo.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const grupo=semente=>{
  const estudo={pessoas:Array.from({length:10},(_,i)=>({id:i+1,perfil:'Visitante',regiao:'Sul'}))};
  sortear(estudo,semente,['Baixíssima','Média']);
  return estudo;
};
test('grupo sorteado e repetível, com nomes e traços individuais',()=>{
  const a=grupo();
  expect(grupo(a.semente)).toEqual(a);
  expect(grupo()).not.toEqual(a);
  expect(()=>grupo('invalida')).toThrow();
  expect(new Set(a.pessoas.map(p=>p.nome)).size).toBe(10);
  expect(new Set(a.pessoas.map(p=>JSON.stringify(p.ocean))).size).toBe(10);
  for(const p of a.pessoas)expect(Object.values(p.ocean).every(v=>v>=0&&v<=10)).toBe(true);
});
test('arquivo por execução, convite e imagens ausentes, inclusive em lote interrompido',()=>{
  const pasta=mkdtempSync(join(tmpdir(),'horus-arq-'));
  try{
    const a=arquivos(pasta),id='1234567890123-aabbccddeeff0011';
    const salvar=a.documento(id,{exlab:true,url:'https://exlab.tech/t/tokenTeste',quantidade:2});
    salvar({tipo:'inicio',execucao:id});
    salvar({tipo:'captura',imagem:'IMAGEM'});
    salvar({tipo:'passo',id:2,percepcao:'tokenTeste'});
    expect(a.listar()).toEqual([id]);
    expect(JSON.stringify(a.ler(id))).not.toMatch(/tokenTeste|IMAGEM/);
    expect(()=>a.ler('../privado')).toThrow();
  }finally{rmSync(pasta,{recursive:true,force:true});}
});

import {preparar,criarMotor} from './estudo.mjs';
import {writeFileSync} from 'node:fs';
test('nova reserva somente por opção explícita e dentro do teto financeiro',()=>{
  const pasta=mkdtempSync(join(tmpdir(),'horus-orc-'));
  try{
    const caminho=join(pasta,'uso');
    for(const [n,custo,restante] of [[62,.01,40],[62,.029,2],[102,.01,0],[62,.03,0]]){
      writeFileSync(caminho,Array(n).fill('{"inicio":1}\n'+JSON.stringify({custo})).join('\n'));
      const m=criarMotor(caminho,'teste',fetch,62);
      expect(m.saldo().restam).toBe(0);
      expect(m.saldo(true).restam).toBe(restante);
    }
  }finally{rmSync(pasta,{recursive:true,force:true});}
});

test('faixa manual balanceada, reproduzível e independente de perfil, região e OCEAN',()=>{
  const base=grupo('1234567890abcdef');
  const niveis=base.pessoas.map(p=>p.digitalizacao);
  expect([...new Set(niveis)].sort()).toEqual(['Baixa','Baixíssima','Média'].sort());
  expect(['Baixíssima','Baixa','Média'].map(n=>niveis.filter(v=>v===n).length).sort()).toEqual([3,3,4]);
  const inverso={pessoas:base.pessoas.map(({id})=>({id,regiao:'Norte',perfil:'Outro'}))};
  sortear(inverso,base.semente,['Baixíssima','Média']);
  expect(inverso.pessoas.map(p=>p.digitalizacao)).toEqual(niveis);
  sortear(inverso,base.semente,['Muito alta','Muito alta']);
  expect(inverso.pessoas.every(p=>p.digitalizacao==='Muito alta')).toBe(true);
  for(const [i,p] of inverso.pessoas.entries()){
    expect(p.ocean).toEqual(base.pessoas[i].ocean);
    expect(p.nome).toBe(base.pessoas[i].nome);
  }
  for(const invalida of [null,'Alta',[],['Alta','Média'],['Baixa','Inválida'],['Média'],['Média','Alta','Alta']])
    expect(()=>sortear(inverso,base.semente,invalida)).toThrow(/digitalização/);
});

import {faixaDoPerfil} from './personalidade.mjs';
import {interpretar,modelo} from './estudo.mjs';
test.each([
  ['Público de baixíssima a média digitalização',['Baixíssima','Média']],
  ['digitalizacao: baixissima/media',['Baixíssima','Média']],
  ['Alta renda, baixa familiaridade digital',['Baixa','Baixa']],
  ['Experiência intermediária em tecnologia',['Média','Média']],
  ['Digitalização entre alta e muito alta',['Alta','Muito alta']],
  ['Classe média com alta escolaridade',undefined],
  ['Sem experiência digital',undefined]
])('faixa explícita do perfil %s', (perfil,faixa)=>expect(faixaDoPerfil(perfil)).toEqual(faixa));

test('distribuição independente por faixa e por perfil no mesmo estudo',()=>{
  const lote={pessoas:Array.from({length:6},(_,i)=>({id:i+1,perfil:i%2?'digitalização alta':'digitalização de baixíssima a média'}))};
  sortear(lote,'0123456789abcdef');
  expect(lote.faixaDigitalizacao).toBeUndefined();
  expect(lote.pessoas.filter(p=>p.id%2===0).every(p=>p.digitalizacao==='Alta')).toBe(true);
  expect(new Set(lote.pessoas.filter(p=>p.id%2).map(p=>p.digitalizacao))).toEqual(new Set(['Baixíssima','Baixa','Média']));
});

function pedido(p,visual){
  const {corpo,dados}=preparar(p,'Consultar preços',{titulo:'Plano',texto:'Plano',links:[{texto:'Assinar'}]},[]);
  if(visual){
    dados.visual=true;
    corpo.messages[1].content=[{text:JSON.stringify({...dados,rotulos:{L1:'Assinar'},rolagem:['DESCER']})},{type:'image_url',image_url:{url:'amostra'}}];
  }
  return {corpo,dados};
}
function simular(entradas,escolher){
  return {async decidir({corpo,dados}){
    const m=corpo.messages[1].content;
    const entrada=JSON.parse(Array.isArray(m)?m[0].text:m);
    if(Array.isArray(m))expect(m[1].image_url.url).toBe('amostra');
    const schema=corpo.tools[0].function.parameters;
    expect(corpo.tools[0].function.name).toBe(dados.etapa);
    expect(corpo.messages[0].content).toContain('Não force erros');
    if(dados.etapa==='perceber'){
      expect(schema.properties.acao).toBeUndefined();
      if(dados.visual)for(const k of ['rotulos','rolagem','links'])expect(entrada[k]).toBeUndefined();
    }else{
      expect(schema.required).toContain('fala');
      expect(schema.properties.acao.enum).toEqual(['L1','FIM','SAIR','AJUDA']);
      expect(entrada.relacao).toBeDefined();
    }
    entradas.push(entrada);
    const args=escolher(entrada,dados);
    return interpretar({model:modelo,usage:{cost:dados.etapa==='agir'?.01:.008},
      choices:[{message:{tool_calls:[{function:{name:dados.etapa,arguments:JSON.stringify(args)}}]}}]},dados);
  }};
}
const ler=(evento='neutro')=>({evento,intensidade:'alto',clareza:'baixo',esforco:'alto',evidencia:'Plano',tomDeVoz:'Direto'});
const agir={acao:'AJUDA',tarefa:'Consultar preço',evidencia:'Plano',percepcao:'Não vi o preço',duvida:'Onde está?',fala:'Pode me ajudar?'};
test('notas explícitas em perfis contrastantes com a mesma semente',()=>{
  const criar=n=>{
    const lote={pessoas:[{id:1,perfil:'Digitalização '+n+'/10',regiao:'Sul'}]};
    sortear(lote,'1234567890abcdef');
    return lote.pessoas[0];
  };
  expect(criar(1)).toMatchObject({digitalizacao:'Baixíssima',digitalBase:1});
  expect(criar(10)).toMatchObject({digitalizacao:'Muito alta',digitalBase:10,ocean:criar(1).ocean,nome:criar(1).nome});
  for(let n=1;n<=10;n++)expect(criar(n).digitalBase).toBe(n);
});
test('o estado chega antes da escolha em texto e imagem, sem contaminar a outra sessão',async()=>{
  const {pessoas}=grupo('1234567890abcdef'),entradas=[];
  const m=instrumentar(simular(entradas,(e,d)=>d.etapa==='agir'?agir:ler(e.id===1&&!e.falaAnterior?'sobrecarga':'neutro')),pessoas);
  const [a,b]=await Promise.all(pessoas.slice(0,2).map(p=>m.decidir(pedido(p,p.id===1))));
  const c=await m.decidir(pedido(pessoas[0],false));
  expect(a.custo).toBeCloseTo(.018);
  expect(a.phb.variacao.rel.irritacao).toBeGreaterThan(0);
  expect(a.digitalAtual).toBeLessThan(a.digitalBase);
  expect(a.phb.variacao.identidade.digitalizacao).toBeCloseTo(a.digitalAtual-a.digitalBase);
  expect(a.phb.snapshot.identidade).toEqual({digitalizacao:a.digitalAtual});
  expect(c.phb.antes).toEqual(a.phb.snapshot);
  expect(c.digitalAtual).toBeGreaterThan(a.digitalAtual);
  expect(entradas.filter(x=>x.id===1)[1]).toMatchObject({digitalAtual:a.digitalAtual,ocean:a.phb.snapshot.ocean,relacao:a.phb.snapshot.rel});
  expect(entradas.filter(x=>x.id===1)[2]).toMatchObject({falaAnterior:a.fala,tomDeVoz:'Direto',digitalAtual:a.digitalAtual});
  expect(b.phb.snapshot.ocean).toEqual(pessoas[1].ocean);
  expect(b.phb.variacao.rel.confianca).toBe(0);
  expect(b.digitalAtual).toBe(b.digitalBase);
  expect((await calcular(pessoas[0].ocean,[{tipo:'sobrecarga',intensidade:.75}],a.digitalBase)).snapshot).toEqual(a.phb.snapshot);
});
test.each([0,1,10])('inferência %i uma vez, inclusive ausência de pistas',async notaDigital=>{
  const lote={pessoas:[{id:1,perfil:'Visitante',regiao:'Sul'}]},entradas=[];
  sortear(lote);
  const motor=instrumentar(simular(entradas,(e,d)=>{
    if(d.etapa==='agir')return agir;
    expect(d.inferirDigital).toBe(!e.falaAnterior);
    expect(d.gerarTom).toBe(!e.falaAnterior);
    return {...ler(),notaDigital,clareza:e.falaAnterior?'alto':'medio'};
  }),lote.pessoas);
  const a=await motor.decidir(pedido(lote.pessoas[0],true));
  const b=await motor.decidir(pedido(lote.pessoas[0],false));
  expect(a.digitalBase).toBe(notaDigital||undefined);
  expect(b.digitalAtual).toBe(a.digitalBase);
  expect(b.mudancas).toEqual({clareza:{antes:'medio',depois:'alto'}});
  expect(entradas[1].tomDeVoz).toBe('Direto');
  expect(entradas[1].digitalizacao).toBe(notaDigital===0?'Não informada':notaDigital===1?'Baixíssima':'Muito alta');
});
test('leitura inválida ou cancelada jamais dispara a segunda chamada',async()=>{
  for(const cancelar of [true,false]){
    const {pessoas}=grupo(),entradas=[],ac=new AbortController();
    const m=instrumentar(simular(entradas,()=>{
      if(cancelar)ac.abort();
      return cancelar?ler():{...ler(),acao:'L1'};
    }),pessoas);
    await expect(m.decidir(pedido(pessoas[0],false),ac.signal)).rejects.toThrow();
    expect(entradas).toHaveLength(1);
  }
});
test('pedido de ajuda não vira clique nem sucesso em uma página pública',async()=>{
  const {estudar}=await import('./estudo.mjs');
  const {pessoas}=grupo('1234567890abcdef');
  const entradas=[],eventos=[];
  const motor=instrumentar({...simular(entradas,(e,d)=>d.etapa==='agir'?agir:ler('rotulo_confuso')),saldo:()=>({restam:10})},pessoas,e=>eventos.push(e));
  const endereco='https://example.org/';
  await estudar({pessoas:pessoas.slice(0,1),tarefa:'Consultar preço',url:endereco,turnos:3},motor,new AbortController().signal,
    e=>eventos.push(e),async()=>({url:endereco,titulo:'Plano',texto:'Plano',links:[{texto:'Abrir',url:endereco+'proximo'}]}));
  expect(eventos.filter(e=>e.tipo==='passo')).toHaveLength(1);
  expect(eventos.some(e=>e.executada)).toBe(false);
  expect(eventos.at(-1).motivo).toContain('Pediu ajuda');
  expect(eventos.findIndex(e=>e.tipo==='leitura')).toBeLessThan(eventos.findIndex(e=>e.tipo==='passo'));
});
test('o motor conserva o limite, reporta a leitura paga e não tenta ação se a reserva acabar',async()=>{
  const pasta=mkdtempSync(join(tmpdir(),'horus-leitura-'));
  try{
    const {pessoas}=grupo(),eventos=[];
    const modeloLocal=async()=>Response.json({model:modelo,usage:{cost:.008},choices:[{message:{tool_calls:[
      {function:{name:'perceber',arguments:JSON.stringify(ler())}}]}}]});
    const m=instrumentar(criarMotor(join(pasta,'uso'),'teste',modeloLocal,1),pessoas,e=>eventos.push(e));
    await expect(m.decidir(pedido(pessoas[0],false),new AbortController().signal)).rejects.toThrow(/limite/);
    expect(eventos.filter(e=>e.tipo==='consumo')).toEqual([{tipo:'consumo',id:1,numero:1,etapa:'perceber',custo:.008}]);
    expect(m.saldo().gasto).toBe(.008);
  }finally{rmSync(pasta,{recursive:true,force:true});}
});

test('decisão inválida após leitura paga deixa o custo rastreável sem clique',async()=>{
  const pasta=mkdtempSync(join(tmpdir(),'horus-invalido-'));
  try{
    const {pessoas}=grupo(),eventos=[];
    const local=async(url,op)=>{
      const name=JSON.parse(op.body).tools[0].function.name;
      const args=name==='perceber'?ler():{...agir,acao:'L999'};
      return Response.json({model:modelo,usage:{cost:name==='perceber'?.008:.012},choices:[{message:{tool_calls:[
        {function:{name,arguments:JSON.stringify(args)}}]}}]});
    };
    const arquivo=join(pasta,'uso');
    const m=instrumentar(criarMotor(arquivo,'teste',local,2),pessoas,e=>eventos.push(e));
    await expect(m.decidir(pedido(pessoas[0],false),new AbortController().signal)).rejects.toThrow(/fora das opções/);
    const custos=eventos.filter(e=>e.tipo==='consumo');
    expect(custos.map(e=>e.etapa)).toEqual(['perceber','agir']);
    expect(custos.reduce((s,e)=>s+e.custo,0)).toBeCloseTo(.02);
    expect(criarMotor(arquivo,'teste',local,2).saldo()).toMatchObject({restam:0,gasto:.02});
  }finally{rmSync(pasta,{recursive:true,force:true});}
});

test('leituras em ordem inversa mantêm efeitos e estado por participante',async()=>{
  const {pessoas}=grupo('1234567890abcdef'),entradas=[];
  const base=simular(entradas,(e,d)=>d.etapa==='agir'?agir:ler(e.id===1?'rotulo_confuso':'neutro'));
  let liberar;
  const aguardar=new Promise(resolve=>{liberar=resolve;});
  const m=instrumentar({async decidir(p){
    if(p.dados.id===1&&p.dados.etapa==='perceber')await aguardar;
    return base.decidir(p);
  }},pessoas);
  const primeiro=m.decidir(pedido(pessoas[0],false));
  const b=await m.decidir(pedido(pessoas[1],false));
  liberar();
  const a=await primeiro;
  const segundo=pedido(pessoas[0],false);
  segundo.dados.efeitoAnterior={numero:1,acao:'Abrir',observacao:'Página visível'};
  const c=await m.decidir(segundo);
  expect(entradas.map(e=>e.id)).toEqual([2,2,1,1,1,1]);
  expect(entradas.slice(0,4).every(e=>!e.efeitoAnterior)).toBe(true);
  for(const e of entradas.slice(4))expect(e.efeitoAnterior).toEqual(segundo.dados.efeitoAnterior);
  expect(c.phb.antes).toEqual(a.phb.snapshot);
  expect(b.digitalAtual).toBe(b.digitalBase);
  expect(entradas[3].digitalAtual).toBe(a.digitalAtual);
});
