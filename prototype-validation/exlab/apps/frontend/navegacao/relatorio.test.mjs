import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {expect,test,vi} from 'vitest';

const ler=nome=>readFileSync(new URL('./web/'+nome,import.meta.url),'utf8');
const pessoa=id=>({tipo:'pessoa',id,perfil:'Visitante',regiao:'Sul'});
const fim=(id,motivo)=>({tipo:'fim',id,motivo});
const concluido={tipo:'concluido'};
const pagina='https://loja.example/prazos';
const decisao=(id,extra={})=>({
  tipo:'passo',id,numero:1,acao:'FIM',url:pagina,titulo:'Prazos',confirmado:true,
  percepcao:'Achei o prazo.',duvida:'Vale para minha região?',evidencia:'Até três dias',
  observacao:'Prazo de até três dias.',opcoes:['Ver prazos'],modelo:'Gemini',provedor:'OpenRouter',
  custo:0.004,...extra
});

async function relatorio({eventos,url=pagina,quantidade=1,tarefa='Quais são os prazos?',http}){
  const w=new JSDOM(ler('index.html'),{runScripts:'outside-only',url:'https://horus.example'}).window;
  const el=id=>w.document.getElementById(id);
  let exportacao;
  try{
    w.HTMLElement.prototype.scrollIntoView=()=>{};
    w.HTMLAnchorElement.prototype.click=()=>{};
    w.TextDecoderStream=TextDecoderStream;
    w.Blob=Blob;
    w.URL.createObjectURL=blob=>{exportacao=blob;return 'blob:relatorio';};
    w.URL.revokeObjectURL=()=>{};
    Object.defineProperty(w.HTMLElement.prototype,'innerText',{get(){return this.textContent;}});
    w.fetch=vi.fn(async path=>{
      if(path==='/api/saldo')return Response.json({restam:19,gasto:0.004});
      if(path==='/api/estudo')return http||new Response(eventos.map(e=>JSON.stringify(e)+'\n').join(''));
      throw Error('Requisição inesperada: '+path);
    });
    w.eval(ler('app.js'));
    await vi.waitFor(()=>expect(el('acesso').hidden).toBe(true));
    el('url').value=url;
    el('tarefa').value=tarefa;
    el('quantidade').value=String(quantidade);
    await el('form').onsubmit({preventDefault(){}});
    expect(el('baixar').hidden).toBe(false);
    el('baixar').click();
    return {
      status:el('status').textContent,resumo:el('resumo').textContent,
      visitas:el('visitas').innerHTML,exportado:await exportacao.text(),
      requisicao:JSON.parse(w.fetch.mock.calls.find(([path])=>path==='/api/estudo')[1].body)
    };
  }finally{w.close();}
}

test('relata bloqueio antes da primeira decisão e oculta o convite do Exlab',async()=>{
  const id='identificador-ficticio';
  const url='https://exlab.tech/t/'+id+'?consulta=ficticia';
  const r=await relatorio({url,quantidade:2,tarefa:'Ler o convite '+id,
    eventos:[pessoa(1),fim(1,'Interrompido · A página exige JavaScript em '+url),concluido]});
  expect(r.requisicao.url).toBe(url);
  expect(r.status).toContain('A simulação não começou');
  expect(r.status).toContain('2 não iniciados · 0 interrompidos · 0 avaliáveis');
  expect(r.resumo).toContain('Bloqueio técnico');
  expect(r.resumo).toContain('JavaScript, verificação humana e consentimento');
  expect(r.visitas).toContain('Simulação não iniciada');
  expect(r.exportado).toContain('https://exlab.tech/t/[convite oculto]');
  expect(r.exportado).not.toMatch(/identificador-ficticio|consulta=ficticia|0 de 1|Desistência/);
  expect(r.visitas).not.toContain(id);
});

test('separa os três grupos e calcula sucesso só entre os avaliáveis',async()=>{
  const r=await relatorio({quantidade:5,eventos:[
    pessoa(1),decisao(1),fim(1,'Objetivo indicado com evidência'),
    pessoa(2),decisao(2,{acao:'SAIR'}),fim(2,'Desistência'),
    pessoa(3),decisao(3,{acao:'L1',rotulo:'Ver prazos'}),fim(3,'Interrompido · A próxima página falhou.'),
    pessoa(4),fim(4,'Interrompido · O modelo não devolveu uma decisão válida.'),concluido
  ]});
  expect(r.status).toContain('2 não iniciados · 1 interrompido · 2 avaliáveis · 1 de 2');
  expect(r.status).toContain('3 decisões · US$ 0,012000');
  expect(r.exportado).toContain('A próxima página falhou.');
  expect(r.exportado).toContain('O modelo não devolveu uma decisão válida.');
  expect(r.exportado.match(/Desistência/g)).toHaveLength(2);
});

test('mantém registro parcial e oculta o identificador no texto e no link de um passo',async()=>{
  const id='convite-de-teste';
  const url='https://www.exlab.tech/t/'+id;
  const r=await relatorio({url,quantidade:2,eventos:[
    pessoa(1),decisao(1,{url,titulo:'Convite '+id,observacao:'Código '+id,opcoes:['Ler '+url]})
  ]});
  expect(r.status).toContain('1 não iniciado · 1 interrompido · 0 avaliáveis');
  expect(r.resumo).toContain('Conexão interrompida');
  expect(r.visitas).not.toMatch(/<a[\s>]/);
  expect(r.exportado).not.toContain(id);
  expect(r.exportado).toContain('"numero": 1');
});

test('exporta falha técnica anterior à abertura do fluxo',async()=>{
  const r=await relatorio({http:Response.json({erro:'Servidor temporariamente indisponível'},{status:503})});
  expect(r.status).toContain('A simulação não começou');
  expect(r.exportado).toContain('Bloqueio técnico · Servidor temporariamente indisponível');
  expect(r.exportado).not.toContain('Desistência');
});

test('mostra a impressão e a fala sem inventar clique e realça apenas as diferenças efetivas',async()=>{
  const etapa=decisao(1,{acao:'L1',rotulo:'Confirmar',pensa:'Tem um prazo.',fala:'Será que dá tempo?',tomDeVoz:'Direto do Sul',
    digitalizacao:'Alta',origemDigital:'descrição',leitura:{clareza:'medio',esforco:'alto',evento:'neutro'},latenciaMs:2,
    phb:{antes:{rel:{confianca:5}},snapshot:{rel:{confianca:5.5}},variacao:{rel:{confianca:.5},ocean:{},identidade:{},base:{}},log:{eventos:[['teste',1]]}}});
  const r=await relatorio({eventos:[{...pessoa(1),origemDigital:'descrição'},etapa,fim(1,'Interrompido · Tela mudou.'),concluido]});
  expect(r.requisicao.faixaDigitalizacao).toBeUndefined();
  expect(r.exportado).toContain('Pensa · Tem um prazo.');
  expect(r.exportado).toContain('Faz · Execução ainda não confirmada');
  expect(r.exportado).toContain('Fala · “Será que dá tempo?”');
  expect(r.exportado).toContain('confiança 5 → 5.5 (Δ +0.5)');
});

test('preserva uma única máscara para convite de relatório reaberto',async()=>{
  const r=await relatorio({url:'https://exlab.tech/t/[convite oculto]',eventos:[pessoa(1),fim(1,'Encerrado'),concluido]});
  expect(r.exportado).toContain('https://exlab.tech/t/[convite oculto]\n');
});
