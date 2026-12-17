import {expect,test,vi} from 'vitest';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {JSDOM} from 'jsdom';
import {abrir,destino,publico,extrair} from './paginas.mjs';
import {validar,criarMotor,preparar,interpretar,modelo,estudar} from './estudo.mjs';

const url='https://www.exemplo.org/';
const config={url,perfis:'Primeira visita|Cliente',regioes:'Sul|Norte',tarefa:'Quais são os prazos?',quantidade:2,turnos:2};
const tela=extrair('<h1>Informações para quem compra online</h1><a href="/prazos">Prazos</a>',new URL(url));
const pedido=preparar({perfil:'Visitante'},config.tarefa,tela,[]);
const resposta=(acao='L1',evidencia='Prazos')=>({model:modelo,usage:{cost:0.004},
  choices:[{message:{tool_calls:[{function:{name:'agir',arguments:JSON.stringify({
    evidencia,acao,percepcao:'O texto fala sobre prazos.',duvida:'Será que tem a data de entrega?'
  })}}]}}]});

test('rejeita destinos locais, metadados, credenciais, portas especiais e esquemas inseguros',()=>{
  for(const ip of ['0.0.0.0','127.0.0.1','10.1.2.3','172.31.4.2','192.168.0.1','169.254.169.254','100.64.1.1','::1','::ffff:10.0.0.1','224.1.2.3','168.63.129.16'])
    expect(publico(ip)).toBe(false);
  expect(publico('1.1.1.1')).toBe(true);
  for(const u of ['http://example.org','https://localhost','https://[::1]','https://2130706433','https://user@example.org','https://site.org:8080','https://a.example.org/?token=abc','file:///local'])
    expect(()=>destino(u)).toThrow();
});
test('revalida redirecionamentos e bloqueia saída do domínio',async()=>{
  const ler=vi.fn(async()=>({redirecionar:'https://outro.org/'}));
  await expect(abrir(url,new AbortController().signal,ler)).rejects.toThrow();
  expect(ler).toHaveBeenCalledTimes(1);
});
test('somente navegação textual com links permitidos',()=>{
  const p=extrair('<h1>Ver mais informações públicas da loja</h1><p hidden>oculto</p><script>codigo</script><form><a href="/pagar">enviar</a></form><a href="/p">Prazo</a><a href="/logout">sair</a><a href="//externo.org/">fora</a>',new URL(url));
  expect(p.texto).not.toMatch(/oculto|codigo|enviar/);
  expect(p.links).toEqual([{texto:'Prazo',url:url+'p'}]);
});
test('limita perfis e passos, controla tamanho e não deixa o modelo inventar uma URL',()=>{
  expect(validar(config).pessoas.map(p=>p.regiao)).toEqual(['Sul','Norte']);
  expect(()=>validar({...config,quantidade:1})).toThrow();
  expect(()=>validar({...config,turnos:9})).toThrow();
  const grande=preparar({perfil:'Pessoa'},config.tarefa,{...tela,texto:'á'.repeat(1500),links:Array(80).fill(tela.links[0])},[]);
  expect(Buffer.byteLength(JSON.stringify(grande.corpo))).toBeLessThanOrEqual(4000);
  expect(()=>interpretar(resposta('https://outro.org'),pedido.dados)).toThrow();
  expect(interpretar(resposta('FIM','Em 7 dias'),pedido.dados).confirmado).toBe(false);
});
test('reserva antes de enviar e mantém o limite após reinício sem registrar textos',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'horus-url-')),arquivo=join(dir,'uso.jsonl');
  try{
    const simular=vi.fn(async()=>Response.json(resposta()));
    const motor=criarMotor(arquivo,'teste',simular),s=new AbortController().signal;
    for(let i=0;i<20;i++)await motor.decidir(pedido,s);
    await expect(criarMotor(arquivo,'teste',simular).decidir(pedido,s)).rejects.toThrow('limite');
    expect(simular).toHaveBeenCalledTimes(20);
    expect(readFileSync(arquivo,'utf8')).not.toMatch(/Prazos|teste|Visitante/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('visitas independentes, carga do link escolhido e relatório por participante',async()=>{
  const eventos=[];
  const visitar=vi.fn(async u=>u===url?tela:extrair('<p>Prazos de até três dias para pedidos da capital.</p>',new URL(u)));
  const motor={saldo:()=>({restam:10,gasto:0}),decidir:async({dados})=>interpretar(resposta(dados.anteriores.length?'FIM':'L1'),dados)};
  await estudar(validar(config),motor,new AbortController().signal,e=>eventos.push(e),visitar);
  expect(visitar.mock.calls.map(([u])=>u)).toEqual([url,url+'prazos',url,url+'prazos']);
  expect(eventos.filter(e=>e.tipo==='fim').map(e=>e.id)).toEqual([1,2]);
  const w=new JSDOM(readFileSync(new URL('./web/index.html',import.meta.url),'utf8'),{runScripts:'outside-only',url}).window;
  try{
    w.HTMLElement.prototype.scrollIntoView=()=>{};
    w.TextDecoderStream=TextDecoderStream;
    w.fetch=async path=>path.endsWith('saldo')?Response.json(motor.saldo()):new Response([...eventos,{tipo:'concluido'}].map(e=>JSON.stringify(e)+'\n').join(''));
    w.eval(readFileSync(new URL('./web/app.js',import.meta.url),'utf8'));
    const el=id=>w.document.getElementById(id);
    await vi.waitFor(()=>expect(el('acesso').hidden).toBe(true));
    el('exemplo').click();el('iniciar').click();
    await vi.waitFor(()=>expect(el('baixar').hidden).toBe(false));
    expect(el('status').textContent).toContain('2 de 2');
    expect(el('visitas').querySelectorAll('.passo').length).toBe(4);
  }finally{w.close();}
});
