import {expect,test,vi} from 'vitest';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {JSDOM} from 'jsdom';
import {abrir,destino,publico,extrair,selecionarIPv4,baixar} from './paginas.mjs';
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
  expect(()=>validar({...config,turnos:11})).toThrow();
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
    el('exemplo').click();
    el('quantidade').value=String(config.quantidade);
    el('perfis').value=config.perfis;
    el('regioes').value=config.regioes;
    el('iniciar').click();
    await vi.waitFor(()=>expect(el('baixar').hidden).toBe(false));
    expect(el('status').textContent).toContain('2 de 2');
    expect(el('visitas').querySelectorAll('.passo').length).toBe(4);
  }finally{w.close();}
});

test('recusa DNS misto, inclusive IPv6 mapeado, mesmo usando somente IPv4',()=>{
  const ok=['1.1.1.1'];
  expect(selecionarIPv4(ok,['2606:4700:4700::1111'])).toBe(ok[0]);
  expect(()=>selecionarIPv4([...ok,'127.0.0.1'],[])).toThrow();
  for(const ip of ['::1','fd00::1','::ffff:1.1.1.1','fe80::1','2001:db8::1'])
    expect(()=>selecionarIPv4(ok,[ip])).toThrow();
});
test('permite www apenas na primeira página e recusa a mudança antes de qualquer outra conexão',async()=>{
  const alvo='https://www.exemplo.org/pagina';
  const ler=vi.fn(async u=>u.href===alvo?{html:'<p>Esta é uma página para testar a origem inicial.</p>'}:{redirecionar:alvo});
  const sinal=new AbortController().signal;
  expect((await abrir('https://exemplo.org/',sinal,ler)).url).toBe(alvo);
  ler.mockClear();
  await expect(abrir('https://exemplo.org/link',sinal,ler,'https://exemplo.org')).rejects.toThrow();
  expect(ler).toHaveBeenCalledTimes(1);
  ler.mockClear();
  await expect(abrir(alvo,sinal,ler,'https://exemplo.org')).rejects.toThrow();
  expect(ler).not.toHaveBeenCalled();
});
test('rejeita ciclo e cancelamento antes de nova conexão',async()=>{
  const ler=vi.fn(async()=>({redirecionar:url}));
  await expect(abrir(url,new AbortController().signal,ler)).rejects.toThrow('Ciclo');
  await expect(abrir(url,AbortSignal.abort(),ler)).rejects.toThrow();
  expect(ler).toHaveBeenCalledTimes(1);
});
test('requisição isolada, TLS verificado e corpo limitado mesmo sem Content-Length',async()=>{
  const destruir=vi.fn();
  const requisitar=vi.fn((u,opts,ok)=>{
    expect(opts).toMatchObject({method:'GET',agent:false,servername:'www.exemplo.org',rejectUnauthorized:true});
    expect(Object.keys(opts.headers).sort()).toEqual(['Accept','Accept-Encoding','User-Agent']);
    opts.lookup(u.hostname,{},(err,ip,familia)=>expect([err,ip,familia]).toEqual([null,'1.1.1.1',4]));
    ok({socket:{remoteAddress:'1.1.1.1'},statusCode:200,headers:{'content-type':'text/html'},destroy:destruir,
      async *[Symbol.asyncIterator](){yield Buffer.alloc(2_000_001);}});
    return {on:vi.fn()};
  });
  await expect(baixar(new URL(url),new AbortController().signal,async()=>'1.1.1.1',requisitar)).rejects.toThrow('2 MB');
  expect(destruir).toHaveBeenCalledOnce();
});
test('erros técnicos não contam como desistência e relatório não expõe a consulta',async()=>{
  const eventos=[];
  const visitar=vi.fn().mockResolvedValueOnce({...tela,url:url+'?busca=omitida'}).mockRejectedValue(new Error('Página indisponível'));
  const motor={saldo:()=>({restam:10,gasto:0}),decidir:async({dados})=>interpretar(resposta(),dados)};
  await estudar(validar(config),motor,new AbortController().signal,e=>eventos.push(e),visitar);
  expect(eventos.find(e=>e.tipo==='origem').origem).toBe('https://www.exemplo.org');
  expect(eventos.find(e=>e.tipo==='fim').motivo).toContain('Interrompido');
  expect(JSON.stringify(eventos)).not.toContain('omitida');
});
